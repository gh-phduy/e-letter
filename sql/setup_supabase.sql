-- ============================================================================
-- ACTA 7-YEAR GALA E-LETTER — MULTI-CSKH + ADMIN SECURE SCHEMA & RPCs
-- Paste & Run ONCE in Supabase SQL Editor:
-- https://supabase.com/dashboard/project/wvtckxuunobjijcrhmot/sql
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- 1. Main invitations table
create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^VN-[0-9]{5}$'),
  full_name text not null check (char_length(trim(full_name)) >= 2),
  slug text not null unique,
  created_by text not null default 'Admin',
  opened_at timestamptz,
  open_count integer not null default 0,
  rsvp_status text not null default 'pending' check (rsvp_status in ('pending', 'attending', 'declined')),
  rsvp_meal text,
  rsvp_dietary text,
  rsvp_note text,
  rsvp_at timestamptz,
  created_at timestamptz not null default now()
);

-- Safe upgrade if table already existed
alter table public.invitations
  add column if not exists created_by text not null default 'Admin',
  add column if not exists opened_at timestamptz,
  add column if not exists open_count integer not null default 0,
  add column if not exists rsvp_meal text,
  add column if not exists rsvp_dietary text;

create index if not exists idx_invitations_slug on public.invitations (slug);
create index if not exists idx_invitations_code on public.invitations (code);
create index if not exists idx_invitations_created_by on public.invitations (created_by);
create index if not exists idx_invitations_created_at on public.invitations (created_at desc);

-- 2. Private settings table (stores bcrypt-hashed Admin & CSKH passwords; never exposed to anon)
create table if not exists public.app_settings (
  key text primary key,
  value text not null
);

-- >>> ĐỔI MẬT KHẨU ADMIN & CSKH TẠI ĐÂY TRƯỚC KHI CHẠY <<<
-- Mật khẩu Admin (toàn quyền: tạo, xem, xóa, xóa tất cả): mặc định 'acta2026'
-- Mật khẩu CSKH chung (tạo thư, xem, lọc, copy, xuất CSV; KHÔNG được xóa): mặc định 'cskh2026'
insert into public.app_settings (key, value)
values
  ('admin_password_hash', extensions.crypt('acta2026', extensions.gen_salt('bf'))),
  ('cskh_password_hash', extensions.crypt('cskh2026', extensions.gen_salt('bf')))
on conflict (key) do update set value = excluded.value;

-- 3. LOCK DOWN DIRECT TABLE ACCESS
alter table public.invitations enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "Allow public read invitations" on public.invitations;
drop policy if exists "Allow public insert invitations" on public.invitations;
drop policy if exists "Allow public update invitations" on public.invitations;
drop policy if exists "Allow public delete invitations" on public.invitations;

revoke all on table public.invitations from anon, authenticated, public;
revoke all on table public.app_settings from anon, authenticated, public;
grant usage on schema public to anon, authenticated;

