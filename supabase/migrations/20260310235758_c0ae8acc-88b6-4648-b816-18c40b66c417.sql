ALTER TABLE public.company_profiles
ADD COLUMN ago_deadline_days_before integer NOT NULL DEFAULT 15;