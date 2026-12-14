-- The current UET Hub rollout is a single-class pilot for Data Science (DS).
-- Keep other programs' existing records intact, but make them unavailable through
-- the authenticated Data API until the portal is deliberately expanded later.

CREATE OR REPLACE FUNCTION private.is_active_member()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.department_profiles AS p
    WHERE p.id = (SELECT auth.uid())
      AND p.account_status = 'active'
      AND (
        p.role IN ('admin', 'owner', 'faculty')
        OR (
          p.role IN ('student', 'cr', 'gr')
          AND p.registration_no ~ '^20[0-9]{2}-DS-[0-9]{3}$'
        )
      )
  )
$function$;

CREATE OR REPLACE FUNCTION private.can_manage_offering(target_offering uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_active_member()
    AND (SELECT auth.uid()) IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.course_offerings AS o
      WHERE o.id = target_offering
        AND o.program_code = 'DS'
        AND (
          o.faculty_id = (SELECT auth.uid())
          OR o.cr_id = (SELECT auth.uid())
          OR o.gr_id = (SELECT auth.uid())
          OR private.is_admin_or_owner()
        )
    )
$function$;

CREATE OR REPLACE FUNCTION private.is_enrolled(target_offering uuid, target_student uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT private.is_active_member()
    AND (SELECT auth.uid()) IS NOT NULL
    AND (
      target_student = (SELECT auth.uid())
      OR private.can_manage_offering(target_offering)
    )
    AND EXISTS (
      SELECT 1
      FROM public.course_enrollments AS e
      JOIN public.course_offerings AS o ON o.id = e.course_offering_id
      WHERE e.course_offering_id = target_offering
        AND e.student_id = target_student
        AND o.program_code = 'DS'
    )
$function$;

-- Course offerings are the scope root for attendance, coursework, and resources.
DROP POLICY IF EXISTS offerings_read_active_class_members ON public.course_offerings;
DROP POLICY IF EXISTS offerings_read_assigned_members ON public.course_offerings;
DROP POLICY IF EXISTS offerings_admin_manage ON public.course_offerings;

CREATE POLICY offerings_read_ds_class_members
ON public.course_offerings
FOR SELECT TO authenticated
USING (private.is_active_member() AND program_code = 'DS');

CREATE POLICY offerings_admin_manage_ds_only
ON public.course_offerings
FOR ALL TO authenticated
USING (private.is_active_member() AND private.is_admin_or_owner() AND program_code = 'DS')
WITH CHECK (private.is_active_member() AND private.is_admin_or_owner() AND program_code = 'DS');

-- Students may enroll only in the DS cohort matching their own roll number.
DROP POLICY IF EXISTS enrollments_admin_manage ON public.course_enrollments;
DROP POLICY IF EXISTS enrollments_read_self_or_course_staff ON public.course_enrollments;
DROP POLICY IF EXISTS enrollments_student_insert_matching_class ON public.course_enrollments;

CREATE POLICY enrollments_ds_admin_manage
ON public.course_enrollments
FOR ALL TO authenticated
USING (
  private.is_active_member()
  AND private.is_admin_or_owner()
  AND EXISTS (
    SELECT 1 FROM public.course_offerings o
    WHERE o.id = course_offering_id AND o.program_code = 'DS'
  )
)
WITH CHECK (
  private.is_active_member()
  AND private.is_admin_or_owner()
  AND EXISTS (
    SELECT 1 FROM public.course_offerings o
    WHERE o.id = course_offering_id AND o.program_code = 'DS'
  )
);

CREATE POLICY enrollments_read_ds_self_or_staff
ON public.course_enrollments
FOR SELECT TO authenticated
USING (
  private.is_active_member()
  AND EXISTS (
    SELECT 1 FROM public.course_offerings o
    WHERE o.id = course_offering_id AND o.program_code = 'DS'
  )
  AND (
    student_id = (SELECT auth.uid())
    OR private.can_manage_offering(course_offering_id)
    OR private.is_admin_or_owner()
  )
);

CREATE POLICY enrollments_student_insert_ds_only
ON public.course_enrollments
FOR INSERT TO authenticated
WITH CHECK (
  student_id = (SELECT auth.uid())
  AND private.is_active_member()
  AND EXISTS (
    SELECT 1
    FROM public.department_profiles p
    JOIN public.course_offerings o ON o.id = course_offering_id
    JOIN public.academic_terms t ON t.id = o.term_id
    WHERE p.id = (SELECT auth.uid())
      AND p.account_status = 'active'
      AND p.role IN ('student', 'cr', 'gr')
      AND p.registration_no ~ '^20[0-9]{2}-DS-[0-9]{3}$'
      AND split_part(p.registration_no, '-', 1)::smallint = o.cohort_year
      AND o.program_code = 'DS'
      AND t.is_current = true
  )
);

-- Sessions and their attendance marks must belong to a DS offering.
DROP POLICY IF EXISTS sessions_course_staff_manage ON public.class_sessions;
DROP POLICY IF EXISTS sessions_read_assigned_members ON public.class_sessions;

CREATE POLICY sessions_ds_staff_manage
ON public.class_sessions
FOR ALL TO authenticated
USING (
  private.is_active_member()
  AND EXISTS (
    SELECT 1 FROM public.course_offerings o
    WHERE o.id = course_offering_id AND o.program_code = 'DS'
  )
  AND (private.can_manage_offering(course_offering_id) OR private.is_admin_or_owner())
)
WITH CHECK (
  private.is_active_member()
  AND EXISTS (
    SELECT 1 FROM public.course_offerings o
    WHERE o.id = course_offering_id AND o.program_code = 'DS'
  )
  AND (private.can_manage_offering(course_offering_id) OR private.is_admin_or_owner())
  AND created_by = (SELECT auth.uid())
);

CREATE POLICY sessions_read_ds_members
ON public.class_sessions
FOR SELECT TO authenticated
USING (
  private.is_active_member()
  AND EXISTS (
    SELECT 1 FROM public.course_offerings o
    WHERE o.id = course_offering_id AND o.program_code = 'DS'
  )
  AND (
    private.can_manage_offering(course_offering_id)
    OR private.is_enrolled(course_offering_id, (SELECT auth.uid()))
    OR private.is_admin_or_owner()
  )
);

DROP POLICY IF EXISTS attendance_course_staff_manage ON public.class_attendance;
DROP POLICY IF EXISTS attendance_read_self_or_course_staff ON public.class_attendance;

CREATE POLICY attendance_ds_staff_manage
ON public.class_attendance
FOR ALL TO authenticated
USING (
  private.is_active_member()
  AND EXISTS (
    SELECT 1
    FROM public.class_sessions s
    JOIN public.course_offerings o ON o.id = s.course_offering_id
    WHERE s.id = session_id AND o.program_code = 'DS'
  )
  AND (
    EXISTS (
      SELECT 1 FROM public.class_sessions s
      WHERE s.id = session_id AND private.can_manage_offering(s.course_offering_id)
    )
    OR private.is_admin_or_owner()
  )
)
WITH CHECK (
  private.is_active_member()
  AND marked_by = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1
    FROM public.class_sessions s
    JOIN public.course_offerings o ON o.id = s.course_offering_id
    WHERE s.id = session_id
      AND o.program_code = 'DS'
      AND (private.can_manage_offering(s.course_offering_id) OR private.is_admin_or_owner())
      AND private.is_enrolled(s.course_offering_id, student_id)
  )
);

