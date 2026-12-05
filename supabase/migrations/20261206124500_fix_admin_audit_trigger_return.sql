create or replace function private.write_department_admin_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare target_id uuid; event_name text; payload jsonb;
begin
 if tg_table_name='department_profiles' then
  target_id:=coalesce(new.id,old.id); event_name:='profile.updated';
  payload:=jsonb_build_object('old_name',old.full_name,'new_name',new.full_name,'old_role',old.role,'new_role',new.role,'old_status',old.account_status,'new_status',new.account_status);
 elsif tg_table_name='course_enrollments' then
  target_id:=coalesce(new.student_id,old.student_id);
  event_name:=case when tg_op='INSERT' then 'course.enrolled' else 'course.unenrolled' end;
  payload:=jsonb_build_object('course_offering_id',coalesce(new.course_offering_id,old.course_offering_id));
 else
  target_id:=coalesce(new.student_id,old.student_id);
  event_name:=case when tg_op='INSERT' then 'attendance.created' when tg_op='UPDATE' then 'attendance.changed' else 'attendance.removed' end;
  payload:=jsonb_build_object('session_id',coalesce(new.session_id,old.session_id),'old_status',case when tg_op='INSERT' then null else old.status end,'new_status',case when tg_op='DELETE' then null else new.status end);
 end if;
 insert into public.department_admin_audit(actor_id,target_profile_id,action,details) values(auth.uid(),target_id,event_name,payload);
 if tg_op='DELETE' then return old; else return new; end if;
end $$;