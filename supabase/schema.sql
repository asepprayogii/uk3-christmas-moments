-- Jalankan sekali di Supabase: SQL Editor > New query > Run
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  free_location boolean not null default false,
  radius_m int not null default 200,
  lat double precision not null default -7.1257237,
  lng double precision not null default 112.7247696,
  uploads_open boolean not null default true,
  booth_open boolean not null default true,
  gallery_open boolean not null default true,
  take_limit int not null default 15,
  report_threshold int not null default 3,
  max_storage_mb int not null default 900
);
-- Buka serentak (aman dijalankan pada database yang sudah ada)
alter table settings add column if not exists sealed boolean not null default false;
alter table settings add column if not exists reveal_at timestamptz;
insert into settings (id) values (1) on conflict do nothing;

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  used int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists takes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  claimed boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists photos (
  id uuid primary key default gen_random_uuid(),
  take_id uuid not null unique references takes(id),
  path text not null,
  thumb_path text not null,
  bytes int not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists reports (
  photo_id uuid not null references photos(id) on delete cascade,
  session_id uuid not null references sessions(id) on delete cascade,
  primary key (photo_id, session_id)
);
create table if not exists frames (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  path text not null unique,
  slots jsonb not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists login_fails (ip text not null, at timestamptz not null default now());

-- Pakai 1 jatah untuk satu jepretan. Diulang dengan id yang sama tidak memotong jatah lagi.
create or replace function take_shot_id(p_session uuid, p_id uuid) returns boolean language plpgsql as $$
begin
  perform 1 from sessions where id = p_session for update; -- antre per browser
  if exists (select 1 from takes where id = p_id) then
    return exists (select 1 from takes where id = p_id and session_id = p_session);
  end if;
  update sessions s set used = s.used + 1 from settings st
   where s.id = p_session and st.id = 1 and st.uploads_open and s.used < st.take_limit;
  if not found then return false; end if;
  insert into takes (id, session_id) values (p_id, p_session);
  return true;
end $$;

create or replace function report_photo(p_photo uuid, p_session uuid) returns void language plpgsql as $$
begin
  perform 1 from photos where id = p_photo for update;
  insert into reports values (p_photo, p_session) on conflict do nothing;
  if found then
    update photos set hidden = true where id = p_photo
      and (select count(*) from reports where photo_id = p_photo) >= (select report_threshold from settings where id = 1);
  end if;
end $$;

create or replace function storage_bytes() returns bigint language sql as
$$ select coalesce(sum(bytes), 0)::bigint from photos $$;

-- Semua akses lewat server. Browser tidak boleh membaca atau menulis tabel langsung.
alter table settings enable row level security;
alter table sessions enable row level security;
alter table takes enable row level security;
alter table photos enable row level security;
alter table reports enable row level security;
alter table frames enable row level security;
alter table login_fails enable row level security;
-- Izin untuk server (sebagian project Supabase tidak memberikannya otomatis)
grant usage on schema public to service_role;
grant select, insert, update, delete on table settings, sessions, takes, photos, reports, frames, login_fails to service_role;
revoke execute on function take_shot_id(uuid, uuid), report_photo(uuid, uuid), storage_bytes() from public, anon, authenticated;
grant execute on function take_shot_id(uuid, uuid), report_photo(uuid, uuid), storage_bytes() to service_role;

-- STORAGE
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('photos', 'photos', true, 2097152, array['image/jpeg']),
  ('frames', 'frames', true, 8388608, array['image/png'])
on conflict (id) do nothing;
