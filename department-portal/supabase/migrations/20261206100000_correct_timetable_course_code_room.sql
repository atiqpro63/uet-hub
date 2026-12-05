-- Correct the timetable schema: the legacy "room" field was populated with course codes.
-- Rename it so existing values are preserved, and introduce a real room field.
ALTER TABLE public.class_timetable_slots
  RENAME COLUMN room TO course_code;

ALTER TABLE public.class_timetable_slots
  ADD COLUMN room text;

ALTER TABLE public.class_timetable_slots
  ADD CONSTRAINT class_timetable_slots_course_code_check
  CHECK (char_length(course_code) BETWEEN 1 AND 80);

COMMENT ON COLUMN public.class_timetable_slots.course_code IS
  'Course identifier previously stored in the legacy room column.';
COMMENT ON COLUMN public.class_timetable_slots.room IS
  'Physical classroom or laboratory location; nullable until assigned.';
