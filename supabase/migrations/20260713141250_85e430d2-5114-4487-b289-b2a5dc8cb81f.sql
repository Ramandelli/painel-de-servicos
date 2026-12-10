
CREATE TABLE public.cities (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  state TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX cities_name_state_key ON public.cities (upper(name), upper(state));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cities TO authenticated;
GRANT ALL ON public.cities TO service_role;

ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read cities" ON public.cities FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins insert cities" ON public.cities FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update cities" ON public.cities FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete cities" ON public.cities FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

ALTER PUBLICATION supabase_realtime ADD TABLE public.cities;

-- Add state column to companies (denormalized from cities)
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT '';

-- Add state column to services (denormalized so historical rows keep data)
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT '';

-- Backfill cities from existing companies (city + empty state as placeholder)
INSERT INTO public.cities (name, state)
SELECT DISTINCT upper(city), ''
FROM public.companies
WHERE city IS NOT NULL AND city <> ''
ON CONFLICT DO NOTHING;
