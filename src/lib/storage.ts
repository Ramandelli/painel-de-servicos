import { Service, ServiceStatus, Technician, Company, City } from '@/types';
import { supabase } from '@/integrations/supabase/client';

// In-memory cache (synced with Cloud + Realtime)
let _services: Service[] = [];
let _technicians: Technician[] = [];
let _companies: Company[] = [];
let _cities: City[] = [];
let _initialized = false;
let _initPromise: Promise<void> | null = null;

type Listener = () => void;
const _listeners = new Set<Listener>();
function notify() { _listeners.forEach(l => l()); }

export function subscribe(listener: Listener): () => void {
  _listeners.add(listener);
  return () => _listeners.delete(listener);
}

// --- Row mappers (DB snake_case -> app camelCase) ---
function mapService(r: any): Service {
  return {
    id: r.id,
    companyName: r.company_name ?? '',
    city: r.city ?? '',
    state: r.state ?? '',
    serviceDate: r.service_date ?? '',
    description: r.description ?? '',
    techId: r.tech_id ?? '',
    techName: r.tech_name ?? '',
    status: (r.status ?? 'Agendado') as ServiceStatus,
    createdAt: r.created_at ?? '',
    updatedAt: r.updated_at ?? '',
  };
}
function toServiceRow(s: Partial<Service>) {
  return {
    ...(s.companyName !== undefined && { company_name: s.companyName }),
    ...(s.city !== undefined && { city: s.city }),
    ...(s.state !== undefined && { state: s.state }),
    ...(s.serviceDate !== undefined && { service_date: s.serviceDate }),
    ...(s.description !== undefined && { description: s.description }),
    ...(s.techId !== undefined && { tech_id: s.techId }),
    ...(s.techName !== undefined && { tech_name: s.techName }),
    ...(s.status !== undefined && { status: s.status }),
  };
}

async function fetchAll() {
  const [svc, tech, comp, cit] = await Promise.all([
    supabase.from('services').select('*').order('service_date', { ascending: true }),
    supabase.from('technicians').select('*').order('name'),
    supabase.from('companies').select('*').order('name'),
    supabase.from('cities').select('*').order('name'),
  ]);
  _services = (svc.data ?? []).map(mapService);
  _technicians = (tech.data ?? []).map((t: any) => ({ id: t.id, name: t.name }));
  _companies = (comp.data ?? []).map((c: any) => ({ id: c.id, name: c.name, city: c.city ?? '', state: (c as any).state ?? '' }));
  _cities = (cit.data ?? []).map((c: any) => ({ id: c.id, name: c.name, state: c.state ?? '' }));
  notify();
}

