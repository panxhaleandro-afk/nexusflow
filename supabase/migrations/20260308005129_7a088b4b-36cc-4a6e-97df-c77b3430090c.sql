
-- Add file_path column to deadlines
ALTER TABLE public.deadlines ADD COLUMN file_path text;

-- Create deadline-documents storage bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('deadline-documents', 'deadline-documents', false);

-- RLS: authenticated users can upload files
CREATE POLICY "Users can upload deadline documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'deadline-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- RLS: authenticated users can read own files
CREATE POLICY "Users can read own deadline documents"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'deadline-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- RLS: authenticated users can delete own files
CREATE POLICY "Users can delete own deadline documents"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'deadline-documents' AND (storage.foldername(name))[1] = auth.uid()::text);
