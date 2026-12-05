drop policy if exists terms_admin_manage on public.academic_terms;
create policy terms_admin_manage on public.academic_terms for all to authenticated
using (private.is_admin_or_owner()) with check (private.is_admin_or_owner());

drop policy if exists class_timetable_admin_manage on public.class_timetable_slots;
create policy class_timetable_admin_manage on public.class_timetable_slots for all to authenticated
using (private.is_admin_or_owner()) with check (private.is_admin_or_owner());

drop policy if exists courses_admin_manage on public.department_courses;
create policy courses_admin_manage on public.department_courses for all to authenticated
using (private.is_admin_or_owner()) with check (private.is_admin_or_owner());

drop policy if exists assignment_grades_staff_manage on public.course_assignment_grades;
create policy assignment_grades_staff_manage on public.course_assignment_grades for all to authenticated
using (
 exists (
  select 1 from public.course_assignment_submissions submission
  join public.course_assignments assignment on assignment.id=submission.assignment_id
  where submission.id=course_assignment_grades.submission_id
   and private.can_manage_offering(assignment.course_offering_id)
   and private.current_role() = any(array['faculty','admin','owner']::text[])
 )
)
with check (
 exists (
  select 1 from public.course_assignment_submissions submission
  join public.course_assignments assignment on assignment.id=submission.assignment_id
  where submission.id=course_assignment_grades.submission_id
   and private.can_manage_offering(assignment.course_offering_id)
   and private.current_role() = any(array['faculty','admin','owner']::text[])
 )
);

drop policy if exists announcements_read_active_members on public.department_announcements;
create policy announcements_read_active_members on public.department_announcements for select to authenticated
using (
 private.is_active_member()
 and (expires_at is null or expires_at > now())
 and (
  course_offering_id is null
  or private.is_enrolled(course_offering_id,(select auth.uid()))
  or private.can_manage_offering(course_offering_id)
  or private.is_admin_or_owner()
 )
);

drop policy if exists announcements_staff_manage on public.department_announcements;
create policy announcements_staff_manage on public.department_announcements for all to authenticated
using (
 private.is_admin_or_owner()
 or (
  private.current_role() = any(array['faculty','cr','gr']::text[])
  and course_offering_id is not null
  and private.can_manage_offering(course_offering_id)
 )
)
with check (
 posted_by=(select auth.uid())
 and (
  private.is_admin_or_owner()
  or (
   private.current_role() = any(array['faculty','cr','gr']::text[])
   and course_offering_id is not null
   and private.can_manage_offering(course_offering_id)
  )
 )
);

drop policy if exists resources_read_active_members on public.department_resources;
create policy resources_read_active_members on public.department_resources for select to authenticated
using (
 private.is_active_member()
 and (
  course_offering_id is null
  or private.is_enrolled(course_offering_id,(select auth.uid()))
  or private.can_manage_offering(course_offering_id)
  or private.is_admin_or_owner()
 )
);

drop policy if exists resources_staff_manage on public.department_resources;
create policy resources_staff_manage on public.department_resources for all to authenticated
using (
 private.is_admin_or_owner()
 or (
  private.current_role() = any(array['faculty','cr','gr']::text[])
  and course_offering_id is not null
  and private.can_manage_offering(course_offering_id)
 )
)
with check (
 uploaded_by=(select auth.uid())
 and (
  private.is_admin_or_owner()
  or (
   private.current_role() = any(array['faculty','cr','gr']::text[])
   and course_offering_id is not null
   and private.can_manage_offering(course_offering_id)
  )
 )
);

drop policy if exists timetable_course_staff_manage on public.timetable_slots;
create policy timetable_course_staff_manage on public.timetable_slots for all to authenticated
using (private.can_manage_offering(course_offering_id) or private.is_admin_or_owner())
with check (private.can_manage_offering(course_offering_id) or private.is_admin_or_owner());

drop policy if exists timetable_read_assigned_members on public.timetable_slots;
create policy timetable_read_assigned_members on public.timetable_slots for select to authenticated
using (
 private.is_active_member()
 and (
  private.can_manage_offering(course_offering_id)
  or private.is_enrolled(course_offering_id,(select auth.uid()))
  or private.is_admin_or_owner()
 )
);

drop policy if exists department_roster_admin_manage on public.department_roster;
drop policy if exists department_roster_admin_read on public.department_roster;