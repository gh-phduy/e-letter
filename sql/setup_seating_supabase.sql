-- ============================================================================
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
  select to_jsonb(array['Hà Nội', 'Hải Phòng', 'Huế', 'Đà Nẵng', 'TP. Hồ Chí Minh', 'Cần Thơ', 'An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng', 'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Tĩnh', 'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lạng Sơn', 'Lào Cai', 'Lâm Đồng', 'Nghệ An', 'Ninh Bình', 'Phú Thọ', 'Quảng Ngãi', 'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh', 'Thái Nguyên', 'Thanh Hóa', 'Tuyên Quang', 'Vĩnh Long']::text[]);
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
  ('T01-S01', 1, 1, true, 'Nguyễn Mộng Tường Lam', '', 'Nhân viên cty', 'VN-20024', 'TP. Hồ Chí Minh', 'photos/c4eeeece-109f-4665-9096-ccf10d1253cf.jpg', now()),
  ('T01-S02', 1, 2, true, 'Trần Phạm Thanh Thảo', '', 'Nhân viên công ty', 'VN-20464', 'TP. Hồ Chí Minh', 'photos/3378eae7-0edf-4de8-83e0-717e77922df3.jpg', now()),
  ('T01-S03', 1, 3, true, 'Lê Minh Tuấn', 'CTY TNHH NGỌC ANH VERSATILE TRADE', 'Giám Đốc Kinh Doanh', '', 'Vĩnh Long', 'photos/565cad63-ba2a-434b-9cc1-51cbcd3567e8.jpg', now()),
  ('T01-S04', 1, 4, true, 'Lê Nguyễn Hoàng Phát', '', 'IT', 'VN-21090', 'TP. Hồ Chí Minh', 'photos/8dff3a3b-04ca-4d05-86cf-a413cbe6b633.jpg', now()),
  ('T01-S05', 1, 5, true, 'Trần Mai Thy', '', 'IT', 'VN-12214', 'TP. Hồ Chí Minh', 'photos/cb5d9120-9929-46e7-9dd9-9fed0a77fad3.jpg', now()),
  ('T01-S06', 1, 6, true, 'Ngô Văn Liêm', 'CTY CP KHOA HỌC MÁY TÍNH TYMOCA', 'Chủ Tịch', '', 'Vĩnh Long', 'photos/2049a4ef-c425-475f-a278-62ec9b298dd8.jpg', now()),
  ('T01-S07', 1, 7, true, 'Lê Thị Mỹ Hảo', '', 'Cổ đông cộng đồng', 'VN-12306', 'TP. Hồ Chí Minh', 'photos/3fb8e873-00ca-48e9-b04e-b3045c668faf.jpg', now()),
  ('T01-S08', 1, 8, true, 'Nguyễn minh trí', 'Công ty cổ phần thương mại điện tử Hoa Lan Cattleya', '', 'VN-11003', 'TP. Hồ Chí Minh', 'photos/54bd0457-083d-4358-b791-101f3e7318dc.jpg', now()),
  ('T01-S09', 1, 9, true, 'Lê như ý', '', '', 'VN-12212', 'TP. Hồ Chí Minh', 'photos/10cf0c1e-ad1b-4631-aedb-ffdb7d42bbe9.jpg', now()),
  ('T01-S10', 1, 10, true, 'Trần Ngọc Nguyên', '', 'Nhân viên cty', 'VN-17361', 'TP. Hồ Chí Minh', 'photos/a56c34ff-ec63-4265-9196-2632023582d7.jpg', now()),
  ('T02-S01', 2, 1, true, 'Le Thi Tam', 'Spa', 'Spa', '', 'TP. Hồ Chí Minh', 'photos/709fb56f-0971-44ac-949e-562f277c3579.jpg', now()),
  ('T02-S02', 2, 2, true, 'Đàm Thị Nguyệt', '', 'Minh sứ Trưởng lão', 'VN-12327', 'Thanh Hóa', 'photos/b090aab5-0087-4138-8a80-70d57a19e492.jpg', now()),
  ('T02-S03', 2, 3, true, 'Nguyễn Thị Hiền', '', 'Ms Trưởng lão', 'VN-13629', 'Hải Phòng', 'photos/e8f55f41-09f2-4f15-a512-43381a4f16d6.jpg', now()),
  ('T02-S04', 2, 4, true, 'Bùi Thị Định', '', '', 'VN-19995', 'TP. Hồ Chí Minh', 'photos/887f6b3d-2a24-47fa-975e-077285fa9d6a.jpg', now()),
  ('T02-S05', 2, 5, true, 'Đoàn Thị Ngọc Hà', 'ACTA', '', 'VN-15338', 'TP. Hồ Chí Minh', 'photos/c5063d26-de14-446b-a353-c056237c65f6.jpg', now()),
  ('T02-S06', 2, 6, true, 'Nguyễn Thanh Hải', '', '', '', 'TP. Hồ Chí Minh', 'photos/8fa40e23-cb36-417c-8022-1882a314839c.jpg', now()),
  ('T02-S07', 2, 7, true, 'Nguyễn Đoàn Gia Minh', '', '', 'VN-19782', 'TP. Hồ Chí Minh', 'photos/9b287d45-6326-49da-b036-9437db1699a3.jpg', now()),
  ('T02-S08', 2, 8, true, 'Lý Phạm Thị', '', 'Cổ đông chuyên gia', 'VN-13693', 'Hải Phòng', 'photos/f406ca7b-cfd5-4e34-8a31-e6bb58244308.jpg', now()),
  ('T02-S09', 2, 9, true, 'Hoàng Thị Miết', '', '', 'VN-13499', 'Hải Phòng', 'photos/09d05b65-d22f-4735-8b3b-1ea91a4f4eea.jpg', now()),
  ('T02-S10', 2, 10, true, 'Vũ Thị Nhung', '', 'Minh sứ Trưởng lão', 'VN-13774', 'Hải Phòng', 'photos/87db11ae-cf5e-4957-9f58-496944112669.jpg', now()),
  ('T03-S01', 3, 1, true, 'Trần Thế Huy', 'Công ty TNHH Bluelife', 'Trưởng phòng nội địa', 'VN-20209', 'TP. Hồ Chí Minh', 'photos/6f507f2d-4b05-4a15-80bf-bfb8cb2534d7.jpg', now()),
  ('T03-S02', 3, 2, true, 'Nguyễn Hoàng Thiên Thảo', 'Công ty TNHH Bluelife', 'Trưởng phòng kênh Siêu thị', 'THANH', 'TP. Hồ Chí Minh', 'photos/a5ea8c20-0787-4167-9796-48959403adf0.jpg', now()),
  ('T03-S03', 3, 3, true, 'Vương Thị Thanh Thảo', 'TNHH TRUNG TÂM MAMALIHO', 'Giám Đốc', 'VN-19987', 'TP. Hồ Chí Minh', 'photos/873cc06a-daa9-4183-b9c1-8418cc616ae7.jpg', now()),
  ('T03-S04', 3, 4, true, 'Đào Xuân Sơn', 'Công ty Luật Justiva Law', 'P Chủ tịch', '', 'TP. Hồ Chí Minh', 'photos/b755ccce-50a7-4f49-b93b-0adc1f72186e.jpg', now()),
  ('T03-S05', 3, 5, true, 'Trần Anh Thư', 'Acta', '', 'VN-11005', 'TP. Hồ Chí Minh', 'photos/b8c115e3-9753-4b05-b4fc-5fd33778d5bb.jpg', now()),
  ('T03-S06', 3, 6, true, 'Tô Huy Thông', '', '', 'VN-11000', 'TP. Hồ Chí Minh', 'photos/1c8c7926-d60d-4ee1-aebe-c292dfaebd73.jpg', now()),
  ('T03-S07', 3, 7, true, 'Nguyễn Mộng Tuyền', '', '', 'VN-19910', 'TP. Hồ Chí Minh', 'photos/3075c1e0-0cab-4f54-987c-e52e042f10a5.jpg', now()),
  ('T03-S08', 3, 8, true, 'Nguyên thị phương', 'Ecofusion', 'Giám đốc', '', 'TP. Hồ Chí Minh', 'photos/447e952a-e15d-4576-a387-47d365edf056.jpg', now()),
  ('T03-S09', 3, 9, true, 'Trần Thanh Hiền', 'Công ty TNHH Bluelife', 'Giám Đốc', 'VN-20209', 'TP. Hồ Chí Minh', 'photos/0e4cfee6-9d2b-4397-be84-d5ed3b1c2944.jpg', now()),
  ('T03-S10', 3, 10, true, 'Trần Ngật Quang', 'Công ty TNHH Bluelife', 'Trưởng phòng xuất khẩu', 'VN-20209', 'TP. Hồ Chí Minh', 'photos/b3976eeb-135b-41ed-84bf-24aa62f56f30.jpg', now()),
  ('T04-S01', 4, 1, true, 'Bùi Văn Thanh', '', '', 'VN-20000', 'Tây Ninh', 'photos/6ab6521f-1829-490d-9f68-1ad3206e2662.jpg', now()),
  ('T04-S02', 4, 2, true, 'Đỗ Duy Nam', '', '', 'VN-19986', 'TP. Hồ Chí Minh', 'photos/48219b96-4e83-4f62-aafb-b51a6c65c023.jpg', now()),
  ('T04-S03', 4, 3, true, 'Huỳnh Nguyễn Thanh Vân', '', '', 'VN-20228', 'TP. Hồ Chí Minh', 'photos/ae27744b-4971-4969-8077-c6cb2267b805.jpg', now()),
  ('T04-S04', 4, 4, true, 'Nguyễn Thị Bích Thủy', '', '', 'VN-20107', 'TP. Hồ Chí Minh', 'photos/b40c49af-d21e-447c-868b-6ee52644a7ed.jpg', now()),
  ('T04-S05', 4, 5, true, 'Diêu Bảo Phát', '', '', 'VN-20105', 'TP. Hồ Chí Minh', 'photos/dcb39fbf-63ab-4f01-bdf2-8cb4fdc457a2.jpg', now()),
  ('T04-S06', 4, 6, true, 'Cổ Nguyên Vũ', '', 'Giám đốc tài chính', 'VN-12400', 'TP. Hồ Chí Minh', 'photos/9d3a9edf-a0ca-4d77-9643-4908ced85a72.jpg', now()),
  ('T04-S07', 4, 7, true, 'Lý Thanh Thảo', '', '', 'VN-20737', 'TP. Hồ Chí Minh', 'photos/30ec2159-c86f-4663-bbdc-876ed2ff6819.jpg', now()),
  ('T04-S08', 4, 8, true, 'Cao Thị Thơm', '', '', 'VN-19935', 'TP. Hồ Chí Minh', 'photos/96713c49-054e-4756-8e36-436b6e9cbc3e.jpg', now()),
  ('T04-S09', 4, 9, true, 'Võ Bảo Vinh', 'Mamaliho', 'Giám đốc', 'VN-19988', 'TP. Hồ Chí Minh', 'photos/5d8ff22e-24e2-470c-a386-5d9adb163ed4.jpg', now()),
  ('T04-S10', 4, 10, true, 'Lê Thị Hân', '', '', 'VN-19931', 'Quảng Trị', 'photos/94d13526-0d88-4c46-842a-a29e4b018fa0.jpg', now()),
  ('T05-S01', 5, 1, false, '', '', '', '', '', '', null),
  ('T05-S02', 5, 2, false, '', '', '', '', '', '', null),
  ('T05-S03', 5, 3, true, 'Hoàng Anh Tuấn', '', '', 'VN-19938', 'TP. Hồ Chí Minh', 'photos/a39b06c5-13dc-47a1-b9f8-88f0ee0b2c29.jpg', now()),
  ('T05-S04', 5, 4, true, 'Nguyễn Thị Chỉnh', '', '', 'VN-20309', 'TP. Hồ Chí Minh', 'photos/daa0f9a0-b866-42df-ba6b-907e31a3cf6c.jpg', now()),
  ('T05-S05', 5, 5, true, 'Trần Thị Xanh', '', '', 'VN-19991', 'TP. Hồ Chí Minh', 'photos/5817704d-1b7b-4867-b3ed-ad83dda31322.jpg', now()),
  ('T05-S06', 5, 6, true, 'Phùng Thị Túy', '', '', 'VN-20428', 'TP. Hồ Chí Minh', 'photos/786fcbc9-268b-422c-a16a-e71eae36ceb9.jpg', now()),
  ('T05-S07', 5, 7, true, 'Trịnh Thị Ngà', '', '', 'VN-19925', 'TP. Hồ Chí Minh', 'photos/0fedc564-3e1c-4bad-8283-288767542cfa.jpg', now()),
  ('T05-S08', 5, 8, true, 'Dương Thị Ánh Tuyết', '', '', 'VN-20337', 'TP. Hồ Chí Minh', 'photos/7a8d00b6-d23d-4caa-916e-1adc1b148831.jpg', now()),
  ('T05-S09', 5, 9, true, 'Nguyên Anh Được', '', '', 'VN-19948', 'TP. Hồ Chí Minh', 'photos/f0efcde1-3e8f-41e2-a45d-ba69ca2e2539.jpg', now()),
  ('T05-S10', 5, 10, true, 'Nguyễn Mộng Tường Lam', '', '', 'VN-20024', 'TP. Hồ Chí Minh', 'photos/48703483-7924-41f9-b157-e6e5295d1e63.jpg', now()),
  ('T06-S01', 6, 1, true, 'Đỗ Thị Hoàng Kim', '', 'Cổ đông cộng đồng', 'VN-12409', 'TP. Hồ Chí Minh', 'photos/573e0499-0a73-444d-b6b9-cf8f6672968c.jpg', now()),
  ('T06-S02', 6, 2, true, 'Như Sỹ Hải', '', 'Cổ đông cộng đồng', 'VN-12964', 'TP. Hồ Chí Minh', 'photos/12d6e2ba-b354-43c5-8490-ce50dc5de38a.jpg', now()),
  ('T06-S03', 6, 3, true, 'Phạm Thị Ban', '', '', 'VN-20932', 'Lâm Đồng', 'photos/7508a3aa-bafe-487c-baa3-0f0dd8c715c1.jpg', now()),
  ('T06-S04', 6, 4, true, 'Trần Thị Thu Thuỷ', '', 'Cổ đông X3 của ACTA', 'VN-19886', 'TP. Hồ Chí Minh', 'photos/71246fbc-e958-40ff-a540-44d95f4a42a9.jpg', now()),
  ('T06-S05', 6, 5, true, 'THAI VI HUE', '', 'Thành viên', 'VN-21124', 'TP. Hồ Chí Minh', 'photos/c4b2ebfd-c53b-44c6-80cb-e8c0091c4de5.jpg', now()),
  ('T06-S06', 6, 6, true, 'le minh phung', '', 'A phụng', '', 'TP. Hồ Chí Minh', 'photos/b510f125-4c80-41c2-88ce-db379e89b5f3.jpg', now()),
  ('T06-S07', 6, 7, true, 'NGUYỄN DUY CHƯỞNG', '', 'CTV', 'VN-20666', 'TP. Hồ Chí Minh', 'photos/6e7a20cf-3a3a-466a-915f-24d30f1cc6c0.jpg', now()),
  ('T06-S08', 6, 8, true, 'LÊ TẤN SANG', '', 'Phó giám đốc phát triển thị CTY ACTA', 'VN-16079', 'TP. Hồ Chí Minh', 'photos/cd642a85-2782-4603-8117-f35e9d48469b.jpg', now()),
  ('T06-S09', 6, 9, true, 'Cao Cẩm Hào', '', '', 'VN-18856', 'TP. Hồ Chí Minh', 'photos/aa268572-6fb2-4d01-83a6-0037b802d76f.jpg', now()),
  ('T06-S10', 6, 10, true, 'Nguyễn Thị Hiền', 'nguyenhien03624@gmail.com', 'Nhân viên', 'VN-20732', 'TP. Hồ Chí Minh', 'photos/f44b4c09-2290-4f1c-89a9-889c75ab8a17.jpg', now()),
  ('T07-S01', 7, 1, true, 'lê nguyễn huỳnh anh', '', '', 'VN-17264', 'TP. Hồ Chí Minh', 'photos/e0120ea2-87a3-4197-9599-af4022387110.jpg', now()),
  ('T07-S02', 7, 2, true, 'Nguyễn Hữu Nghĩa', '', '', 'VN-16303', 'TP. Hồ Chí Minh', 'photos/83144900-3de2-455f-a0c1-459e77806ece.jpg', now()),
  ('T07-S03', 7, 3, true, 'Chu Văn Lĩnh', '', '', 'VN-17473', 'TP. Hồ Chí Minh', 'photos/ed648d63-b6e1-40e9-b8b2-ee844ec21f91.jpg', now()),
  ('T07-S04', 7, 4, true, 'Nhữ Thị Thủy', '', 'Cổ đông cộng đồng', 'VN-14276', 'TP. Hồ Chí Minh', 'photos/60dda9c7-e1f3-44ca-85eb-ad2ce86ae52e.jpg', now()),
  ('T07-S05', 7, 5, true, 'Lê Hoàng Lộc', 'EMILIN CO., LTD', 'Ceo', '', 'TP. Hồ Chí Minh', 'photos/8dc536f0-883f-4070-a011-b398ad11e015.jpg', now()),
  ('T07-S06', 7, 6, true, 'Nguyễn Mạnh Bằng', '', '', 'VN-21101', 'TP. Hồ Chí Minh', 'photos/e85df6e7-e819-4c58-9420-1bf8b9472411.jpg', now()),
  ('T07-S07', 7, 7, true, 'Trần Thị Thanh Hoa', '', '', 'VN-19958', 'TP. Hồ Chí Minh', 'photos/c4631290-19da-4fb1-8b8b-bf8889713532.jpg', now()),
  ('T07-S08', 7, 8, true, 'Phí Thị Tươi', '', '', 'VN-19232', 'Hải Phòng', 'photos/f6ca2842-2247-41db-b80b-4806c50b0a8d.jpg', now()),
  ('T07-S09', 7, 9, true, 'Nguyễn Mạnh Bằng', '', '', 'VN-21101', 'TP. Hồ Chí Minh', 'photos/5e8e3e40-37b8-410d-a9f6-a64018a894d8.jpg', now()),
  ('T07-S10', 7, 10, true, 'nguyễn đăng khoa', '', 'phó giám đốc kinh doanh', 'VN-17262', 'TP. Hồ Chí Minh', 'photos/7728f204-e070-40f3-9707-a9aae58c1d22.jpg', now()),
  ('T08-S01', 8, 1, true, 'Nguyễn Phương Duy', '', 'Cổ đông chuyên gia', 'VN-20567', 'TP. Hồ Chí Minh', 'photos/dd3d6489-c4f7-43fc-940f-2b22e3c04171.jpg', now()),
  ('T08-S02', 8, 2, true, 'Ngô Hoàng Thông', '', 'Cổ đông chuyên gia', 'VN-16345', 'TP. Hồ Chí Minh', 'photos/736cbe60-55e2-40b9-a6cc-92c580f83f15.jpg', now()),
  ('T08-S03', 8, 3, true, 'Nguyễn Mạnh Thắng', '', 'Nhân viên', 'VN-20508', 'TP. Hồ Chí Minh', 'photos/7821c78b-6a87-42f5-b0e5-861de612136d.jpg', now()),
  ('T08-S04', 8, 4, true, 'Nguyễn Quốc Huy', '', 'Cổ đông chuyên gia', 'VN-20562', '', 'photos/eb1cfe07-cce8-4cd3-bce3-bbae05cc39dd.jpg', now()),
  ('T08-S05', 8, 5, true, 'Nguyễn Minh Hùng', '', 'Cổ đông chuyên gia', 'VN-20506', 'TP. Hồ Chí Minh', 'photos/7ca34601-8e16-47bc-a1d4-1dfb7ae966c5.jpg', now()),
  ('T08-S06', 8, 6, true, 'Nguyễn Hoàng Minh Khôi', '', 'Cổ đông chuyên gia', 'VN-20556', 'TP. Hồ Chí Minh', 'photos/452f5b08-15b7-499c-a571-2a8b20078708.jpg', now()),
  ('T08-S07', 8, 7, true, 'PHẠM THỊ LẠI', '', 'X3', 'VN-19807', 'TP. Hồ Chí Minh', 'photos/62708ebd-9ff7-4ad8-acc5-daa9c2ad5441.jpg', now()),
  ('T08-S08', 8, 8, true, 'LÊ VĂN THỊNH', '', 'Dân thường', 'VN-20607', 'Đồng Nai', 'photos/a6b81311-c99d-4c06-8771-eb246c5ae384.jpg', now()),
  ('T08-S09', 8, 9, true, 'Phạm Thương Thúy', '', '', 'VN-19633', 'TP. Hồ Chí Minh', 'photos/6deaf467-847d-4903-b8d1-c5e4103570cb.jpg', now()),
  ('T08-S10', 8, 10, true, 'Trần Thanh Trúc', '', '', 'VN-20311', 'TP. Hồ Chí Minh', 'photos/2a0b6207-cb0a-4f41-9699-da4eb9e4c058.jpg', now()),
  ('T09-S01', 9, 1, true, 'Nguyễn Bá Đạt', '', '+84865623643', 'VN-20919', 'TP. Hồ Chí Minh', 'photos/c1d69c14-d488-469d-a3a8-8d5501dbc64c.jpg', now()),
  ('T09-S02', 9, 2, true, 'VŨ THỊ HỒNG', 'SÀN THƯƠNG MẠI ĐIỆN TỬ ATCA', 'Cổ đông cộng đồng', 'VN-12274', 'Ninh Bình', 'photos/030ad815-0f9e-4c5d-b6d7-4b93994faec5.jpg', now()),
  ('T09-S03', 9, 3, true, 'Lê tất Sinh', '', 'Cổ đông cộng đồng', 'VN-12540', 'Ninh Bình', 'photos/bf80fffc-a980-4b42-bec2-5aed7ba67aa9.jpg', now()),
  ('T09-S04', 9, 4, true, 'Ngô Thanh Hoàn', '', '', 'VN-12624', '', 'photos/ca5c41ce-7c77-4f27-b796-f1a23173f0f1.jpg', now()),
  ('T09-S05', 9, 5, true, 'Nguyễn Ngọc Tiến', '', '', 'VN-11127', '', 'photos/67b738ae-9720-4f68-bd1e-99baaf0d7986.jpg', now()),
  ('T09-S06', 9, 6, true, 'NGUYỄN VĂN HOÀN', 'CTY AN NHIÊN', 'GIÁM ĐỐC CTY AN NHIÊN', 'VN-20975', 'Hà Nội', 'photos/eb6b24b4-0f31-463c-ad2f-414e6c50f5ba.jpg', now()),
  ('T09-S07', 9, 7, true, 'Hà Thị Vân Anh', '', 'Giảng Viên Đại học y dược', 'VN-21064', 'Hà Nội', 'photos/63841906-2b8a-4005-8626-1729c1dc2cae.jpg', now()),
  ('T09-S08', 9, 8, true, 'Trần Văn Chung', '', '', 'VN-21074', 'Hưng Yên', 'photos/96f0675f-0424-444e-8b5b-3f4ff1d956e5.jpg', now()),
  ('T09-S09', 9, 9, true, 'Nguyễn Thị vượng', '', 'Minh sứ trưởng lão', 'VN-12395', 'Ninh Bình', 'photos/1bfb8861-8b77-497d-8b83-e60c03bf9339.jpg', now()),
  ('T09-S10', 9, 10, true, 'Tôn Đức Thịnh', '', '', 'VN-20620', 'Đồng Nai', 'photos/847ec414-d649-42ca-97aa-1daab86c2fb7.jpg', now()),
  ('T10-S01', 10, 1, false, '', '', '', '', '', '', null),
  ('T10-S02', 10, 2, false, '', '', '', '', '', '', null),
  ('T10-S03', 10, 3, false, '', '', '', '', '', '', null),
  ('T10-S04', 10, 4, false, '', '', '', '', '', '', null),
  ('T10-S05', 10, 5, false, '', '', '', '', '', '', null),
  ('T10-S06', 10, 6, false, '', '', '', '', '', '', null),
  ('T10-S07', 10, 7, false, '', '', '', '', '', '', null),
  ('T10-S08', 10, 8, false, '', '', '', '', '', '', null),
  ('T10-S09', 10, 9, false, '', '', '', '', '', '', null),
  ('T10-S10', 10, 10, false, '', '', '', '', '', '', null),
  ('T11-S01', 11, 1, false, '', '', '', '', '', '', null),
  ('T11-S02', 11, 2, true, 'Nguyễn Thị Nhị', '', 'Cổ đông cộng đồng', 'VN-12333', 'TP. Hồ Chí Minh', 'photos/a4c4aaf2-d163-4f34-bede-f802a562b45b.jpg', now()),
  ('T11-S03', 11, 3, false, '', '', '', '', '', '', null),
  ('T11-S04', 11, 4, false, '', '', '', '', '', '', null),
  ('T11-S05', 11, 5, false, '', '', '', '', '', '', null),
  ('T11-S06', 11, 6, false, '', '', '', '', '', '', null),
  ('T11-S07', 11, 7, true, 'Hồ Trọng Huy', '', '', 'VN-20676', 'TP. Hồ Chí Minh', 'photos/c7a0f06a-064e-44a6-aeaa-c0293812283d.jpg', now()),
  ('T11-S08', 11, 8, true, 'ngô Hoàng Phượng', '', 'khách mời', 'VN-11397', 'Lâm Đồng', 'photos/eddfca56-5bd5-4242-85dc-83356367ae53.jpg', now()),
  ('T11-S09', 11, 9, false, '', '', '', '', '', '', null),
  ('T11-S10', 11, 10, false, '', '', '', '', '', '', null),
  ('T12-S01', 12, 1, false, '', '', '', '', '', '', null),
  ('T12-S02', 12, 2, false, '', '', '', '', '', '', null),
  ('T12-S03', 12, 3, false, '', '', '', '', '', '', null),
  ('T12-S04', 12, 4, true, 'Đỗ Thanh Phương', 'Công ty TNHH phát triển P&K', '', '', 'TP. Hồ Chí Minh', 'photos/1544456e-0048-42ac-b508-995bd6dc6f24.jpg', now()),
  ('T12-S05', 12, 5, true, 'Vũ Thanh Tâm', '', '', '', '', 'photos/c1bda844-ceab-4b1b-810c-188cbc9d07a4.jpg', now()),
  ('T12-S06', 12, 6, true, 'Nguyễn Minh Hằng', '', '', 'VN-11461', '', 'photos/b795469f-6c26-449f-86ba-d81dfcbc398b.jpg', now()),
  ('T12-S07', 12, 7, false, '', '', '', '', '', '', null),
  ('T12-S08', 12, 8, true, 'Trần Thị Kim Tuyến', '', '', 'VN-16305', 'TP. Hồ Chí Minh', 'photos/e01a09dd-f151-46fe-8021-da58ff5af0cc.jpg', now()),
  ('T12-S09', 12, 9, true, 'Trần Thị Tố Nga', '', '', 'VN-21096', 'TP. Hồ Chí Minh', 'photos/e18c5320-4b3a-445e-b934-a5a9788cf2b5.jpg', now()),
  ('T12-S10', 12, 10, false, '', '', '', '', '', '', null),
  ('T13-S01', 13, 1, true, 'DƯƠNG THỊ HỒNG THẮM', '', '', 'VN-19747', 'TP. Hồ Chí Minh', 'photos/b5c8edbd-9643-4884-a604-92bd370176a4.jpg', now()),
  ('T13-S02', 13, 2, false, '', '', '', '', '', '', null),
  ('T13-S03', 13, 3, true, 'PHẠM THỊ HÀ', '', '', 'VN-14679', 'Lâm Đồng', 'photos/f9016de8-5d21-42d3-a803-98f34e0ac162.jpg', now()),
  ('T13-S04', 13, 4, true, 'Mạc Quang Dương', '', '', 'VN-19996', 'TP. Hồ Chí Minh', 'photos/19157ca5-f269-4587-bd9f-154b4765d86c.jpg', now()),
  ('T13-S05', 13, 5, true, 'Nguyễn Minh Sơn', '', '', 'VN-20233', 'Tây Ninh', 'photos/14d71c8d-72ef-4053-9e23-fdbc4b9f401c.jpg', now()),
  ('T13-S06', 13, 6, true, 'Nguyễn Hoàng Mộng Thủy', '', '', 'VN-19783', 'TP. Hồ Chí Minh', 'photos/9e0fa7f9-d752-4abf-8ad7-01297fb516eb.jpg', now()),
  ('T13-S07', 13, 7, true, 'Lê Thị Thắng', '', '', 'VN-20644', 'TP. Hồ Chí Minh', 'photos/0ab3b01d-567e-45d7-afc2-dc0adb91dfbb.jpg', now()),
  ('T13-S08', 13, 8, true, 'Hoàng Thị Thu Hiền', 'Cty CP Dịch Vụ AIO', 'Phó Giám Đốc', 'VN-20906', 'TP. Hồ Chí Minh', 'photos/220e8617-4387-46c8-baab-3d2801a5c4be.jpg', now()),
  ('T13-S09', 13, 9, true, 'Nguyễn Hoàng Tuấn', 'Công ty Cổ phần Dịch vụ AIO', 'Trưởng phòng kinh doanh', 'VN-21023', 'TP. Hồ Chí Minh', 'photos/63e6b27a-ca2a-4bdb-a5b3-94b6b100190b.jpg', now()),
  ('T13-S10', 13, 10, true, 'VŨ THỊ KHÁNH', '', 'Khách mời', 'VN-20357', 'TP. Hồ Chí Minh', 'photos/ffe45c98-dd05-4879-985c-84699408242b.jpg', now()),
  ('T14-S01', 14, 1, false, '', '', '', '', '', '', null),
  ('T14-S02', 14, 2, false, '', '', '', '', '', '', null),
  ('T14-S03', 14, 3, false, '', '', '', '', '', '', null),
  ('T14-S04', 14, 4, false, '', '', '', '', '', '', null),
  ('T14-S05', 14, 5, false, '', '', '', '', '', '', null),
  ('T14-S06', 14, 6, true, 'NGUYEN THUY CHIEU AN', 'CONG TY CO PHAN DUOC PHAM ASTRA', 'GIAM DOC', 'VN-21153', 'Đồng Nai', 'photos/68e25b80-de4e-4d77-a36c-a5dd422b2adf.jpg', now()),
  ('T14-S07', 14, 7, false, '', '', '', '', '', '', null),
  ('T14-S08', 14, 8, false, '', '', '', '', '', '', null),
  ('T14-S09', 14, 9, false, '', '', '', '', '', '', null),
  ('T14-S10', 14, 10, false, '', '', '', '', '', '', null),
  ('T15-S01', 15, 1, false, '', '', '', '', '', '', null),
  ('T15-S02', 15, 2, false, '', '', '', '', '', '', null),
  ('T15-S03', 15, 3, false, '', '', '', '', '', '', null),
  ('T15-S04', 15, 4, false, '', '', '', '', '', '', null),
  ('T15-S05', 15, 5, false, '', '', '', '', '', '', null),
  ('T15-S06', 15, 6, false, '', '', '', '', '', '', null),
  ('T15-S07', 15, 7, false, '', '', '', '', '', '', null),
  ('T15-S08', 15, 8, false, '', '', '', '', '', '', null),
  ('T15-S09', 15, 9, false, '', '', '', '', '', '', null),
  ('T15-S10', 15, 10, false, '', '', '', '', '', '', null),
  ('T16-S01', 16, 1, false, '', '', '', '', '', '', null),
  ('T16-S02', 16, 2, false, '', '', '', '', '', '', null),
  ('T16-S03', 16, 3, false, '', '', '', '', '', '', null),
  ('T16-S04', 16, 4, false, '', '', '', '', '', '', null),
  ('T16-S05', 16, 5, false, '', '', '', '', '', '', null),
  ('T16-S06', 16, 6, false, '', '', '', '', '', '', null),
  ('T16-S07', 16, 7, false, '', '', '', '', '', '', null),
  ('T16-S08', 16, 8, false, '', '', '', '', '', '', null),
  ('T16-S09', 16, 9, false, '', '', '', '', '', '', null),
  ('T16-S10', 16, 10, false, '', '', '', '', '', '', null),
  ('T17-S01', 17, 1, true, 'Phùng Bích', '', 'chuyên viên', 'VN-12234', 'Đà Nẵng', 'photos/fb9c136c-38d2-4d23-9c97-350d5dbf92e6.jpg', now()),
  ('T17-S02', 17, 2, false, '', '', '', '', '', '', null),
  ('T17-S03', 17, 3, false, '', '', '', '', '', '', null),
  ('T17-S04', 17, 4, false, '', '', '', '', '', '', null),
  ('T17-S05', 17, 5, false, '', '', '', '', '', '', null),
  ('T17-S06', 17, 6, false, '', '', '', '', '', '', null),
  ('T17-S07', 17, 7, true, 'Phùng Bích', '', 'chuyên viên', 'VN-12234', 'Đà Nẵng', 'photos/1f84b0d2-b8a9-41ff-8b35-b9121d5e8986.jpg', now()),
  ('T17-S08', 17, 8, true, 'Nguyễn Hữu Trúc phương', '', '', 'VN-12227', 'Vĩnh Long', 'photos/5778142c-f6e9-48ba-99fe-e1ae4136e9ea.jpg', now()),
  ('T17-S09', 17, 9, false, '', '', '', '', '', '', null),
  ('T17-S10', 17, 10, false, '', '', '', '', '', '', null),
  ('T18-S01', 18, 1, true, 'Lê Minh Đức', '', 'Cổ đông cộng đồng', 'VN-20607', 'TP. Hồ Chí Minh', 'photos/81677ac4-1346-4b5e-b363-b04057012bb2.jpg', now()),
  ('T18-S02', 18, 2, true, 'Trần Thị Hà', '', 'Cổ đông cộng đồng', 'VN-16378', 'TP. Hồ Chí Minh', 'photos/df52e08a-6a54-487e-9129-5da6e76a9dab.jpg', now()),
  ('T18-S03', 18, 3, true, 'Thái Nguyên Khôi', '', 'Cổ đông cộng đồng', 'VN-20323', 'TP. Hồ Chí Minh', 'photos/39a11ece-b6c5-4aca-8b70-38f4d601d458.jpg', now()),
  ('T18-S04', 18, 4, true, 'Nguyễn Thị Út Phương', '', 'Cổ đông cộng đồng', 'VN-20596', 'TP. Hồ Chí Minh', 'photos/55897754-8a90-4a6e-99a3-6b8aab93bd51.jpg', now()),
  ('T18-S05', 18, 5, true, 'Vi Mộng Hằng', '', 'Cổ đông cộng đồng', 'VN-16377', 'TP. Hồ Chí Minh', 'photos/2fc2f154-be3f-4f3d-914a-3a24257ffb2d.jpg', now()),
  ('T18-S06', 18, 6, true, 'Nguyễn Thị Minh Trang', '', 'Cổ đông cộng đồng', 'VN-20641', 'TP. Hồ Chí Minh', 'photos/f151851f-9fe2-4b61-bac7-645bb227257e.jpg', now()),
  ('T18-S07', 18, 7, true, 'Phạm Thị Nguyền', '', 'Cổ đông cộng đồng', 'VN-20677', 'TP. Hồ Chí Minh', 'photos/d9bfd268-efe9-4c0f-9867-c92a98a354e7.jpg', now()),
  ('T18-S08', 18, 8, true, 'Hồ Trọng Huy', '', '', 'VN-20676', 'TP. Hồ Chí Minh', 'photos/44ff95ff-8fff-469d-8a46-62a274bbacb4.jpg', now()),
  ('T18-S09', 18, 9, true, 'Lê Hoàng Lộc', '', '', 'VN-20708', 'TP. Hồ Chí Minh', 'photos/69d6d428-3bfa-4e8c-88b6-fc1cb1137d5e.jpg', now()),
  ('T18-S10', 18, 10, true, 'Nguyễn Thị Lệ', '', 'Cổ đông cộng đồng', 'VN-12607', 'TP. Hồ Chí Minh', 'photos/14e8800c-7c5b-448c-a9fb-35708ea79f3f.jpg', now()),
  ('T19-S01', 19, 1, false, '', '', '', '', '', '', null),
  ('T19-S02', 19, 2, false, '', '', '', '', '', '', null),
  ('T19-S03', 19, 3, false, '', '', '', '', '', '', null),
  ('T19-S04', 19, 4, false, '', '', '', '', '', '', null),
  ('T19-S05', 19, 5, false, '', '', '', '', '', '', null),
  ('T19-S06', 19, 6, false, '', '', '', '', '', '', null),
  ('T19-S07', 19, 7, false, '', '', '', '', '', '', null),
  ('T19-S08', 19, 8, false, '', '', '', '', '', '', null),
  ('T19-S09', 19, 9, false, '', '', '', '', '', '', null),
  ('T19-S10', 19, 10, false, '', '', '', '', '', '', null),
  ('T20-S01', 20, 1, false, '', '', '', '', '', '', null),
  ('T20-S02', 20, 2, false, '', '', '', '', '', '', null),
  ('T20-S03', 20, 3, false, '', '', '', '', '', '', null),
  ('T20-S04', 20, 4, false, '', '', '', '', '', '', null),
  ('T20-S05', 20, 5, false, '', '', '', '', '', '', null),
  ('T20-S06', 20, 6, false, '', '', '', '', '', '', null),
  ('T20-S07', 20, 7, false, '', '', '', '', '', '', null),
  ('T20-S08', 20, 8, false, '', '', '', '', '', '', null),
  ('T20-S09', 20, 9, false, '', '', '', '', '', '', null),
  ('T20-S10', 20, 10, false, '', '', '', '', '', '', null),
  ('T21-S01', 21, 1, false, '', '', '', '', '', '', null),
  ('T21-S02', 21, 2, false, '', '', '', '', '', '', null),
  ('T21-S03', 21, 3, false, '', '', '', '', '', '', null),
  ('T21-S04', 21, 4, false, '', '', '', '', '', '', null),
  ('T21-S05', 21, 5, false, '', '', '', '', '', '', null),
  ('T21-S06', 21, 6, false, '', '', '', '', '', '', null),
  ('T21-S07', 21, 7, false, '', '', '', '', '', '', null),
  ('T21-S08', 21, 8, false, '', '', '', '', '', '', null),
  ('T21-S09', 21, 9, false, '', '', '', '', '', '', null),
  ('T21-S10', 21, 10, false, '', '', '', '', '', '', null),
  ('T22-S01', 22, 1, false, '', '', '', '', '', '', null),
  ('T22-S02', 22, 2, false, '', '', '', '', '', '', null),
  ('T22-S03', 22, 3, false, '', '', '', '', '', '', null),
  ('T22-S04', 22, 4, false, '', '', '', '', '', '', null),
  ('T22-S05', 22, 5, false, '', '', '', '', '', '', null),
  ('T22-S06', 22, 6, false, '', '', '', '', '', '', null),
  ('T22-S07', 22, 7, false, '', '', '', '', '', '', null),
  ('T22-S08', 22, 8, false, '', '', '', '', '', '', null),
  ('T22-S09', 22, 9, false, '', '', '', '', '', '', null),
  ('T22-S10', 22, 10, false, '', '', '', '', '', '', null),
  ('T23-S01', 23, 1, false, '', '', '', '', '', '', null),
  ('T23-S02', 23, 2, false, '', '', '', '', '', '', null),
  ('T23-S03', 23, 3, false, '', '', '', '', '', '', null),
  ('T23-S04', 23, 4, false, '', '', '', '', '', '', null),
  ('T23-S05', 23, 5, false, '', '', '', '', '', '', null),
  ('T23-S06', 23, 6, false, '', '', '', '', '', '', null),
  ('T23-S07', 23, 7, false, '', '', '', '', '', '', null),
  ('T23-S08', 23, 8, false, '', '', '', '', '', '', null),
  ('T23-S09', 23, 9, false, '', '', '', '', '', '', null),
  ('T23-S10', 23, 10, false, '', '', '', '', '', '', null),
  ('T24-S01', 24, 1, false, '', '', '', '', '', '', null),
  ('T24-S02', 24, 2, false, '', '', '', '', '', '', null),
  ('T24-S03', 24, 3, false, '', '', '', '', '', '', null),
  ('T24-S04', 24, 4, false, '', '', '', '', '', '', null),
  ('T24-S05', 24, 5, false, '', '', '', '', '', '', null),
  ('T24-S06', 24, 6, false, '', '', '', '', '', '', null),
  ('T24-S07', 24, 7, false, '', '', '', '', '', '', null),
  ('T24-S08', 24, 8, false, '', '', '', '', '', '', null),
  ('T24-S09', 24, 9, false, '', '', '', '', '', '', null),
  ('T24-S10', 24, 10, false, '', '', '', '', '', '', null),
  ('T25-S01', 25, 1, false, '', '', '', '', '', '', null),
  ('T25-S02', 25, 2, false, '', '', '', '', '', '', null),
  ('T25-S03', 25, 3, false, '', '', '', '', '', '', null),
  ('T25-S04', 25, 4, false, '', '', '', '', '', '', null),
  ('T25-S05', 25, 5, false, '', '', '', '', '', '', null),
  ('T25-S06', 25, 6, false, '', '', '', '', '', '', null),
  ('T25-S07', 25, 7, false, '', '', '', '', '', '', null),
  ('T25-S08', 25, 8, false, '', '', '', '', '', '', null),
  ('T25-S09', 25, 9, false, '', '', '', '', '', '', null),
  ('T25-S10', 25, 10, false, '', '', '', '', '', '', null),
  ('T26-S01', 26, 1, false, '', '', '', '', '', '', null),
  ('T26-S02', 26, 2, false, '', '', '', '', '', '', null),
  ('T26-S03', 26, 3, false, '', '', '', '', '', '', null),
  ('T26-S04', 26, 4, false, '', '', '', '', '', '', null),
  ('T26-S05', 26, 5, false, '', '', '', '', '', '', null),
  ('T26-S06', 26, 6, false, '', '', '', '', '', '', null),
  ('T26-S07', 26, 7, false, '', '', '', '', '', '', null),
  ('T26-S08', 26, 8, false, '', '', '', '', '', '', null),
  ('T26-S09', 26, 9, false, '', '', '', '', '', '', null),
  ('T26-S10', 26, 10, false, '', '', '', '', '', '', null),
  ('T27-S01', 27, 1, false, '', '', '', '', '', '', null),
  ('T27-S02', 27, 2, false, '', '', '', '', '', '', null),
  ('T27-S03', 27, 3, false, '', '', '', '', '', '', null),
  ('T27-S04', 27, 4, false, '', '', '', '', '', '', null),
  ('T27-S05', 27, 5, false, '', '', '', '', '', '', null),
  ('T27-S06', 27, 6, false, '', '', '', '', '', '', null),
  ('T27-S07', 27, 7, false, '', '', '', '', '', '', null),
  ('T27-S08', 27, 8, false, '', '', '', '', '', '', null),
  ('T27-S09', 27, 9, false, '', '', '', '', '', '', null),
  ('T27-S10', 27, 10, false, '', '', '', '', '', '', null),
  ('T28-S01', 28, 1, false, '', '', '', '', '', '', null),
  ('T28-S02', 28, 2, false, '', '', '', '', '', '', null),
  ('T28-S03', 28, 3, false, '', '', '', '', '', '', null),
  ('T28-S04', 28, 4, false, '', '', '', '', '', '', null),
  ('T28-S05', 28, 5, false, '', '', '', '', '', '', null),
  ('T28-S06', 28, 6, false, '', '', '', '', '', '', null),
  ('T28-S07', 28, 7, false, '', '', '', '', '', '', null),
  ('T28-S08', 28, 8, false, '', '', '', '', '', '', null),
  ('T28-S09', 28, 9, false, '', '', '', '', '', '', null),
  ('T28-S10', 28, 10, false, '', '', '', '', '', '', null),
  ('T29-S01', 29, 1, false, '', '', '', '', '', '', null),
  ('T29-S02', 29, 2, false, '', '', '', '', '', '', null),
  ('T29-S03', 29, 3, false, '', '', '', '', '', '', null),
  ('T29-S04', 29, 4, false, '', '', '', '', '', '', null),
  ('T29-S05', 29, 5, false, '', '', '', '', '', '', null),
  ('T29-S06', 29, 6, false, '', '', '', '', '', '', null),
  ('T29-S07', 29, 7, false, '', '', '', '', '', '', null),
  ('T29-S08', 29, 8, false, '', '', '', '', '', '', null),
  ('T29-S09', 29, 9, false, '', '', '', '', '', '', null),
  ('T29-S10', 29, 10, false, '', '', '', '', '', '', null),
  ('T30-S01', 30, 1, false, '', '', '', '', '', '', null),
  ('T30-S02', 30, 2, false, '', '', '', '', '', '', null),
  ('T30-S03', 30, 3, false, '', '', '', '', '', '', null),
  ('T30-S04', 30, 4, false, '', '', '', '', '', '', null),
  ('T30-S05', 30, 5, false, '', '', '', '', '', '', null),
  ('T30-S06', 30, 6, false, '', '', '', '', '', '', null),
  ('T30-S07', 30, 7, false, '', '', '', '', '', '', null),
  ('T30-S08', 30, 8, false, '', '', '', '', '', '', null),
  ('T30-S09', 30, 9, false, '', '', '', '', '', '', null),
  ('T30-S10', 30, 10, false, '', '', '', '', '', '', null)
