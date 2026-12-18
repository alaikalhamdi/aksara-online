-- 6 Add optional WhatsApp number to public.people for overdue book loan reminders.
--
-- Stored as digits-only international format without "+" (e.g. 6281234567890),
-- ready for https://wa.me/<whatsapp>. Never selected or returned on public /absen.
-- Table-level RLS (enabled, no public policies) and service_role grants on
-- public.people already cover this column.

alter table public.people
  add column if not exists whatsapp text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'people_whatsapp_digits'
      and conrelid = 'public.people'::regclass
  ) then
    alter table public.people
      add constraint people_whatsapp_digits
      check (whatsapp is null or whatsapp ~ '^[1-9][0-9]{7,14}$');
  end if;
end $$;

comment on column public.people.whatsapp is
  'Optional WhatsApp number in digits-only international format (e.g. 6281234567890) for overdue loan reminders. Never exposed on public /absen routes.';
