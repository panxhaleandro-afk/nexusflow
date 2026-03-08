
-- Add logo_url column to company_profiles
ALTER TABLE public.company_profiles ADD COLUMN logo_url text;

-- Create public storage bucket for company logos
INSERT INTO storage.buckets (id, name, public) VALUES ('company-logos', 'company-logos', true);

-- RLS: authenticated users can upload to their own folder
CREATE POLICY "Users can upload own logos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'company-logos' AND (storage.foldername(name))[1] = auth.uid()::text);

-- RLS: anyone can read (public bucket)
CREATE POLICY "Public read company logos"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'company-logos');

-- RLS: users can update/delete own logos
CREATE POLICY "Users can update own logos"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'company-logos' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users can delete own logos"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'company-logos' AND (storage.foldername(name))[1] = auth.uid()::text);