on conflict (id) do nothing;

-- 11. SEED DATA: 40 EXHIBITION STALLS (A01-A20 left, B01-B20 right, including 9 registered)
insert into public.event_stalls (
  id, code, side, position, registered, company, contact_name, website, description, registered_at
)
values
  ('A01', 'A01', 'left', 1, false, '', '', '', '', null),
  ('A02', 'A02', 'left', 2, false, '', '', '', '', null),
  ('A03', 'A03', 'left', 3, false, '', '', '', '', null),
  ('A04', 'A04', 'left', 4, false, '', '', '', '', null),
  ('A05', 'A05', 'left', 5, true, 'Spa 1a đang Thái Mai p cầu kiệu  tphcm', 'Lê Đặng Minh Hiếu', '', '', now()),
  ('A06', 'A06', 'left', 6, true, 'CÔNG TY TNHH TRUNG TÂM MAMALIHO', 'VƯƠNG THỊ THANH THẢO', 'https://mamaliho.com/', E'1. GIẢI MẢ CĂN TÍNH\n\ta. Nhận diện căn tính lõi và khám phá tư chất \n\tb. Hỗ trợ hướng nghiệp và định hướng nghề nghiệp dựa trên căn tính lõi\n 2. TƯ VẤN DOANH NGHIỆP\n\ta. Xác định điểm nghẽn trong vận hành\n \tb. Tư vấn giải pháp tháo gỡ\n\tc. tư vấn tuyển dụng\n3. THƯƠNG HIỆU VÀ SỰ KIỆN, TRUYỀN THÔNG\t\n\ta. Tư vấn thương hiệu \n\tb. Thiết kế bộ nhận diện thương hiệu \n\tc. tư vấn và triển khai sự kiện\n\td. Truyền thông \n4. ĐÀO TẠO, TƯ VẤN ESG\n\ta. Đào tạo các khoá học bồi dưỡng năng lực, hoặc đào tạo nội bộ ch', now()),
  ('A07', 'A07', 'left', 7, true, 'Bình An Global', 'Diêu Bảo Phát', '', '', now()),
  ('A08', 'A08', 'left', 8, false, '', '', '', '', null),
  ('A09', 'A09', 'left', 9, true, 'Công Ty cổ phần năng lượng sinh học Mặt Trời Việt', 'Đỗ Thị Thùy Dương', 'https://mockimlong.com/', 'Sảm phẩm Mộc Kim Long Thảo Mộc, Mộc Kim Long Thảo Mộc Ngải Cứu và bộ công cụ máy massage cầm tay Kica', now()),
  ('A10', 'A10', 'left', 10, true, 'HKD Bảo Anh', 'Nguyễn Thị Phương', '', 'Trầm Hương, Sâm Ngọc Linh, Quế Trà My', now()),
  ('A11', 'A11', 'left', 11, false, '', '', '', '', null),
  ('A12', 'A12', 'left', 12, true, 'Cty viet my', 'Le long ho', 'https://vietmyhcmruop.com/', 'Tinh dầu  +  Nuóc nha đam mật ong', now()),
  ('A13', 'A13', 'left', 13, false, '', '', '', '', null),
  ('A14', 'A14', 'left', 14, false, '', '', '', '', null),
  ('A15', 'A15', 'left', 15, true, 'DN xoài sấy, muối cỏ', 'Trần Vũ Uyên Chi', '', '', now()),
  ('A16', 'A16', 'left', 16, false, '', '', '', '', null),
  ('A17', 'A17', 'left', 17, false, '', '', '', '', null),
  ('A18', 'A18', 'left', 18, false, '', '', '', '', null),
  ('A19', 'A19', 'left', 19, false, '', '', '', '', null),
  ('A20', 'A20', 'left', 20, true, 'ATQV GROUP', 'Nguyễn Thị Bích Thủy', '', '', now()),
  ('B01', 'B01', 'right', 1, false, '', '', '', '', null),
  ('B02', 'B02', 'right', 2, false, '', '', '', '', null),
  ('B03', 'B03', 'right', 3, false, '', '', '', '', null),
  ('B04', 'B04', 'right', 4, false, '', '', '', '', null),
  ('B05', 'B05', 'right', 5, false, '', '', '', '', null),
  ('B06', 'B06', 'right', 6, false, '', '', '', '', null),
  ('B07', 'B07', 'right', 7, false, '', '', '', '', null),
  ('B08', 'B08', 'right', 8, false, '', '', '', '', null),
  ('B09', 'B09', 'right', 9, false, '', '', '', '', null),
  ('B10', 'B10', 'right', 10, false, '', '', '', '', null),
  ('B11', 'B11', 'right', 11, false, '', '', '', '', null),
  ('B12', 'B12', 'right', 12, false, '', '', '', '', null),
  ('B13', 'B13', 'right', 13, false, '', '', '', '', null),
  ('B14', 'B14', 'right', 14, false, '', '', '', '', null),
  ('B15', 'B15', 'right', 15, false, '', '', '', '', null),
  ('B16', 'B16', 'right', 16, false, '', '', '', '', null),
  ('B17', 'B17', 'right', 17, false, '', '', '', '', null),
  ('B18', 'B18', 'right', 18, false, '', '', '', '', null),
  ('B19', 'B19', 'right', 19, false, '', '', '', '', null),
  ('B20', 'B20', 'right', 20, true, 'DN ÚT THANH CHÀ BÔNG', 'Nguyễn Thị Bích Thủy', '', '', now())