CREATE POLICY attendance_read_ds_self_or_staff
ON public.class_attendance
FOR SELECT TO authenticated
USING (
  private.is_active_member()
  AND EXISTS (
    SELECT 1
    FROM public.class_sessions s
    JOIN public.course_offerings o ON o.id = s.course_offering_id
    WHERE s.id = session_id AND o.program_code = 'DS'
  )
  AND (
    student_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.class_sessions s
      WHERE s.id = session_id AND private.can_manage_offering(s.course_offering_id)
    )
    OR private.is_admin_or_owner()
  )
);

-- Personal coursework rows are also restricted to the DS class.
DROP POLICY IF EXISTS submissions_student_or_staff_read ON public.course_assignment_submissions;
DROP POLICY IF EXISTS submissions_student_submit ON public.course_assignment_submissions;
DROP POLICY IF EXISTS submissions_student_update ON public.course_assignment_submissions;

CREATE POLICY submissions_ds_student_or_staff_read
ON public.course_assignment_submissions
FOR SELECT TO authenticated
USING (
  private.is_active_member()
  AND EXISTS (
    SELECT 1
    FROM public.course_assignments a
    JOIN public.course_offerings o ON o.id = a.course_offering_id
    WHERE a.id = assignment_id
      AND o.program_code = 'DS'
      AND (student_id = (SELECT auth.uid()) OR private.can_manage_offering(o.id))
  )
);

