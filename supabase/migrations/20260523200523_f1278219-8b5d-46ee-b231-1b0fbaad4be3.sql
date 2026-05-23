
-- 1. Tighten storage policies for client-documents: drop broad authenticated policies; keep folder-scoped ALL policy.
DROP POLICY IF EXISTS "Authenticated users can read client documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update client documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete client documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload client documents" ON storage.objects;

-- Folder-scoped INSERT for client-documents (the existing ALL policy USING/WITH CHECK already covers this,
-- but we add an explicit upload policy mirroring the ALL policy for clarity and to ensure new files land in user-owned folders only).
CREATE POLICY "Users can upload own client documents"
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'client-documents'
  AND (storage.foldername(name))[1] = (auth.uid())::text
);

-- 2. Tighten kyc-documents SELECT/INSERT to folder-owner only (delete already correct).
DROP POLICY IF EXISTS "Users can view kyc documents" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload kyc documents" ON storage.objects;

CREATE POLICY "Users can view own kyc documents"
ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'kyc-documents'
  AND (storage.foldername(name))[1] = (auth.uid())::text
);

CREATE POLICY "Users can upload own kyc documents"
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'kyc-documents'
  AND (storage.foldername(name))[1] = (auth.uid())::text
);

-- 3. email_templates: split SELECT (own or system) from write policies (own only, never system).
DROP POLICY IF EXISTS "Users can manage own email templates" ON public.email_templates;

CREATE POLICY "Users can view own or system email templates"
ON public.email_templates
FOR SELECT TO authenticated
USING (auth.uid() = created_by OR is_system = true);

CREATE POLICY "Users can insert own email templates"
ON public.email_templates
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = created_by AND coalesce(is_system, false) = false);

CREATE POLICY "Users can update own non-system email templates"
ON public.email_templates
FOR UPDATE TO authenticated
USING (auth.uid() = created_by AND coalesce(is_system, false) = false)
WITH CHECK (auth.uid() = created_by AND coalesce(is_system, false) = false);

CREATE POLICY "Users can delete own non-system email templates"
ON public.email_templates
FOR DELETE TO authenticated
USING (auth.uid() = created_by AND coalesce(is_system, false) = false);

-- 4. user_roles: add a restrictive policy preventing non-admins from inserting/updating/deleting their own role rows.
-- The existing "Admins can manage all roles" PERMISSIVE policy still works for admins, but we add a
-- restrictive guard so that any write must additionally pass the admin check.
CREATE POLICY "Only admins can write roles"
ON public.user_roles
AS RESTRICTIVE
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
