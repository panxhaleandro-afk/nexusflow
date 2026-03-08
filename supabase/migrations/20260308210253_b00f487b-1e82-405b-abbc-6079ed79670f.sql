
ALTER TABLE public.contact_persons ADD COLUMN id_document_path text;

-- Ensure storage policies exist for client-documents bucket
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE policyname = 'Authenticated users can upload client documents' AND tablename = 'objects'
  ) THEN
    CREATE POLICY "Authenticated users can upload client documents"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'client-documents');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE policyname = 'Authenticated users can read client documents' AND tablename = 'objects'
  ) THEN
    CREATE POLICY "Authenticated users can read client documents"
    ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'client-documents');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE policyname = 'Authenticated users can update client documents' AND tablename = 'objects'
  ) THEN
    CREATE POLICY "Authenticated users can update client documents"
    ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'client-documents');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE policyname = 'Authenticated users can delete client documents' AND tablename = 'objects'
  ) THEN
    CREATE POLICY "Authenticated users can delete client documents"
    ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'client-documents');
  END IF;
END $$;