let _channel: ReturnType<typeof supabase.channel> | null = null;
function attachRealtime() {
  if (_channel) return;
  _channel = supabase
    .channel('app-data')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, () => { fetchAll(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'technicians' }, () => { fetchAll(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'companies' }, () => { fetchAll(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'cities' }, () => { fetchAll(); })
    .subscribe();
}

export async function initializeAsync(): Promise<void> {
  if (_initialized) return;
  if (_initPromise) return _initPromise;
  _initPromise = (async () => {
    await fetchAll();
    attachRealtime();
    _initialized = true;
  })();
  return _initPromise;
}

export function isInitialized(): boolean { return _initialized; }
export function initialize(): void { if (!_initialized) initializeAsync(); }

export function resetStorage(): void {
  _services = []; _technicians = []; _companies = [];
  _initialized = false; _initPromise = null;
  if (_channel) { supabase.removeChannel(_channel); _channel = null; }
  notify();
}

// --- Services ---
export function getServices(): Service[] { return [..._services]; }

export async function addService(s: Omit<Service, 'id' | 'createdAt' | 'updatedAt'>): Promise<Service | null> {
  const { data, error } = await supabase.from('services').insert(toServiceRow(s)).select().single();
  if (error || !data) { console.error(error); return null; }
  const created = mapService(data);
  _services = [..._services, created]; notify();
  return created;
}

export async function updateService(id: string, updates: Partial<Omit<Service, 'id' | 'createdAt'>>): Promise<Service | null> {
  const { data, error } = await supabase.from('services').update(toServiceRow(updates)).eq('id', id).select().single();
  if (error || !data) { console.error(error); return null; }
  const updated = mapService(data);
  _services = _services.map(x => x.id === id ? updated : x); notify();
  return updated;
}

export async function deleteService(id: string): Promise<boolean> {
  const { error } = await supabase.from('services').delete().eq('id', id);
  if (error) { console.error(error); return false; }
  _services = _services.filter(s => s.id !== id); notify();
  return true;
}

export async function updateServiceStatus(id: string, status: ServiceStatus): Promise<Service | null> {
  return updateService(id, { status });
}

// --- Technicians ---
export function getTechnicians(): Technician[] { return [..._technicians]; }

export async function addTechnician(name: string): Promise<Technician | null> {
  const { data, error } = await supabase.from('technicians').insert({ name }).select().single();
  if (error || !data) { console.error(error); return null; }
  const t: Technician = { id: data.id, name: data.name };
  _technicians = [..._technicians, t]; notify();
  return t;
}

export async function updateTechnician(id: string, name: string): Promise<Technician | null> {
  const { data, error } = await supabase.from('technicians').update({ name }).eq('id', id).select().single();
  if (error || !data) { console.error(error); return null; }
  const t: Technician = { id: data.id, name: data.name };
  _technicians = _technicians.map(x => x.id === id ? t : x); notify();
  return t;
}

export async function deleteTechnician(id: string): Promise<boolean> {
  const { error } = await supabase.from('technicians').delete().eq('id', id);
  if (error) { console.error(error); return false; }
  _technicians = _technicians.filter(t => t.id !== id); notify();
  return true;
}

// --- Companies ---
export function getCompanies(): Company[] { return [..._companies]; }

export async function addCompany(name: string, city: string, state: string = ''): Promise<Company | null> {
  const { data, error } = await supabase.from('companies').insert({ name, city, state } as any).select().single();
  if (error || !data) { console.error(error); return null; }
  const c: Company = { id: data.id, name: data.name, city: data.city ?? '', state: (data as any).state ?? '' };
  _companies = [..._companies, c]; notify();
  return c;
}

export async function updateCompany(id: string, name: string, city: string, state: string = ''): Promise<Company | null> {
  const { data, error } = await supabase.from('companies').update({ name, city, state } as any).eq('id', id).select().single();
  if (error || !data) { console.error(error); return null; }
  const c: Company = { id: data.id, name: data.name, city: data.city ?? '', state: (data as any).state ?? '' };
  _companies = _companies.map(x => x.id === id ? c : x); notify();
  return c;
}

export async function deleteCompany(id: string): Promise<boolean> {
  const { error } = await supabase.from('companies').delete().eq('id', id);
  if (error) { console.error(error); return false; }
  _companies = _companies.filter(c => c.id !== id); notify();
  return true;
}

// --- Cities ---
export function getCities(): City[] { return [..._cities]; }

export async function addCity(name: string, state: string): Promise<City | null> {
  const { data, error } = await supabase.from('cities' as any).insert({ name, state }).select().single();
  if (error || !data) { console.error(error); return null; }
  const c: City = { id: (data as any).id, name: (data as any).name, state: (data as any).state ?? '' };
  _cities = [..._cities, c]; notify();
  return c;
}

export async function updateCity(id: string, name: string, state: string): Promise<City | null> {
  const { data, error } = await supabase.from('cities' as any).update({ name, state }).eq('id', id).select().single();
  if (error || !data) { console.error(error); return null; }
  const c: City = { id: (data as any).id, name: (data as any).name, state: (data as any).state ?? '' };
  _cities = _cities.map(x => x.id === id ? c : x); notify();
  return c;
}

export async function deleteCity(id: string): Promise<boolean> {
  const { error } = await supabase.from('cities' as any).delete().eq('id', id);
  if (error) { console.error(error); return false; }
  _cities = _cities.filter(c => c.id !== id); notify();
  return true;
}

// --- Company history ---
export function getCompanyHistory(companyName: string, city?: string): Service[] {
  return _services
    .filter(s => s.companyName === companyName && (!city || s.city === city))
    .sort((a, b) => new Date(b.serviceDate).getTime() - new Date(a.serviceDate).getTime());
}

// --- Backup (download data as JSON) ---
export function exportBackup(): void {
  const data = { servicos: _services, tecnicos: _technicians, empresas: _companies };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
