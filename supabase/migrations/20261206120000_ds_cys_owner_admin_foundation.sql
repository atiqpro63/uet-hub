-- Support the same course catalog in multiple programs within one term.
-- Existing DS offerings and enrollments remain intact.
alter table public.course_offerings
  drop constraint if exists course_offerings_course_id_term_id_section_name_key;

alter table public.course_offerings
  add constraint course_offerings_program_course_section_key
  unique (course_id, term_id, section_name, program_code, cohort_year);

-- Admin and owner share department-management capabilities; owner-only actions
-- are enforced separately by the role guard below.
create or replace function private.is_admin_or_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.current_role() in ('admin', 'owner')
$function$;

create or replace function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.current_role() = 'owner'
$function$;

create or replace function private.guard_department_profile_role_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  -- Database migrations and trusted SQL maintenance run without an authenticated JWT.
  if (select auth.uid()) is null then return new; end if;

  if new.role is distinct from old.role and not private.is_owner() then
    raise exception 'Only the owner can change account roles';
  end if;

  if old.role in ('admin', 'owner')
     and new.account_status is distinct from old.account_status
     and not private.is_owner() then
    raise exception 'Only the owner can change administrator access';
  end if;

  if old.role = 'owner' and new.role is distinct from 'owner' then
    raise exception 'The owner account cannot be demoted through this operation';
  end if;

  return new;
end
$function$;

drop trigger if exists department_profile_role_guard on public.department_profiles;
create trigger department_profile_role_guard
before update on public.department_profiles
for each row execute function private.guard_department_profile_role_changes();

-- Expand existing management policies to the owner role.
drop policy if exists offerings_admin_manage on public.course_offerings;
create policy offerings_admin_manage on public.course_offerings
for all to authenticated
using (private.is_admin_or_owner())
with check (private.is_admin_or_owner());

drop policy if exists enrollments_admin_manage on public.course_enrollments;
create policy enrollments_admin_manage on public.course_enrollments
for all to authenticated
using (private.is_admin_or_owner())
with check (private.is_admin_or_owner());

drop policy if exists profile_update_admin_only on public.department_profiles;
create policy profile_update_admin_only on public.department_profiles
for update to authenticated
using (private.is_admin_or_owner())
with check (private.is_admin_or_owner());

drop policy if exists attendance_course_staff_manage on public.class_attendance;
create policy attendance_course_staff_manage on public.class_attendance
for all to authenticated
using (
  exists (
    select 1 from public.class_sessions s
    where s.id = class_attendance.session_id
      and private.can_manage_offering(s.course_offering_id)
  )
  or private.is_admin_or_owner()
)
with check (
  marked_by = (select auth.uid())
  and (
    private.is_admin_or_owner()
    or exists (
      select 1 from public.class_sessions s
      where s.id = class_attendance.session_id
        and private.can_manage_offering(s.course_offering_id)
    )
  )
  and private.is_enrolled(
    (select s.course_offering_id from public.class_sessions s where s.id = class_attendance.session_id),
    student_id
  )
);

drop policy if exists sessions_course_staff_manage on public.class_sessions;
create policy sessions_course_staff_manage on public.class_sessions
for all to authenticated
using (private.can_manage_offering(course_offering_id) or private.is_admin_or_owner())
with check (
  (private.can_manage_offering(course_offering_id) or private.is_admin_or_owner())
  and created_by = (select auth.uid())
);

-- An admin may manage department courses but only the owner may promote or
-- demote roles. The trigger above protects direct API updates as well.

-- Copy the eight verified DS Fall 26 offerings to CYS Fall 26.
insert into public.course_offerings
  (course_id, term_id, section_name, instructor_name, program_code, cohort_year)
select course_id, term_id, section_name, instructor_name, 'CYS', 2026
from public.course_offerings
where program_code = 'DS'
  and cohort_year = 2026
  and term_id = (select id from public.academic_terms where name = 'Fall 26' and is_current = true)
on conflict (course_id, term_id, section_name, program_code, cohort_year) do nothing;

-- Pak Studies code and credit hours are provisional because the official code
-- and credit-hour allocation have not yet been supplied by the department.
insert into public.department_courses (course_code, title, credit_hours, is_active)
values ('PAK-STD-TBD', 'Pakistan Studies', 3.0, true)
on conflict (course_code) do update
set title = excluded.title, is_active = true;

insert into public.course_offerings
  (course_id, term_id, section_name, instructor_name, program_code, cohort_year)
select dc.id, at.id, 'A', 'Sheroz Ali', 'CYS', 2026
from public.department_courses dc
cross join public.academic_terms at
where dc.course_code = 'PAK-STD-TBD'
  and at.name = 'Fall 26'
  and at.is_current = true
on conflict (course_id, term_id, section_name, program_code, cohort_year) do nothing;


create or replace function private.can_manage_offering(target_offering uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.is_active_member()
    and (select auth.uid()) is not null
    and exists (
      select 1 from public.course_offerings o
      where o.id = target_offering
        and (
          o.faculty_id = (select auth.uid())
          or o.cr_id = (select auth.uid())
          or o.gr_id = (select auth.uid())
          or private.is_admin_or_owner()
        )
    )
$function$;

create or replace function private.can_view_profile(target_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select target_profile = (select auth.uid())
    or private.is_admin_or_owner()
    or exists (
      select 1 from public.course_enrollments e
      where e.student_id = target_profile
        and private.can_manage_offering(e.course_offering_id)
    )
$function$;

drop policy if exists attendance_read_self_or_course_staff on public.class_attendance;
create policy attendance_read_self_or_course_staff on public.class_attendance
for select to authenticated
using (
  private.is_active_member()
  and (
    student_id = (select auth.uid())
    or exists (
      select 1 from public.class_sessions s
      where s.id = class_attendance.session_id
        and private.can_manage_offering(s.course_offering_id)
    )
    or private.is_admin_or_owner()
  )
);

drop policy if exists sessions_read_assigned_members on public.class_sessions;
create policy sessions_read_assigned_members on public.class_sessions
for select to authenticated
using (
  private.is_active_member()
  and (
    private.can_manage_offering(course_offering_id)
    or private.is_enrolled(course_offering_id, (select auth.uid()))
    or private.is_admin_or_owner()
  )
);

drop policy if exists enrollments_read_self_or_course_staff on public.course_enrollments;
create policy enrollments_read_self_or_course_staff on public.course_enrollments
for select to authenticated
using (
  private.is_active_member()
  and (
    student_id = (select auth.uid())
    or private.can_manage_offering(course_offering_id)
    or private.is_admin_or_owner()
  )
);

drop policy if exists offerings_read_assigned_members on public.course_offerings;
create policy offerings_read_assigned_members on public.course_offerings
for select to authenticated
using (
  private.is_active_member()
  and (
    private.can_manage_offering(id)
    or private.is_enrolled(id, (select auth.uid()))
    or private.is_admin_or_owner()
  )
);
