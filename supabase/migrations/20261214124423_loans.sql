-- 4/4 Book loans (logbook peminjaman). One row per borrowed book.
-- Status is computed, never stored:
--   returned_on is null and today <= due_on   -> SEDANG DIPINJAM
--   returned_on is null and today >  due_on   -> TERLAMBAT
--   returned_on <= due_on                     -> SELESAI
--   returned_on >  due_on                     -> DIKEMBALIKAN TELAT
-- Borrowing limits and late-return rules are not decided yet and are not encoded here.

create table public.loans (
  id           bigint generated always as identity primary key,
  person_id    uuid not null references public.people (id) on delete restrict,
  -- Dewey call number, e.g. 813/Abc/L-1. Must start with three digits.
  call_number  text not null check (call_number ~ '^[0-9]{3}' and length(call_number) <= 40),
  title        text not null check (length(btrim(title)) between 1 and 300),
  -- Dewey hundreds (0-9) from the call number; the app maps it to the category name.
  dewey_class  smallint generated always as (substr(call_number, 1, 1)::smallint) stored,
  borrowed_on  date not null,
  -- Set by the app: borrowed_on + 7 days; an extension adds 7 more.
  due_on       date not null,
  extended_at  timestamptz,
  returned_on  date,
  note         text check (note is null or length(note) <= 300),
  -- The signed-in petugas who recorded the loan / the return.
  lent_by      uuid not null references public.club_members (id) on delete restrict,
  received_by  uuid references public.club_members (id) on delete restrict,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint loans_dates check (
    due_on >= borrowed_on
    and (returned_on is null or returned_on >= borrowed_on)
  )
);

comment on table public.loans is 'Book loans recorded by the petugas on duty. Status is derived from due_on and returned_on.';

create index loans_open_idx on public.loans (due_on) where returned_on is null;
create index loans_person_idx on public.loans (person_id, borrowed_on desc);
create index loans_borrowed_on_idx on public.loans (borrowed_on desc);

create trigger loans_set_updated_at
  before update on public.loans
  for each row execute function public.set_updated_at();

alter table public.loans enable row level security;
revoke all on public.loans from anon, authenticated;