CREATE POLICY submissions_ds_student_insert
ON public.course_assignment_submissions
FOR INSERT TO authenticated
WITH CHECK (
  student_id = (SELECT auth.uid())
  AND private.is_active_member()
  AND EXISTS (
    SELECT 1
    FROM public.course_assignments a
    JOIN public.course_offerings o ON o.id = a.course_offering_id
    WHERE a.id = assignment_id
      AND o.program_code = 'DS'
      AND private.is_enrolled(o.id, (SELECT auth.uid()))
      AND (a.due_at IS NULL OR now() <= a.due_at)
  )
);

CREATE POLICY submissions_ds_student_update
ON public.course_assignment_submissions
FOR UPDATE TO authenticated
USING (
  student_id = (SELECT auth.uid())
  AND private.is_active_member()
  AND EXISTS (
    SELECT 1 FROM public.course_assignments a
    JOIN public.course_offerings o ON o.id = a.course_offering_id
    WHERE a.id = assignment_id AND o.program_code = 'DS'
      AND (a.due_at IS NULL OR now() <= a.due_at)
  )
)
WITH CHECK (
  student_id = (SELECT auth.uid())
  AND private.is_active_member()
  AND EXISTS (
    SELECT 1 FROM public.course_assignments a
    JOIN public.course_offerings o ON o.id = a.course_offering_id
    WHERE a.id = assignment_id AND o.program_code = 'DS'
      AND private.is_enrolled(o.id, (SELECT auth.uid()))
      AND (a.due_at IS NULL OR now() <= a.due_at)
  )
);

DROP POLICY IF EXISTS attempts_student_or_staff_read ON public.course_quiz_attempts;
CREATE POLICY attempts_ds_student_or_staff_read
ON public.course_quiz_attempts
FOR SELECT TO authenticated
USING (
  private.is_active_member()
  AND EXISTS (
    SELECT 1
    FROM public.course_quizzes q
    JOIN public.course_offerings o ON o.id = q.course_offering_id
    WHERE q.id = quiz_id
      AND o.program_code = 'DS'
      AND (student_id = (SELECT auth.uid()) OR private.can_manage_offering(o.id))
  )
);

-- Global announcements remain available to active DS class accounts; scoped
-- announcements can only be read or managed when their offering is DS.
DROP POLICY IF EXISTS announcements_read_active_members ON public.department_announcements;
DROP POLICY IF EXISTS announcements_staff_manage ON public.department_announcements;

CREATE POLICY announcements_read_ds_members
ON public.department_announcements
FOR SELECT TO authenticated
USING (
  private.is_active_member()
  AND (expires_at IS NULL OR expires_at > now())
  AND (
    course_offering_id IS NULL
    OR (
      EXISTS (
        SELECT 1 FROM public.course_offerings o
        WHERE o.id = course_offering_id AND o.program_code = 'DS'
      )
      AND (
        private.is_enrolled(course_offering_id, (SELECT auth.uid()))
        OR private.can_manage_offering(course_offering_id)
        OR private.is_admin_or_owner()
      )
    )
  )
);

CREATE POLICY announcements_staff_manage_ds
ON public.department_announcements
FOR ALL TO authenticated
USING (
  private.is_active_member()
  AND (
    (course_offering_id IS NULL AND private.is_admin_or_owner())
    OR (
      course_offering_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.course_offerings o
        WHERE o.id = course_offering_id AND o.program_code = 'DS'
      )
      AND (
        private.is_admin_or_owner()
        OR (
          private.current_role() IN ('faculty', 'cr', 'gr')
          AND private.can_manage_offering(course_offering_id)
        )
      )
    )
  )
)
WITH CHECK (
  private.is_active_member()
  AND posted_by = (SELECT auth.uid())
  AND (
    (course_offering_id IS NULL AND private.is_admin_or_owner())
    OR (
      course_offering_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.course_offerings o
        WHERE o.id = course_offering_id AND o.program_code = 'DS'
      )
      AND (
        private.is_admin_or_owner()
        OR (
          private.current_role() IN ('faculty', 'cr', 'gr')
          AND private.can_manage_offering(course_offering_id)
        )
      )
    )
  )
);

