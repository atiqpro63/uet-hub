-- Add a dedicated course_code field while retaining legacy room values.
-- The old app continues to read room during rollout; new code reads course_code.
ALTER TABLE public.class_timetable_slots
  ADD COLUMN course_code text;

UPDATE public.class_timetable_slots
SET course_code = room
WHERE course_code IS NULL;

ALTER TABLE public.class_timetable_slots
  ALTER COLUMN course_code SET NOT NULL;

ALTER TABLE public.class_timetable_slots
  ADD CONSTRAINT class_timetable_slots_course_code_check
  CHECK (char_length(course_code) BETWEEN 1 AND 80);

COMMENT ON COLUMN public.class_timetable_slots.course_code IS
  'Course identifier copied from the legacy room field.';
COMMENT ON COLUMN public.class_timetable_slots.room IS
  'Physical classroom or laboratory location. Legacy rows retain the old course code until room assignments are entered.';
