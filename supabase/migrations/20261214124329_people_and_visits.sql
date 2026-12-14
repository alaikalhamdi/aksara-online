-- 1/4 People (residents + staff) and visitor attendance.
--
-- Access model for the whole schema: RLS is ON with NO policies on every table, and
-- the public roles have no privileges. The publishable (anon) key can read or write
-- nothing. All access goes through server code that checks who is asking, then uses
-- the secret key (src/lib/supabase/admin.ts).

-- Keeps updated_at current on every UPDATE. Shared by later migrations.
create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.set_updated_at() from public, anon, authenticated;

create table public.people (
  id            uuid primary key default gen_random_uuid(),
  -- penghuni = dorm resident (managed by the yearly roster sync)
  -- pegawai  = dorm staff / mentor (added by pengurus; never touched by the sync)
  kind          text not null check (kind in ('penghuni', 'pegawai')),
  full_name     text not null check (length(btrim(full_name)) between 1 and 120),
  -- Panggilan, shown in shift schedules and recaps.
  nickname      text check (nickname is null or length(btrim(nickname)) between 1 and 40),
  angkatan      smallint check (angkatan between 0 and 99),
  kampus        text check (kampus is null or length(btrim(kampus)) between 1 and 40),
  jabatan       text check (jabatan is null or length(btrim(jabatan)) between 1 and 60),
  -- Lowercase letters and digits only: used for search and for matching names.
  name_key      text generated always as (regexp_replace(lower(full_name), '[^a-z0-9]', '', 'g')) stored,
  -- Null while the person lives (penghuni) or works (pegawai) at the dorm.
  -- Rows are never deleted, so their history stays.
  moved_out_at  timestamptz,
  -- Keeps library access after moving out. Set automatically for club members.
  keeps_access  boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint people_kind_fields check (
    (kind = 'penghuni' and angkatan is not null and kampus is not null and jabatan is null)
    or (kind = 'pegawai' and angkatan is null and kampus is null)
  )
);

comment on table public.people is 'Everyone who may use the library: residents (penghuni) and staff/mentors (pegawai). Has access when moved_out_at is null or keeps_access is true.';

-- Same person = same name + angkatan + kampus (residents), or same name (staff).
create unique index people_penghuni_identity on public.people (name_key, angkatan, kampus) where kind = 'penghuni';
create unique index people_pegawai_identity on public.people (name_key) where kind = 'pegawai';

create trigger people_set_updated_at
  before update on public.people
  for each row execute function public.set_updated_at();

create table public.visits (
  id             bigint generated always as identity primary key,
  person_id      uuid not null references public.people (id) on delete restrict,
  arrived_at     timestamptz not null default now(),
  purposes       text[] not null check (
    cardinality(purposes) > 0
    and purposes <@ array['membaca', 'belajar', 'pinjam_kembali', 'komputer', 'lainnya']
  ),
  purpose_other  text check (purpose_other is null or length(purpose_other) between 1 and 200),
  -- "Lainnya" text is present exactly when "lainnya" is ticked.
  constraint visits_other_matches check (('lainnya' = any (purposes)) = (purpose_other is not null))
);

comment on table public.visits is 'One row per library visit, recorded from the QR attendance form (/absen).';

create index visits_arrived_at_idx on public.visits (arrived_at desc);
create index visits_person_idx on public.visits (person_id, arrived_at desc);

alter table public.people enable row level security;
alter table public.visits enable row level security;
revoke all on public.people from anon, authenticated;
revoke all on public.visits from anon, authenticated;
