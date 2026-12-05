create table if not exists public.department_admin_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.department_profiles(id) on delete set null,
  target_profile_id uuid references public.department_profiles(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.department_admin_audit enable row level security;
drop policy if exists department_admin_audit_read_managers on public.department_admin_audit;
create policy department_admin_audit_read_managers on public.department_admin_audit
for select to authenticated using (private.is_admin_or_owner());

create or replace function private.write_department_admin_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_id uuid;
  event_name text;
  payload jsonb;
begin
  if tg_table_name = 'department_profiles' then
    target_id := coalesce(new.id,old.id);
    event_name := 'profile.updated';
    payload := jsonb_build_object(
      'old_name',old.full_name,'new_name',new.full_name,
      'old_role',old.role,'new_role',new.role,
      'old_status',old.account_status,'new_status',new.account_status
    );
  elsif tg_table_name = 'course_enrollments' then
    target_id := coalesce(new.student_id,old.student_id);
    event_name := case when tg_op='INSERT' then 'course.enrolled' else 'course.unenrolled' end;
    payload := jsonb_build_object('course_offering_id',coalesce(new.course_offering_id,old.course_offering_id));
  else
    target_id := coalesce(new.student_id,old.student_id);
    event_name := case when tg_op='INSERT' then 'attendance.created' when tg_op='UPDATE' then 'attendance.changed' else 'attendance.removed' end;
    payload := jsonb_build_object(
      'session_id',coalesce(new.session_id,old.session_id),
      'old_status',case when tg_op='INSERT' then null else old.status end,
      'new_status',case when tg_op='DELETE' then null else new.status end
    );
  end if;
  insert into public.department_admin_audit(actor_id,target_profile_id,action,details)
  values (auth.uid(),target_id,event_name,payload);
  return coalesce(new,old);
end
$$;

drop trigger if exists department_profile_admin_audit on public.department_profiles;
create trigger department_profile_admin_audit after update on public.department_profiles
for each row when (
  old.full_name is distinct from new.full_name
  or old.role is distinct from new.role
  or old.account_status is distinct from new.account_status
) execute function private.write_department_admin_audit();

drop trigger if exists course_enrollment_admin_audit on public.course_enrollments;
create trigger course_enrollment_admin_audit after insert or delete on public.course_enrollments
for each row execute function private.write_department_admin_audit();

drop trigger if exists class_attendance_admin_audit on public.class_attendance;
create trigger class_attendance_admin_audit after insert or update or delete on public.class_attendance
for each row execute function private.write_department_admin_audit();