on conflict (id) do nothing;

-- 12. SEED DATA: STALL PRODUCT IMAGES (11 images)
insert into public.event_stall_images (id, stall_id, key, sort_order)
values
  ('d28286f5-5c19-4e2b-b2ae-558dea0da12e', 'A05', 'photos/e57a97be-34cc-4b1f-951d-3485e895f178.jpg', 0),
  ('3f7cbf88-b5c7-4cf3-999f-aba9661a01b5', 'A06', 'photos/87672bc7-7fdf-4825-8f25-bbf4fb24cc8e.jpg', 0),
  ('0f3ee0a9-6ef6-4069-99cf-4ffbfe7cb049', 'A06', 'photos/8d94fbd8-ba2d-440a-8934-35b8cb664600.jpg', 1),
  ('f5f72657-6fdc-4839-ae1c-bcea0dbb5bc9', 'A07', 'photos/305876f9-8615-4d93-b9e8-3e73ae95d815.jpg', 0),
  ('2fe23e9c-eb0c-484b-b8de-a968bc5c4b1a', 'A09', 'photos/442cf058-5248-41b5-afa7-35a980fc2e83.jpg', 0),
  ('3a6e29ed-5d53-47ae-acc6-d18074361a20', 'A10', 'photos/9347e0a1-2067-4fb5-8656-b1a00180c99d.jpg', 0),
  ('a71989ca-99c8-4ae6-a64c-76f13be60766', 'A12', 'photos/7e00e5f3-b963-459b-be60-ef703ca6f5c1.jpg', 0),
  ('e8a954ed-bccd-4ff1-8b5a-40005731d05b', 'A12', 'photos/087f887e-bdfb-4ad4-b80e-e4d65c3c60d7.jpg', 1),
  ('79b2c1a9-afbd-4fab-99bb-bfe934bed486', 'A15', 'photos/544ac213-83b6-4bf9-aa3e-45043ad60611.jpg', 0),
  ('a3fd7fe0-6147-478a-90de-fe10e101f70a', 'A20', 'photos/c270430d-56fe-41a4-889d-fb62dd284c91.jpg', 0),
  ('b25d8c87-def7-4836-9405-f08a770aaf86', 'B20', 'photos/3708de12-8d0f-4289-8a30-fd42fe77237a.jpg', 0)
on conflict (id) do nothing;
