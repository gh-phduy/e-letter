'use strict';

const fs = require('node:fs');
const path = require('node:path');

const seedPath = path.resolve(
  __dirname,
  '..',
  'public',
  'thu-demo',
  'seating-seed.json',
);
const outPath = path.resolve(
  __dirname,
  '..',
  'sql',
  'setup_seating_supabase.sql',
);

const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));

function sqlStr(value) {
  const s = String(value ?? '');
  if (s.includes('\n') || s.includes('\r') || s.includes('\t') || s.includes('\\')) {
    const escaped = s
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "''")
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n')
      .replace(/\t/g, '\\t');
    return `E'${escaped}'`;
  }
  return `'${s.replace(/'/g, "''")}'`;
}

const provincesArraySql = seed.provinces.map(sqlStr).join(', ');

const seatRowsSql = [];
for (const table of seed.tables) {
  for (const seat of table.seats) {
    seatRowsSql.push(
      `  (${sqlStr(seat.id)}, ${Number(table.no)}, ${Number(seat.no)}, ${
        seat.registered ? 'true' : 'false'
      }, ${sqlStr(seat.name)}, ${sqlStr(seat.company)}, ${sqlStr(
        seat.jobTitle,
      )}, ${sqlStr(seat.actaCode)}, ${sqlStr(seat.province)}, ${sqlStr(
        seat.photoKey,
      )}, ${seat.registered ? 'now()' : 'null'})`,
    );
  }
}

const stallRowsSql = [];
const stallImageRowsSql = [];
for (const stall of seed.stalls) {
  stallRowsSql.push(
    `  (${sqlStr(stall.id)}, ${sqlStr(stall.code)}, ${sqlStr(
      stall.side,
    )}, ${Number(stall.position)}, ${stall.registered ? 'true' : 'false'}, ${sqlStr(
      stall.company,
    )}, ${sqlStr(stall.contactName)}, ${sqlStr(stall.website)}, ${sqlStr(
      stall.description,
    )}, ${stall.registered ? 'now()' : 'null'})`,
  );
  (stall.images || []).forEach((img, idx) => {
    stallImageRowsSql.push(
      `  (${sqlStr(img.id)}, ${sqlStr(stall.id)}, ${sqlStr(img.key)}, ${idx})`,
    );
  });
}

