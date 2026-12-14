-- 2/4 Club members (Aksara Garuda), sign-in link, and the admin change log.

create table public.club_members (
  id          uuid primary key default gen_random_uuid(),
  person_id   uuid not null unique references public.people (id) on delete restrict,
  role        text not null default 'anggota' check (role in ('anggota', 'pengurus')),
  -- The member's sign-in account (Supabase Auth). How a sign-in gets linked to a
  -- member (invite link or pre-entered email) is not decided yet; that will be a
  -- separate, small migration.
  user_id     uuid unique references auth.users (id) on delete set null,
  joined_on   date not null default ((now() at time zone 'Asia/Jakarta')::date),
  -- Null = current member. Members are never deleted; ending a membership keeps history.
  ended_on    date check (ended_on is null or ended_on >= joined_on),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.club_members is 'Aksara Garuda club members (anggota) and officers (pengurus). Current = ended_on is null.';

create trigger club_members_set_updated_at
  before update on public.club_members
  for each row execute function public.set_updated_at();

-- Club members (current and former) keep library access after moving out.
create function public.club_members_grant_access() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.people set keeps_access = true where id = new.person_id and not keeps_access;
  return new;
end;
$$;

revoke execute on function public.club_members_grant_access() from public, anon, authenticated;

create trigger club_members_grant_access
  after insert on public.club_members
  for each row execute function public.club_members_grant_access();

-- Who changed what in /admin. Written by server code, read by pengurus.
create table public.admin_log (
  id            bigint generated always as identity primary key,
  at            timestamptz not null default now(),
  -- Null when the change came from a script (e.g. npm run roster).
  actor_id      uuid references public.club_members (id) on delete set null,
  action        text not null check (length(action) between 1 and 60),
  target_table  text,
  target_id     text,
  details       jsonb not null default '{}'::jsonb
);

create index admin_log_at_idx on public.admin_log (at desc);

alter table public.club_members enable row level security;
alter table public.admin_log enable row level security;
revoke all on public.club_members from anon, authenticated;
revoke all on public.admin_log from anon, authenticated;
