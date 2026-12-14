-- Keep shared class resources intact when a student/representative account is
-- removed during a registration reset. The uploader link becomes NULL.
ALTER TABLE public.department_resources
  ALTER COLUMN uploaded_by DROP NOT NULL;

ALTER TABLE public.department_resources
  DROP CONSTRAINT department_resources_uploaded_by_fkey;

ALTER TABLE public.department_resources
  ADD CONSTRAINT department_resources_uploaded_by_fkey
  FOREIGN KEY (uploaded_by)
  REFERENCES public.department_profiles (id)
  ON DELETE SET NULL;

