alter table public.course_offerings
  add column if not exists instructor_name text;

drop policy if exists offerings_read_active_class_members
  on public.course_offerings;

create policy offerings_read_active_class_members
  on public.course_offerings
  for select
  to authenticated
  using (private.is_active_member());

comment on column public.course_offerings.instructor_name is
  'Instructor display name for class sections where the teacher does not yet have a portal account.';

