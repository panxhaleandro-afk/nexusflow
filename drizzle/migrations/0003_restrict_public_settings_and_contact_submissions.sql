DROP POLICY "Anyone can read app settings" ON public.app_settings;
DROP POLICY "Admins can manage app settings" ON public.app_settings;
CREATE POLICY "Visitors can read maintenance status" ON public.app_settings FOR SELECT TO anon USING (key = 'maintenance_mode');
CREATE POLICY "Users can read maintenance and admins can read settings" ON public.app_settings FOR SELECT TO authenticated USING (key = 'maintenance_mode' OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can insert app settings" ON public.app_settings FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can update app settings" ON public.app_settings FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can delete app settings" ON public.app_settings FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
DROP POLICY "Anyone can insert contact messages" ON public.contact_messages;
CREATE POLICY "Visitors can submit valid contact messages" ON public.contact_messages FOR INSERT TO anon, authenticated WITH CHECK (
  char_length(btrim(name)) BETWEEN 1 AND 100
  AND char_length(email) BETWEEN 3 AND 255
  AND email = btrim(email)
  AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  AND char_length(btrim(message)) BETWEEN 1 AND 2000
);
REVOKE INSERT ON public.contact_messages FROM PUBLIC, anon, authenticated;
REVOKE INSERT (id, name, email, message, created_at) ON public.contact_messages FROM PUBLIC, anon, authenticated;
GRANT INSERT (name, email, message) ON public.contact_messages TO anon, authenticated;
GRANT ALL ON public.contact_messages TO service_role;