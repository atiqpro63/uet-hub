alter table public.department_profiles drop constraint if exists department_profiles_role_check;
alter table public.department_profiles add constraint department_profiles_role_check
check (role = any (array['student','cr','gr','faculty','admin','owner']::text[]));