ALTER TABLE public.technicians DROP COLUMN IF EXISTS phone;

-- Restringir escrita nas tabelas operacionais: somente admin cria/edita/exclui.
-- Usuários comuns mantêm leitura para o painel/TV e exportação DOC.

-- services
DROP POLICY IF EXISTS "Authenticated insert services" ON public.services;
DROP POLICY IF EXISTS "Authenticated update services" ON public.services;
DROP POLICY IF EXISTS "Authenticated delete services" ON public.services;
CREATE POLICY "Admins insert services" ON public.services FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update services" ON public.services FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete services" ON public.services FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- technicians
DROP POLICY IF EXISTS "Authenticated insert technicians" ON public.technicians;
DROP POLICY IF EXISTS "Authenticated update technicians" ON public.technicians;
DROP POLICY IF EXISTS "Authenticated delete technicians" ON public.technicians;
CREATE POLICY "Admins insert technicians" ON public.technicians FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update technicians" ON public.technicians FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete technicians" ON public.technicians FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- companies
DROP POLICY IF EXISTS "Authenticated insert companies" ON public.companies;
DROP POLICY IF EXISTS "Authenticated update companies" ON public.companies;
DROP POLICY IF EXISTS "Authenticated delete companies" ON public.companies;
CREATE POLICY "Admins insert companies" ON public.companies FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update companies" ON public.companies FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete companies" ON public.companies FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));