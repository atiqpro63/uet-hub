-- Persist the single DS-26 (Fall) class selection made during registration.
ALTER TABLE public.department_profiles
  ADD COLUMN class_section text NOT NULL DEFAULT 'DS-26 (Fall)'
  CHECK (class_section = 'DS-26 (Fall)');

CREATE OR REPLACE FUNCTION private.bootstrap_department_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  matched_registration_no text;
  matched_full_name text;
  requested_class_section text;
BEGIN
  SELECT r.registration_no, r.full_name
  INTO matched_registration_no, matched_full_name
  FROM public.department_roster AS r
  WHERE r.registration_no = upper(trim(COALESCE(NEW.raw_user_meta_data ->> 'registration_no', '')))
    AND r.university_email = lower(COALESCE(NEW.email, ''));

  requested_class_section := trim(COALESCE(NEW.raw_user_meta_data ->> 'class_section', ''));
  IF requested_class_section <> 'DS-26 (Fall)' THEN
    requested_class_section := 'DS-26 (Fall)';
  END IF;

  INSERT INTO public.department_profiles
    (id, email, registration_no, full_name, class_section, role, account_status)
  VALUES (
    NEW.id,
    lower(NEW.email),
    matched_registration_no,
    COALESCE(matched_full_name, 'Pending account'),
    requested_class_section,
    'student',
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.bootstrap_department_profile() FROM PUBLIC, anon, authenticated;