const sql = `-- ============================================================================
-- ACTA 7-YEAR GALA — SEATING & EXHIBITION STALLS SCHEMA, RPCs, STORAGE & SEED
-- Paste & Run ONCE in Supabase SQL Editor (after sql/setup_supabase.sql):
-- https://supabase.com/dashboard/project/wvtckxuunobjijcrhmot/sql
--
-- Safe & Idempotent:
--   - Creates event_seats (30 tables x 10 = 300 seats), event_stalls (40 stalls),
--     and event_stall_images.
--   - Creates public Supabase Storage bucket 'event-photos' for new photo uploads.
--   - Seeds all 119 registered guests & 9 registered stalls via ON CONFLICT DO NOTHING
--     so re-running NEVER overwrites new live registrations.
--   - Locks direct table access via RLS and exposes secure Public & Admin RPCs.
-- ============================================================================

-- 0. Upgrade get_invitation_by_slug to also return guest ACTA code (for pre-fill & seat lookup)
drop function if exists public.get_invitation_by_slug(text);
create or replace function public.get_invitation_by_slug(p_slug text)
returns table (
  full_name text,
  code text,
  slug text,
  rsvp_status text,
  opened_at timestamptz,
  open_count integer
)
language sql
security definer
set search_path = public
as $$
  select i.full_name, i.code, i.slug, i.rsvp_status, i.opened_at, i.open_count
  from public.invitations i
  where i.slug = trim(p_slug)
  limit 1;
$$;
grant execute on function public.get_invitation_by_slug(text) to anon, authenticated;

-- 1. Tables: event_seats, event_stalls, event_stall_images
create table if not exists public.event_seats (
  id text primary key,
  table_no integer not null check (table_no >= 1),
  seat_no integer not null check (seat_no between 1 and 10),
  registered boolean not null default false,
  name text not null default '',
  company text not null default '',
  job_title text not null default '',
  company_desc text not null default '',
  phone text not null default '',
  email text not null default '',
  acta_code text not null default '',
  province text not null default '',
  photo_key text not null default '',
  invitation_slug text,
  registered_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (table_no, seat_no)
);

create index if not exists idx_event_seats_table on public.event_seats (table_no, seat_no);
create index if not exists idx_event_seats_registered on public.event_seats (registered);
create index if not exists idx_event_seats_acta_code on public.event_seats (acta_code);

create table if not exists public.event_stalls (
  id text primary key,
  code text not null unique,
  side text not null check (side in ('left', 'right')),
  position integer not null check (position >= 1),
  registered boolean not null default false,
  company text not null default '',
  contact_name text not null default '',
  phone text not null default '',
  email text not null default '',
  website text not null default '',
  description text not null default '',
  registered_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (side, position)
);

create index if not exists idx_event_stalls_side_pos on public.event_stalls (side, position);

create table if not exists public.event_stall_images (
  id text primary key,
  stall_id text not null references public.event_stalls(id) on delete cascade,
  key text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_event_stall_images_stall on public.event_stall_images (stall_id, sort_order);

-- 2. Lock down direct table access (all access goes through SECURITY DEFINER RPCs)
alter table public.event_seats enable row level security;
alter table public.event_stalls enable row level security;
alter table public.event_stall_images enable row level security;

revoke all on table public.event_seats from anon, authenticated, public;
revoke all on table public.event_stalls from anon, authenticated, public;
revoke all on table public.event_stall_images from anon, authenticated, public;

-- 3. Public Storage bucket for newly uploaded guest portraits & stall product images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-photos',
  'event-photos',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read event-photos" on storage.objects;
create policy "Public read event-photos"
  on storage.objects for select
  to public
  using (bucket_id = 'event-photos');

drop policy if exists "Public upload event-photos" on storage.objects;
create policy "Public upload event-photos"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'event-photos'
    and (name like 'seats/%' or name like 'stalls/%')
  );

-- 4. Helper: 34 Vietnam provinces
create or replace function public._event_provinces()
returns jsonb
language sql
immutable
as $$
  select to_jsonb(array[${provincesArraySql}]::text[]);
$$;

-- 5. PUBLIC RPC: get_event_layout() — hides private phone/email/company_desc
create or replace function public.get_event_layout()
returns jsonb
language sql
security definer
set search_path = public
as $$
  with table_groups as (
    select
      s.table_no as no,
      jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'no', s.seat_no,
          'registered', s.registered,
          'name', s.name,
          'company', s.company,
          'jobTitle', s.job_title,
          'actaCode', s.acta_code,
          'province', s.province,
          'photoKey', s.photo_key
        )
        order by s.seat_no
      ) as seats,
      count(*) as seat_count,
      count(*) filter (where s.registered) as taken_count
    from public.event_seats s
    group by s.table_no
  ),
  stall_rows as (
    select
      st.id,
      st.code,
      st.side,
      st.position,
      st.registered,
      st.company,
      st.contact_name,
      st.website,
      st.description,
      coalesce(
        (
          select jsonb_agg(
            jsonb_build_object('id', im.id, 'key', im.key)
            order by im.sort_order, im.created_at
          )
          from public.event_stall_images im
          where im.stall_id = st.id
        ),
        '[]'::jsonb
      ) as images
    from public.event_stalls st
    order by case when st.side = 'left' then 0 else 1 end, st.position
  ),
  totals as (
    select
      coalesce(sum(seat_count), 0)::int as total_seats,
      coalesce(sum(taken_count), 0)::int as taken,
      count(*)::int as total_tables,
      count(*) filter (where taken_count = seat_count and seat_count > 0)::int as full_tables
    from table_groups
  )
  select jsonb_build_object(
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object('no', tg.no, 'seats', tg.seats) order by tg.no)
      from table_groups tg
    ), '[]'::jsonb),
    'stats', (
      select jsonb_build_object(
        'totalSeats', t.total_seats,
        'taken', t.taken,
        'free', t.total_seats - t.taken,
        'totalTables', t.total_tables,
        'fullTables', t.full_tables,
        'percent', case when t.total_seats > 0 then round((t.taken::numeric / t.total_seats::numeric) * 100)::int else 0 end
      )
      from totals t
    ),
    'provinces', public._event_provinces(),
    'stalls', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', sr.id,
          'code', sr.code,
          'side', sr.side,
          'position', sr.position,
          'registered', sr.registered,
          'company', sr.company,
          'contactName', sr.contact_name,
          'website', sr.website,
          'description', sr.description,
          'images', sr.images
        )
      )
      from stall_rows sr
    ), '[]'::jsonb)
  );
$$;

-- 6. PUBLIC RPC: register_event_seat() — race-safe atomic booking
create or replace function public.register_event_seat(
  p_seat_id text,
  p_name text,
  p_company text default '',
  p_job_title text default '',
  p_company_desc text default '',
  p_phone text default '',
  p_email text default '',
  p_acta_code text default '',
  p_province text default '',
  p_photo_key text default '',
  p_invitation_slug text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text := upper(trim(coalesce(p_seat_id, '')));
  v_name text := trim(coalesce(p_name, ''));
  v_photo text := trim(coalesce(p_photo_key, ''));
  v_acta text := upper(trim(coalesce(p_acta_code, '')));
  v_slug text := nullif(trim(coalesce(p_invitation_slug, '')), '');
  v_seat public.event_seats;
  v_exists boolean;
begin
  if char_length(v_name) < 2 then
    raise exception 'Vui lòng nhập họ và tên hợp lệ (tối thiểu 2 ký tự).';
  end if;
  if char_length(v_photo) = 0 then
    raise exception 'Vui lòng tải ảnh đại diện trước khi xác nhận.';
  end if;

  update public.event_seats
  set
    registered = true,
    name = left(v_name, 120),
    company = left(trim(coalesce(p_company, '')), 160),
    job_title = left(trim(coalesce(p_job_title, '')), 80),
    company_desc = left(trim(coalesce(p_company_desc, '')), 500),
    phone = left(trim(coalesce(p_phone, '')), 30),
    email = left(trim(coalesce(p_email, '')), 160),
    acta_code = left(v_acta, 20),
    province = left(trim(coalesce(p_province, '')), 80),
    photo_key = left(v_photo, 300),
    invitation_slug = v_slug,
    registered_at = now(),
    updated_at = now()
  where id = v_id and registered = false
  returning * into v_seat;

  if not found then
    select exists(select 1 from public.event_seats where id = v_id) into v_exists;
    if v_exists then
      raise exception 'Ghế này đã có khách khác đăng ký. Vui lòng chọn ghế còn trống.';
    else
      raise exception 'Không tìm thấy vị trí ghế này.';
    end if;
  end if;

  -- Sync RSVP status on invitation if booked from a personal link or matching VN code
  if v_slug is not null then
    update public.invitations
    set
      rsvp_status = 'attending',
      rsvp_at = coalesce(rsvp_at, now())
    where slug = v_slug;
  elsif v_acta ~ '^VN-[0-9]{5}$' then
    update public.invitations
    set
      rsvp_status = 'attending',
      rsvp_at = coalesce(rsvp_at, now())
    where code = v_acta and rsvp_status = 'pending';
  end if;

  return jsonb_build_object(
    'ok', true,
    'seat', jsonb_build_object(
      'id', v_seat.id,
      'tableNo', v_seat.table_no,
      'seatNo', v_seat.seat_no,
      'name', v_seat.name,
      'company', v_seat.company,
      'jobTitle', v_seat.job_title,
      'actaCode', v_seat.acta_code,
      'province', v_seat.province,
      'photoKey', v_seat.photo_key
    )
  );
end;
$$;

-- 7. PUBLIC RPC: register_event_stall() — race-safe atomic booking
create or replace function public.register_event_stall(
  p_stall_id text,
  p_company text,
  p_contact_name text default '',
  p_phone text default '',
  p_email text default '',
  p_website text default '',
  p_description text default '',
  p_images jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text := upper(trim(coalesce(p_stall_id, '')));
  v_company text := trim(coalesce(p_company, ''));
  v_img_count int := coalesce(jsonb_array_length(p_images), 0);
  v_stall public.event_stalls;
  v_exists boolean;
  v_key text;
  v_idx int := 0;
begin
  if char_length(v_company) < 2 then
    raise exception 'Vui lòng nhập tên doanh nghiệp (tối thiểu 2 ký tự).';
  end if;
  if v_img_count < 1 or v_img_count > 8 then
    raise exception 'Vui lòng tải từ 1 đến 8 ảnh sản phẩm.';
  end if;

  update public.event_stalls
  set
    registered = true,
    company = left(v_company, 160),
    contact_name = left(trim(coalesce(p_contact_name, '')), 120),
    phone = left(trim(coalesce(p_phone, '')), 30),
    email = left(trim(coalesce(p_email, '')), 160),
    website = left(trim(coalesce(p_website, '')), 200),
    description = left(trim(coalesce(p_description, '')), 500),
    registered_at = now(),
    updated_at = now()
  where id = v_id and registered = false
  returning * into v_stall;

  if not found then
    select exists(select 1 from public.event_stalls where id = v_id) into v_exists;
    if v_exists then
      raise exception 'Gian hàng này đã có doanh nghiệp khác đăng ký. Vui lòng chọn gian còn trống.';
    else
      raise exception 'Không tìm thấy gian hàng này.';
    end if;
  end if;

  delete from public.event_stall_images where stall_id = v_id;
  for v_key in select jsonb_array_elements_text(p_images)
  loop
    if length(trim(v_key)) > 0 then
      insert into public.event_stall_images (id, stall_id, key, sort_order)
      values (gen_random_uuid()::text, v_id, left(trim(v_key), 300), v_idx);
      v_idx := v_idx + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'stall', jsonb_build_object(
      'id', v_stall.id,
      'code', v_stall.code,
      'side', v_stall.side,
      'company', v_stall.company,
      'contactName', v_stall.contact_name
    )
  );
end;
$$;

-- 8. STAFF / ADMIN RPCs (uses existing public._check_role_password from setup_supabase.sql)
create or replace function public.staff_get_seating_admin(p_role text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public._check_role_password(p_role, p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  return (
    with table_groups as (
      select
        s.table_no as no,
        jsonb_agg(
          jsonb_build_object(
            'id', s.id,
            'no', s.seat_no,
            'tableNo', s.table_no,
            'registered', s.registered,
            'name', s.name,
            'company', s.company,
            'jobTitle', s.job_title,
            'companyDesc', s.company_desc,
            'phone', s.phone,
            'email', s.email,
            'actaCode', s.acta_code,
            'province', s.province,
            'photoKey', s.photo_key,
            'invitationSlug', s.invitation_slug,
            'registeredAt', s.registered_at
          )
          order by s.seat_no
        ) as seats,
        count(*) as seat_count,
        count(*) filter (where s.registered) as taken_count
      from public.event_seats s
      group by s.table_no
    ),
    stall_rows as (
      select
        st.id,
        st.code,
        st.side,
        st.position,
        st.registered,
        st.company,
        st.contact_name,
        st.phone,
        st.email,
        st.website,
        st.description,
        st.registered_at,
        coalesce(
          (
            select jsonb_agg(
              jsonb_build_object('id', im.id, 'key', im.key)
              order by im.sort_order, im.created_at
            )
            from public.event_stall_images im
            where im.stall_id = st.id
          ),
          '[]'::jsonb
        ) as images
      from public.event_stalls st
      order by case when st.side = 'left' then 0 else 1 end, st.position
    ),
    totals as (
      select
        coalesce(sum(seat_count), 0)::int as total_seats,
        coalesce(sum(taken_count), 0)::int as taken,
        count(*)::int as total_tables,
        count(*) filter (where taken_count = seat_count and seat_count > 0)::int as full_tables
      from table_groups
    )
    select jsonb_build_object(
      'tables', coalesce((
        select jsonb_agg(jsonb_build_object('no', tg.no, 'seats', tg.seats) order by tg.no)
        from table_groups tg
      ), '[]'::jsonb),
      'stats', (
        select jsonb_build_object(
          'totalSeats', t.total_seats,
          'taken', t.taken,
          'free', t.total_seats - t.taken,
          'totalTables', t.total_tables,
          'fullTables', t.full_tables,
          'percent', case when t.total_seats > 0 then round((t.taken::numeric / t.total_seats::numeric) * 100)::int else 0 end
        )
        from totals t
      ),
      'provinces', public._event_provinces(),
      'stalls', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', sr.id,
            'code', sr.code,
            'side', sr.side,
            'position', sr.position,
            'registered', sr.registered,
            'company', sr.company,
            'contactName', sr.contact_name,
            'phone', sr.phone,
            'email', sr.email,
            'website', sr.website,
            'description', sr.description,
            'registeredAt', sr.registered_at,
            'images', sr.images
          )
        )
        from stall_rows sr
      ), '[]'::jsonb)
    )
  );
end;
$$;

create or replace function public.admin_move_seat(
  p_password text,
  p_from_seat_id text,
  p_to_seat_id text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_from_id text := upper(trim(p_from_seat_id));
  v_to_id text := upper(trim(p_to_seat_id));
  v_from public.event_seats;
  v_to public.event_seats;
begin
  if not public._check_role_password('admin', p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;
  if v_from_id = v_to_id then
    return true;
  end if;

  select * into v_from from public.event_seats where id = v_from_id for update;
  if not found or not v_from.registered then
    raise exception 'Ghế nguồn chưa có khách đăng ký.';
  end if;

  select * into v_to from public.event_seats where id = v_to_id for update;
  if not found then
    raise exception 'Không tìm thấy ghế đích.';
  end if;
  if v_to.registered then
    raise exception 'Ghế đích đã có khách. Vui lòng chọn ghế trống.';
  end if;

  update public.event_seats
  set
    registered = true,
    name = v_from.name,
    company = v_from.company,
    job_title = v_from.job_title,
    company_desc = v_from.company_desc,
    phone = v_from.phone,
    email = v_from.email,
    acta_code = v_from.acta_code,
    province = v_from.province,
    photo_key = v_from.photo_key,
    invitation_slug = v_from.invitation_slug,
    registered_at = coalesce(v_from.registered_at, now()),
    updated_at = now()
  where id = v_to_id;

  update public.event_seats
  set
    registered = false,
    name = '',
    company = '',
    job_title = '',
    company_desc = '',
    phone = '',
    email = '',
    acta_code = '',
    province = '',
    photo_key = '',
    invitation_slug = null,
    registered_at = null,
    updated_at = now()
  where id = v_from_id;

  return true;
end;
$$;

create or replace function public.admin_update_seat(
  p_password text,
  p_seat_id text,
  p_name text,
  p_company text default '',
  p_job_title text default '',
  p_company_desc text default '',
  p_phone text default '',
  p_email text default '',
  p_acta_code text default '',
  p_province text default '',
  p_photo_key text default null
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id text := upper(trim(p_seat_id));
  v_name text := trim(coalesce(p_name, ''));
begin
  if not public._check_role_password('admin', p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;
  if char_length(v_name) < 2 then
    raise exception 'Họ và tên phải có ít nhất 2 ký tự.';
  end if;

  update public.event_seats
  set
    registered = true,
    name = left(v_name, 120),
    company = left(trim(coalesce(p_company, '')), 160),
    job_title = left(trim(coalesce(p_job_title, '')), 80),
    company_desc = left(trim(coalesce(p_company_desc, '')), 500),
    phone = left(trim(coalesce(p_phone, '')), 30),
    email = left(trim(coalesce(p_email, '')), 160),
    acta_code = left(upper(trim(coalesce(p_acta_code, ''))), 20),
    province = left(trim(coalesce(p_province, '')), 80),
    photo_key = case when p_photo_key is not null and length(trim(p_photo_key)) > 0 then left(trim(p_photo_key), 300) else photo_key end,
    registered_at = coalesce(registered_at, now()),
    updated_at = now()
  where id = v_id;

  return found;
end;
$$;

create or replace function public.admin_clear_seat(p_password text, p_seat_id text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public._check_role_password('admin', p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  update public.event_seats
  set
    registered = false,
    name = '',
    company = '',
    job_title = '',
    company_desc = '',
    phone = '',
    email = '',
    acta_code = '',
    province = '',
    photo_key = '',
    invitation_slug = null,
    registered_at = null,
    updated_at = now()
  where id = upper(trim(p_seat_id));

  return found;
end;
$$;

create or replace function public.admin_add_table(p_password text)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_next int;
  v_seat int;
  v_seat_id text;
begin
  if not public._check_role_password('admin', p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  select coalesce(max(table_no), 0) + 1 into v_next from public.event_seats;
  for v_seat in 1..10 loop
    v_seat_id := 'T' || lpad(v_next::text, 2, '0') || '-S' || lpad(v_seat::text, 2, '0');
    insert into public.event_seats (id, table_no, seat_no)
    values (v_seat_id, v_next, v_seat)
    on conflict (id) do nothing;
  end loop;
  return v_next;
end;
$$;

create or replace function public.admin_update_stall(
  p_password text,
  p_stall_id text,
  p_company text,
  p_contact_name text default '',
  p_phone text default '',
  p_email text default '',
  p_website text default '',
  p_description text default '',
  p_add_images jsonb default '[]'::jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id text := upper(trim(p_stall_id));
  v_company text := trim(coalesce(p_company, ''));
  v_existing_count int;
  v_key text;
begin
  if not public._check_role_password('admin', p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;
  if char_length(v_company) < 2 then
    raise exception 'Tên doanh nghiệp phải có ít nhất 2 ký tự.';
  end if;

  update public.event_stalls
  set
    registered = true,
    company = left(v_company, 160),
    contact_name = left(trim(coalesce(p_contact_name, '')), 120),
    phone = left(trim(coalesce(p_phone, '')), 30),
    email = left(trim(coalesce(p_email, '')), 160),
    website = left(trim(coalesce(p_website, '')), 200),
    description = left(trim(coalesce(p_description, '')), 500),
    registered_at = coalesce(registered_at, now()),
    updated_at = now()
  where id = v_id;

  if not found then
    return false;
  end if;

  select count(*) into v_existing_count from public.event_stall_images where stall_id = v_id;
  for v_key in select jsonb_array_elements_text(coalesce(p_add_images, '[]'::jsonb))
  loop
    exit when v_existing_count >= 8;
    if length(trim(v_key)) > 0 then
      insert into public.event_stall_images (id, stall_id, key, sort_order)
      values (gen_random_uuid()::text, v_id, left(trim(v_key), 300), v_existing_count);
      v_existing_count := v_existing_count + 1;
    end if;
  end loop;

  return true;
end;
$$;

create or replace function public.admin_clear_stall(p_password text, p_stall_id text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id text := upper(trim(p_stall_id));
begin
  if not public._check_role_password('admin', p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  delete from public.event_stall_images where stall_id = v_id;
  update public.event_stalls
  set
    registered = false,
    company = '',
    contact_name = '',
    phone = '',
    email = '',
    website = '',
    description = '',
    registered_at = null,
    updated_at = now()
  where id = v_id;

  return found;
end;
$$;

create or replace function public.admin_remove_stall_image(p_password text, p_image_id text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public._check_role_password('admin', p_password) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  delete from public.event_stall_images where id = trim(p_image_id);
  return found;
end;
$$;

-- 9. Grant execute on RPCs
grant execute on function public.get_event_layout() to anon, authenticated;
grant execute on function public.register_event_seat(text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.register_event_stall(text, text, text, text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.staff_get_seating_admin(text, text) to anon, authenticated;
grant execute on function public.admin_move_seat(text, text, text) to anon, authenticated;
grant execute on function public.admin_update_seat(text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_clear_seat(text, text) to anon, authenticated;
grant execute on function public.admin_add_table(text) to anon, authenticated;
grant execute on function public.admin_update_stall(text, text, text, text, text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.admin_clear_stall(text, text) to anon, authenticated;
grant execute on function public.admin_remove_stall_image(text, text) to anon, authenticated;

-- 10. SEED DATA: 300 SEATS (30 tables x 10 seats, including 119 registered guests)
insert into public.event_seats (
  id, table_no, seat_no, registered, name, company, job_title, acta_code, province, photo_key, registered_at
)
values
${seatRowsSql.join(',\n')}
on conflict (id) do nothing;

-- 11. SEED DATA: 40 EXHIBITION STALLS (A01-A20 left, B01-B20 right, including 9 registered)
insert into public.event_stalls (
  id, code, side, position, registered, company, contact_name, website, description, registered_at
)
values
${stallRowsSql.join(',\n')}
on conflict (id) do nothing;

-- 12. SEED DATA: STALL PRODUCT IMAGES (11 images)
insert into public.event_stall_images (id, stall_id, key, sort_order)
values
${stallImageRowsSql.join(',\n')}
on conflict (id) do nothing;
`;

fs.writeFileSync(outPath, sql, 'utf8');
console.log(
  `Generated ${outPath}: ${seatRowsSql.length} seats, ${stallRowsSql.length} stalls, ${stallImageRowsSql.length} stall images.`,
);
