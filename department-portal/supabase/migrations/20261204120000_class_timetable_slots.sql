CREATE TABLE public.class_timetable_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 5),
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  course_name text NOT NULL CHECK (char_length(course_name) BETWEEN 1 AND 160),
  room text NOT NULL CHECK (char_length(room) BETWEEN 1 AND 80),
  instructor text NOT NULL CHECK (char_length(instructor) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX class_timetable_slots_day_time_idx
  ON public.class_timetable_slots (day_of_week, starts_at);

ALTER TABLE public.class_timetable_slots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.class_timetable_slots FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_timetable_slots TO authenticated;

CREATE POLICY class_timetable_active_member_read
  ON public.class_timetable_slots
  FOR SELECT TO authenticated
  USING (private.is_active_member());

CREATE POLICY class_timetable_admin_manage
  ON public.class_timetable_slots
  FOR ALL TO authenticated
  USING (private.current_role() = 'admin')
  WITH CHECK (private.current_role() = 'admin');

COMMENT ON TABLE public.class_timetable_slots IS
  'Weekly timetable for the single-class UET Hub pilot; visible to active members and editable only by administrators.';
