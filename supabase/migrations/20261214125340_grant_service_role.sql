-- 5 Give the server's secret key (service_role) access to the app tables.
--
-- This project does not grant table privileges to service_role automatically on new
-- tables, so the first 4 migrations left the server unable to read or write anything
-- ("permission denied for table people" in npm run roster). The public roles (anon,
-- authenticated) stay without any privileges.

grant select, insert, update, delete on
  public.people, public.visits, public.club_members, public.admin_log,
  public.shift_schedule, public.shift_checkins, public.shift_photos, public.loans
  to service_role;

-- Identity columns (bigint ids) need their sequences for inserts.
grant usage, select on all sequences in schema public to service_role;
