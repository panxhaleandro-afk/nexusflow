
ALTER TABLE public.clients ADD COLUMN client_type text NOT NULL DEFAULT 'business';
ALTER TABLE public.clients ADD COLUMN linked_client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL;
