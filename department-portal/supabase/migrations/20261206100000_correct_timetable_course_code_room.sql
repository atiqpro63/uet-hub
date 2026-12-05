-- Correct the timetable schema without breaking the currently deployed app.
-- Preserve every legacy course identifier before clearing the misused room field.
ALTER TABLE public.class_timetable_slots
  ADD COLUMN course_code text;

UPDATE public.class_timetable_slots
SET course_code = room
WHERE course_code IS NULL;

ALTER TABLE public.class_timetable_slots
  ALTER COLUMN room DROP NOT NULL;

UPDATE public.class_timetable_slots
SET room = NULL
WHERE course_code IS NOT NULL;

ALTER TABLE public.class_timetable_slots
  ALTER COLUMN course_code SET NOT NULL;

ALTER TABLE public.class_timetable_slots
  ADD CONSTRAINT class_timetable_slots_course_code_check
  CHECK (char_length(course_code) BETWEEN 1 AND 80);

COMMENT ON COLUMN public.class_timetable_slots.course_code IS
  'Course identifier migrated from the legacy room column.';
COMMENT ON COLUMN public.class_timetable_slots.room IS
  'Physical classroom or laboratory location; nullable until assigned.';
