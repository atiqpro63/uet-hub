-- Historical attendance imported from the four DS-26 Fall class registers.
-- Records are keyed to the approved registration number rather than an Auth
-- user id so students can register later and see only their own history.
CREATE TABLE public.imported_class_attendance (
  course_offering_id uuid NOT NULL
    REFERENCES public.course_offerings (id) ON DELETE CASCADE,
  registration_no text NOT NULL
    REFERENCES public.department_roster (registration_no) ON UPDATE CASCADE ON DELETE RESTRICT,
  session_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('present', 'absent', 'excused')),
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (course_offering_id, registration_no, session_date)
);

CREATE INDEX imported_class_attendance_student_date_idx
  ON public.imported_class_attendance (registration_no, session_date DESC);
CREATE INDEX imported_class_attendance_offering_date_idx
  ON public.imported_class_attendance (course_offering_id, session_date DESC);

ALTER TABLE public.imported_class_attendance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.imported_class_attendance FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.imported_class_attendance TO authenticated;

CREATE POLICY imported_attendance_read_own
  ON public.imported_class_attendance
  FOR SELECT TO authenticated
  USING (
    private.is_active_member()
    AND private.current_role() IN ('student', 'cr', 'gr')
    AND EXISTS (
      SELECT 1
      FROM public.department_profiles AS p
      WHERE p.id = (SELECT auth.uid())
        AND p.account_status = 'active'
        AND p.registration_no = imported_class_attendance.registration_no
    )
  );

-- Only the CR/GR assigned to the DS offering can see class-wide historical
-- student records. Owner/admin receives the aggregate function below instead.
CREATE POLICY imported_attendance_read_assigned_cr_gr
  ON public.imported_class_attendance
  FOR SELECT TO authenticated
  USING (
    private.current_role() IN ('cr', 'gr')
    AND private.can_manage_offering(course_offering_id)
  );

-- Let an active student read the subject labels for offerings represented in
-- their own imported attendance, without granting access to other students.
CREATE POLICY offerings_read_personal_imported_attendance
  ON public.course_offerings
  FOR SELECT TO authenticated
  USING (
    private.is_active_member()
    AND EXISTS (
      SELECT 1
      FROM public.imported_class_attendance AS a
      JOIN public.department_profiles AS p
        ON p.id = (SELECT auth.uid())
       AND p.account_status = 'active'
       AND p.registration_no = a.registration_no
      WHERE a.course_offering_id = course_offerings.id
    )
  );

-- The portal's owner/admin view intentionally returns course/month totals only.
-- It contains no student names, registration numbers, or per-student rows.
CREATE FUNCTION public.get_owner_attendance_summary()
RETURNS TABLE (
  course_offering_id uuid,
  course_code text,
  course_title text,
  month_start date,
  present_count bigint,
  absent_count bigint,
  leave_count bigint,
  attendance_rate numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_active_member()
     OR private.current_role() NOT IN ('admin', 'owner') THEN
    RAISE EXCEPTION 'Not authorized to view class attendance totals'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    o.id,
    c.course_code,
    c.title,
    pg_catalog.date_trunc('month', a.session_date)::date,
    count(*) FILTER (WHERE a.status = 'present'),
    count(*) FILTER (WHERE a.status = 'absent'),
    count(*) FILTER (WHERE a.status = 'excused'),
    pg_catalog.round(
      count(*) FILTER (WHERE a.status = 'present')::numeric
      / NULLIF(count(*) FILTER (WHERE a.status IN ('present', 'absent')), 0),
      4
    )
  FROM public.imported_class_attendance AS a
  JOIN public.course_offerings AS o ON o.id = a.course_offering_id
  JOIN public.department_courses AS c ON c.id = o.course_id
  GROUP BY o.id, c.course_code, c.title,
    pg_catalog.date_trunc('month', a.session_date)::date
  ORDER BY c.course_code, month_start;
END;
$$;

REVOKE ALL ON FUNCTION public.get_owner_attendance_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_owner_attendance_summary() TO authenticated;
