-- Private course materials. Object paths begin with the course offering UUID.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'class-study-materials',
  'class-study-materials',
  false,
  26214400,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'image/png',
    'image/jpeg'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY class_materials_member_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'class-study-materials'
    AND CASE
      WHEN (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
      THEN private.is_enrolled(((storage.foldername(name))[1])::uuid, (SELECT auth.uid()))
        OR private.can_manage_offering(((storage.foldername(name))[1])::uuid)
      ELSE false
    END
  );

CREATE POLICY class_materials_staff_upload ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'class-study-materials'
    AND CASE
      WHEN (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
      THEN private.can_manage_offering(((storage.foldername(name))[1])::uuid)
      ELSE false
    END
  );

CREATE POLICY class_materials_staff_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'class-study-materials'
    AND CASE
      WHEN (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
      THEN private.can_manage_offering(((storage.foldername(name))[1])::uuid)
      ELSE false
    END
  );
