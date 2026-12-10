ALTER TABLE public.technicians ADD CONSTRAINT technicians_name_unique UNIQUE (name);
ALTER TABLE public.companies ADD CONSTRAINT companies_name_city_state_unique UNIQUE (name, city, state);

COMMENT ON CONSTRAINT technicians_name_unique ON public.technicians IS 'Evita cadastro de técnicos com mesmo nome';
COMMENT ON CONSTRAINT companies_name_city_state_unique ON public.companies IS 'Evita cadastro de empresas repetidas no mesmo nome, cidade e estado';