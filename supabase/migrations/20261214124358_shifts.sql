-- 3/4 Shift schedule, shift attendance (absen jaga) and proof photos.
-- Shifts (WIB): 1 = 09.00-13.00, 2 = 13.00-17.00, 3 = 17.00-21.00.

-- The planned schedule. Rows have validity dates so editing the schedule for a new
-- semester does not rewrite who was scheduled in past months.
create table public.shift_schedule (
  id          bigint generated always as identity primary key,
  member_id   uuid not null references public.club_members (id) on delete restrict,
  weekday     smallint not null check (weekday between 1 and 7), -- ISO: 1 = Senin ... 7 = Minggu
  shift       smallint not null check (shift between 1 and 3),
  valid_from  date not null,
  valid_to    date check (valid_to is null or valid_to >= valid_from), -- null = still valid
  created_at  timestamptz not null default now()
);

create index shift_schedule_slot_idx on public.shift_schedule (weekday, shift);
create index shift_schedule_member_idx on public.shift_schedule (member_id);

-- What actually happened. Any current member may check in for any shift.
create table public.shift_checkins (
  id            bigint generated always as identity primary key,
  member_id     uuid not null references public.club_members (id) on delete restrict,
  -- The day the shift belongs to (WIB). A Shift 3 check-in sent after midnight
  -- belongs to the previous day; the server decides this, not the database.
  shift_date    date not null,
  shift         smallint not null check (shift between 1 and 3),
  -- "Late" in recaps = submitted long after the shift ended; computed, not stored.
  submitted_at  timestamptz not null default now(),
  constraint shift_checkins_once unique (member_id, shift_date, shift)
);

create index shift_checkins_date_idx on public.shift_checkins (shift_date desc, shift);

-- Proof photos. The app requires at least one of each kind per check-in.
-- Files live in the private Storage bucket "shift-photos"; uploaded from the phone
-- with one-time signed upload URLs issued by the server.
create table public.shift_photos (
  id            bigint generated always as identity primary key,
  checkin_id    bigint not null references public.shift_checkins (id) on delete cascade,
  -- kondisi = state of the library at the end of the shift; audit = book audit proof
  kind          text not null check (kind in ('kondisi', 'audit')),
  storage_path  text not null unique,
  created_at    timestamptz not null default now(),
  -- Set when the retention cleanup removes the file. The row stays as a record
  -- that proof was submitted.
  deleted_at    timestamptz
);

create index shift_photos_checkin_idx on public.shift_photos (checkin_id);

alter table public.shift_schedule enable row level security;
alter table public.shift_checkins enable row level security;
alter table public.shift_photos enable row level security;
revoke all on public.shift_schedule from anon, authenticated;
revoke all on public.shift_checkins from anon, authenticated;
revoke all on public.shift_photos from anon, authenticated;

-- Private bucket: no public URLs, no storage policies. Phones upload through signed
-- upload URLs; pengurus view photos through short-lived signed URLs from the server.
-- 5 MB per file (photos are compressed to ~300 KB on the phone before upload).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shift-photos', 'shift-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);