-- 4. Internal role & password verifier helpers
create or replace function public._check_role_password(p_role text, p_password text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_key text;
  v_hash text;
begin
  if p_password is null or length(p_password) = 0 then
    return false;
  end if;
  if p_role = 'admin' then
    v_key := 'admin_password_hash';
  elsif p_role = 'cskh' then
    v_key := 'cskh_password_hash';
  else
    return false;
  end if;
  select value into v_hash from public.app_settings where key = v_key;
  if v_hash is null then
    return false;
  end if;
  return extensions.crypt(p_password, v_hash) = v_hash;
end;
$$;

revoke all on function public._check_role_password(text, text) from public, anon, authenticated;

-- 5. PUBLIC GUEST RPCs

create or replace function public.get_invitation_by_slug(p_slug text)
returns table (
  full_name text,
  slug text,
  rsvp_status text,
  opened_at timestamptz,
  open_count integer
)
language sql
security definer
set search_path = public
as $$
  select i.full_name, i.slug, i.rsvp_status, i.opened_at, i.open_count
  from public.invitations i
  where i.slug = trim(p_slug)
  limit 1;
$$;

create or replace function public.record_invitation_open(p_slug text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.invitations
  set
    opened_at = coalesce(opened_at, now()),
    open_count = coalesce(open_count, 0) + 1
  where slug = trim(p_slug);
  return found;
end;
$$;

-- Upgraded RSVP RPC with separate meal, dietary/support, and note columns
drop function if exists public.submit_invitation_rsvp(text, text, text, text);
create or replace function public.submit_invitation_rsvp(
  p_slug text,
  p_status text,
  p_meal text default null,
  p_dietary text default null,
  p_note text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_status not in ('attending', 'declined') then
    raise exception 'Invalid RSVP status';
  end if;
  update public.invitations
  set
    rsvp_status = p_status,
    rsvp_meal = nullif(trim(coalesce(p_meal, '')), ''),
    rsvp_dietary = nullif(trim(coalesce(p_dietary, '')), ''),
    rsvp_note = nullif(trim(coalesce(p_note, '')), ''),
    rsvp_at = now()
  where slug = trim(p_slug);
  return found;
end;
$$;

-- 6. PROTECTED STAFF (ADMIN + CSKH) RPCs
drop function if exists public.admin_verify_password(text);
drop function if exists public.admin_list_invitations(text);
drop function if exists public.admin_upsert_invitation(text, text, text, text);
drop function if exists public._check_admin_password(text);

create or replace function public.auth_verify_login(p_role text, p_password text)
returns boolean
language sql
security definer
set search_path = public, extensions
as $$
  select public._check_role_password(p_role, p_password);
$$;

create or replace function public.staff_list_invitations(p_role text, p_password text)
returns setof public.invitations
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public._check_role_password(p_role, p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;
  return query
    select * from public.invitations order by created_at desc;
end;
$$;

-- Duplicate-safe invitation creator:
-- If `code` already exists, returns { already_exists: true, invitation: existing } WITHOUT overwriting old link!
create or replace function public.staff_create_invitation(
  p_role text,
  p_password text,
  p_code text,
  p_full_name text,
  p_slug text,
  p_created_by text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := upper(trim(p_code));
  v_name text := trim(p_full_name);
  v_slug text := lower(trim(p_slug));
  v_actor text := coalesce(nullif(trim(p_created_by), ''), case when p_role = 'admin' then 'Admin' else 'CSKH' end);
  v_existing public.invitations;
  v_inserted public.invitations;
begin
  if not public._check_role_password(p_role, p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  select * into v_existing from public.invitations where code = v_code limit 1;
  if found then
    return jsonb_build_object(
      'already_exists', true,
      'invitation', to_jsonb(v_existing)
    );
  end if;

  insert into public.invitations (code, full_name, slug, created_by)
  values (v_code, v_name, v_slug, v_actor)
  returning * into v_inserted;

  return jsonb_build_object(
    'already_exists', false,
    'invitation', to_jsonb(v_inserted)
  );
end;
$$;

-- 7. STRICT ADMIN-ONLY DELETE RPCs (CSKH cannot call these)

create or replace function public.admin_delete_invitation(
  p_password text,
  p_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public._check_role_password('admin', p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;
  delete from public.invitations where id = p_id;
  return found;
end;
$$;

create or replace function public.admin_delete_all_invitations(p_password text)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count integer;
begin
  if not public._check_role_password('admin', p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;
  delete from public.invitations where true;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- 8. Grant execute ONLY on the public/staff/admin RPCs
grant execute on function public.get_invitation_by_slug(text) to anon, authenticated;
grant execute on function public.record_invitation_open(text) to anon, authenticated;
grant execute on function public.submit_invitation_rsvp(text, text, text, text, text) to anon, authenticated;
grant execute on function public.auth_verify_login(text, text) to anon, authenticated;
grant execute on function public.staff_list_invitations(text, text) to anon, authenticated;
grant execute on function public.staff_create_invitation(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_delete_invitation(text, uuid) to anon, authenticated;
grant execute on function public.admin_delete_all_invitations(text) to anon, authenticated;
