ALTER TABLE public.time_entries ADD COLUMN invoiced boolean NOT NULL DEFAULT false;
ALTER TABLE public.time_entries ADD COLUMN invoiced_at timestamptz;