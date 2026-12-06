-- Reserve the non-roster Owner registration number for the verified Owner profile.
-- The existing department_roster format and records remain unchanged.
ALTER TABLE public.department_profiles
  ADD CONSTRAINT department_profiles_owner_registration_check
  CHECK (
    upper(registration_no) IS DISTINCT FROM 'DS308308'
    OR (
      id = 'bf157287-6a35-4b29-a4a2-f7e7a3ef0ef5'::uuid
      AND role = 'owner'
    )
  );
