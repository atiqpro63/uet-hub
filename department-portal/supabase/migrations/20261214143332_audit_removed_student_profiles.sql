CREATE OR REPLACE FUNCTION private.write_department_admin_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  target_id uuid;
  event_name text;
  payload jsonb;
BEGIN
  IF TG_TABLE_NAME = 'department_profiles' THEN
    target_id := COALESCE(NEW.id, OLD.id);
    event_name := CASE WHEN TG_OP = 'DELETE' THEN 'profile.deleted' ELSE 'profile.updated' END;
    payload := jsonb_build_object(
      'old_name', OLD.full_name,
      'new_name', NEW.full_name,
      'old_role', OLD.role,
      'new_role', NEW.role,
      'old_status', OLD.account_status,
      'new_status', NEW.account_status
    );
  ELSIF TG_TABLE_NAME = 'course_enrollments' THEN
    target_id := COALESCE(NEW.student_id, OLD.student_id);
    event_name := CASE WHEN TG_OP = 'INSERT' THEN 'course.enrolled' ELSE 'course.unenrolled' END;
    payload := jsonb_build_object('course_offering_id', COALESCE(NEW.course_offering_id, OLD.course_offering_id));
  ELSE
    target_id := COALESCE(NEW.student_id, OLD.student_id);
    event_name := CASE
      WHEN TG_OP = 'INSERT' THEN 'attendance.created'
      WHEN TG_OP = 'UPDATE' THEN 'attendance.changed'
      ELSE 'attendance.removed'
    END;
    payload := jsonb_build_object(
      'session_id', COALESCE(NEW.session_id, OLD.session_id),
      'old_status', CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.status END,
      'new_status', CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.status END
    );
  END IF;

  -- A cascading profile deletion removes the referenced row before child-row
  -- audit events run. Keep the audit event, but do not retain a dangling FK.
  IF target_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.department_profiles AS p WHERE p.id = target_id
  ) THEN
    target_id := NULL;
  END IF;

  INSERT INTO public.department_admin_audit (actor_id, target_profile_id, action, details)
  VALUES ((SELECT auth.uid()), target_id, event_name, payload);

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

