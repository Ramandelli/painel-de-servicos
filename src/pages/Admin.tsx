import { useState, useCallback, useEffect, useMemo } from 'react';
import { Service, ServiceStatus, Technician, Company, City, FilterPeriod } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import {
  getServices, getTechnicians, getCompanies,
  addService, updateService, deleteService, updateServiceStatus,
  addTechnician, updateTechnician, deleteTechnician,
  addCompany, updateCompany, deleteCompany,
  getCities, addCity, updateCity, deleteCity,
  getCompanyHistory, initializeAsync, isInitialized, subscribe,
} from '@/lib/storage';
import { exportServicesDOCX } from '@/lib/docx-export';
import { format, isToday, isThisWeek, isThisMonth, isBefore, startOfDay, isWithinInterval, startOfMonth, endOfMonth } from 'date-fns';
import { fmtDate, safeDate } from '@/lib/date-utils';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Monitor, Plus, FileText, Users, Search, Pencil, Trash2, Check, CalendarDays, Clock3, CheckCircle2, History, Building2, MapPin, ChevronsUpDown, Shield, LogOut, User as UserIcon, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Label } from '@/components/ui/label';

// Force uppercase on input
const upper = (val: string) => val.toUpperCase();

function getRowStatusClass(s: Service): string {
  const today = startOfDay(new Date());
  const date = startOfDay(safeDate(s.serviceDate) ?? new Date(0));
  if (s.status === 'Agendado' && isBefore(date, today)) return 'atrasado';
  if (s.status === 'Agendado' && isToday(date)) return 'agendado';
  if (s.status === 'Agendado') return 'normal';
  if (s.status === 'Em execução') return 'execucao';
  return 'concluido';
}

const rowStatusClasses: Record<string, string> = {
  normal: 'tv-row-normal',
  agendado: 'tv-row-agendado',
  execucao: 'tv-row-execucao',
  concluido: 'tv-row-concluido',
  atrasado: 'tv-row-atrasado',
};

const statusBadgeClasses: Record<string, string> = {
  normal: 'status-badge-normal',
  agendado: 'status-badge-agendado',
  execucao: 'status-badge-execucao',
  concluido: 'status-badge-concluido',
  atrasado: 'status-badge-atrasado',
};

const Admin = () => {
  const navigate = useNavigate();
  const { user, logout, isAdmin } = useAuth();
  const [services, setServices] = useState<Service[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [filter, setFilter] = useState<FilterPeriod>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'Agendado' | 'Em execução' | 'Concluído'>('todos');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [techOpen, setTechOpen] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyCompany, setHistoryCompany] = useState<{ name: string; city: string } | null>(null);
  const [companyHistory, setCompanyHistory] = useState<Service[]>([]);

  // Export dialog
  const [exportOpen, setExportOpen] = useState(false);
  const [exportDateFrom, setExportDateFrom] = useState('');
  const [exportDateTo, setExportDateTo] = useState('');
  const [exportCompanyIds, setExportCompanyIds] = useState<string[]>([]);
  const [exportCompanySearch, setExportCompanySearch] = useState('');
  const [exportStatus, setExportStatus] = useState<'todos' | 'Agendado' | 'Em execução' | 'Concluído'>('todos');
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewServices, setPreviewServices] = useState<Service[]>([]);
  const [previewTitle, setPreviewTitle] = useState('');

  // Form state
  const [formCompanyId, setFormCompanyId] = useState('');
  const [formCompanyPopoverOpen, setFormCompanyPopoverOpen] = useState(false);
  const [formDate, setFormDate] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formTechId, setFormTechId] = useState('');
  const [formStatus, setFormStatus] = useState<ServiceStatus>('Agendado');

  // Tech form
  const [techName, setTechName] = useState('');
  const [editingTech, setEditingTech] = useState<Technician | null>(null);

  // Company form
  const [compName, setCompName] = useState('');
  const [compCityId, setCompCityId] = useState('');
  const [compCityPopoverOpen, setCompCityPopoverOpen] = useState(false);
  const [editingComp, setEditingComp] = useState<Company | null>(null);

  // City form
  const [cityName, setCityName] = useState('');
  const [cityState, setCityState] = useState('');
  const [editingCity, setEditingCity] = useState<City | null>(null);

  // Self profile edit
  const [selfEditOpen, setSelfEditOpen] = useState(false);
  const [selfUsername, setSelfUsername] = useState('');
  const [selfPassword, setSelfPassword] = useState('');
  const [selfSaving, setSelfSaving] = useState(false);

  const openSelfEdit = () => {
    setSelfUsername(user?.username ?? '');
    setSelfPassword('');
    setSelfEditOpen(true);
  };

  const handleSelfSave = async () => {
    if (!selfUsername.trim()) { toast.error('Informe o nome de exibição'); return; }
    if (selfPassword && selfPassword.length < 6) { toast.error('Senha deve ter pelo menos 6 caracteres'); return; }
    setSelfSaving(true);
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: { action: 'updateSelf', username: selfUsername.trim(), password: selfPassword || undefined },
    });
    setSelfSaving(false);
    if (error || data?.error) { toast.error(data?.error || error?.message || 'Erro ao salvar'); return; }
    toast.success('Perfil atualizado');
    setSelfEditOpen(false);
    // reload page so AuthContext picks up new username
    window.location.reload();
  };

  const reload = useCallback(async () => {
    if (!isInitialized()) await initializeAsync();
    setServices(getServices());
    setTechnicians(getTechnicians());
    setCompanies(getCompanies());
    setCities(getCities());
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // Subscribe to realtime updates from other clients
  useEffect(() => subscribe(() => {
    setServices(getServices());
    setTechnicians(getTechnicians());
    setCompanies(getCompanies());
    setCities(getCities());
  }), []);

  // Sorted companies
  const sortedCompanies = useMemo(() =>
    [...companies].sort((a, b) => {
      const cmp = a.name.localeCompare(b.name);
      return cmp !== 0 ? cmp : a.city.localeCompare(b.city);
    }), [companies]);

  // Keyboard shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
        const el = document.getElementById('admin-search');
        if (document.activeElement !== el) {
          e.preventDefault();
          el?.focus();
        }
      }
      if (e.key === 'F11') {
        e.preventDefault();
        navigate('/tv');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [navigate]);

  // Filtering
  const filtered = services
    .filter(s => {
      if (filter === 'hoje') return isToday(safeDate(s.serviceDate) ?? new Date(0));
      if (filter === 'semana') return isThisWeek(safeDate(s.serviceDate) ?? new Date(0));
      if (filter === 'mes') return isThisMonth(safeDate(s.serviceDate) ?? new Date(0));
      return true;
    })
    .filter(s => statusFilter === 'todos' || s.status === statusFilter)
    .filter(s => {
      if (!search) return true;
      const q = search.toLowerCase();
      return (
        s.companyName.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        (s.techName || '').toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const dateAsc = new Date(a.serviceDate).getTime() - new Date(b.serviceDate).getTime();
      const dateDesc = -dateAsc;

      if (statusFilter === 'Concluído') {
        // Mais recentes primeiro
        return dateDesc;
      }

      if (statusFilter === 'Em execução') {
        return dateAsc;
      }

      // Rank por classe de status (visual)
      // todos: atrasado, execucao, agendado(hoje), normal(futuro), concluido
      // Agendado: atrasado, agendado(hoje), normal(futuro)
      const rankTodos: Record<string, number> = {
        atrasado: 0, execucao: 1, agendado: 2, normal: 3, concluido: 4,
      };
      const rankAgendado: Record<string, number> = {
        atrasado: 0, agendado: 1, normal: 2,
      };
      const table = statusFilter === 'Agendado' ? rankAgendado : rankTodos;
      const ra = table[getRowStatusClass(a)] ?? 99;
      const rb = table[getRowStatusClass(b)] ?? 99;
      if (ra !== rb) return ra - rb;
      return dateAsc;
    });

  // KPIs
  const weekServices = services.filter(s => isThisWeek(safeDate(s.serviceDate) ?? new Date(0))).length;
  const pendingServices = services.filter(s => s.status !== 'Concluído').length;
  const completedServices = services.filter(s => s.status === 'Concluído').length;

  // Form handlers
  const openNewForm = () => {
    setEditingService(null);
    setFormCompanyId(''); setFormDate(''); setFormDesc('');
    setFormTechId(''); setFormStatus('Agendado');
    setFormOpen(true);
  };

  const openEditForm = (s: Service) => {
    setEditingService(s);
    const comp = companies.find(c => c.name === s.companyName && c.city === s.city);
    setFormCompanyId(comp?.id || '');
    setFormDate(s.serviceDate); setFormDesc(s.description);
    setFormTechId(s.techId); setFormStatus(s.status);
    setFormOpen(true);
  };

  const handleSave = () => {
    const company = companies.find(c => c.id === formCompanyId);
    if (!company || !formDate) {
      toast.error('Selecione a empresa e preencha a data');
      return;
    }
    const tech = technicians.find(t => t.id === formTechId);
    const data = {
      companyName: company.name,
      city: company.city,
      state: company.state ?? '',
      serviceDate: formDate,
      description: formDesc.trim(),
      techId: formTechId,
      techName: tech?.name || '',
      status: formStatus,
    };
    if (editingService) {
      updateService(editingService.id, data);
      toast.success('Serviço atualizado');
    } else {
      addService(data);
      toast.success('Serviço cadastrado');
    }
    setFormOpen(false);
    reload();
  };

  const handleDelete = () => {
    if (deleteId) {
      deleteService(deleteId);
      setDeleteId(null);
      toast.success('Serviço excluído');
      reload();
    }
  };

  const handleComplete = (id: string) => {
    updateServiceStatus(id, 'Concluído');
    toast.success('Serviço concluído');
    reload();
  };

  const handleStatusChange = (id: string, status: ServiceStatus) => {
    updateServiceStatus(id, status);
    toast.success('Status atualizado');
    reload();
  };

  // Technicians
  const handleSaveTech = async () => {
    if (!techName.trim()) { toast.error('Nome é obrigatório'); return; }
    const nName = techName.trim().toUpperCase();
    const duplicate = technicians.find(t =>
      t.name.trim().toUpperCase() === nName &&
      (!editingTech || t.id !== editingTech.id)
    );
    if (duplicate) {
      toast.error('Técnico já cadastrado');
      return;
    }
    if (editingTech) {
      const ok = await updateTechnician(editingTech.id, techName.trim());
      if (!ok) { toast.error('Erro ao atualizar técnico'); return; }
      toast.success('Técnico atualizado');
    } else {
      const ok = await addTechnician(techName.trim());
      if (!ok) { toast.error('Erro ao cadastrar técnico (nome já existe)'); return; }
      toast.success('Técnico cadastrado');
    }
    setTechName(''); setEditingTech(null);
    reload();
  };

  const handleDeleteTech = (id: string) => {
    deleteTechnician(id);
    toast.success('Técnico removido');
    reload();
  };

  // Companies
  const handleSaveComp = async () => {
    const selectedCity = cities.find(c => c.id === compCityId);
    if (!compName.trim() || !selectedCity) { toast.error('Nome e cidade são obrigatórios'); return; }
    const nName = compName.trim().toUpperCase();
    const nCity = selectedCity.name.trim().toUpperCase();
    const nState = (selectedCity.state || '').trim().toUpperCase();
    const duplicate = companies.find(c =>
      c.name.trim().toUpperCase() === nName &&
      c.city.trim().toUpperCase() === nCity &&
      (c.state || '').trim().toUpperCase() === nState &&
      (!editingComp || c.id !== editingComp.id)
    );
    if (duplicate) {
      toast.error('Empresa já cadastrada nesta cidade');
      return;
    }
    if (editingComp) {
      const ok = await updateCompany(editingComp.id, compName.trim(), selectedCity.name, selectedCity.state);
      if (!ok) { toast.error('Erro ao atualizar empresa'); return; }
      toast.success('Empresa atualizada');
    } else {
      const ok = await addCompany(compName.trim(), selectedCity.name, selectedCity.state);
      if (!ok) { toast.error('Erro ao cadastrar empresa (já existe nesta cidade)'); return; }
      toast.success('Empresa cadastrada');
    }
    setCompName(''); setCompCityId(''); setEditingComp(null);
    reload();
  };

  // Cities
  const handleSaveCity = () => {
    const n = cityName.trim().toUpperCase();
    const st = cityState.trim().toUpperCase();
    if (!n || !st) { toast.error('Cidade e estado são obrigatórios'); return; }
    if (st.length !== 2) { toast.error('Use a sigla do estado com 2 letras (ex: SP)'); return; }
    const dup = cities.find(c =>
      c.name.trim().toUpperCase() === n &&
      (c.state || '').trim().toUpperCase() === st &&
      (!editingCity || c.id !== editingCity.id)
    );
    if (dup) { toast.error('Cidade já cadastrada neste estado'); return; }
    if (editingCity) {
      updateCity(editingCity.id, n, st);
      toast.success('Cidade atualizada');
    } else {
      addCity(n, st);
      toast.success('Cidade cadastrada');
    }
    setCityName(''); setCityState(''); setEditingCity(null);
    reload();
  };

  const handleDeleteCity = (id: string) => {
    const c = cities.find(x => x.id === id);
    if (c && companies.some(co => co.city.trim().toUpperCase() === c.name.trim().toUpperCase() && (co.state || '').trim().toUpperCase() === (c.state || '').trim().toUpperCase())) {
      toast.error('Existem empresas cadastradas nesta cidade');
      return;
    }
    deleteCity(id);
    toast.success('Cidade removida');
    reload();
  };

  const sortedCities = useMemo(() =>
    [...cities].sort((a, b) => {
      const cmp = a.name.localeCompare(b.name);
      return cmp !== 0 ? cmp : (a.state || '').localeCompare(b.state || '');
    }), [cities]);

  const handleDeleteComp = (id: string) => {
    deleteCompany(id);
    toast.success('Empresa removida');
    reload();
  };

  // Company history
  const openHistory = (name: string, city: string) => {
    setHistoryCompany({ name, city });
    setCompanyHistory(getCompanyHistory(name, city));
    setHistoryOpen(true);
  };

  // Export
  const openExportDialog = () => {
    setExportDateFrom('');
    setExportDateTo('');
    setExportCompanyIds([]);
    setExportCompanySearch('');
    setExportStatus('todos');
    setExpandedGroups([]);
    setExportOpen(true);
  };

  const handleExport = async () => {
    let toExport = [...services];

    // Filter by date range
    if (exportDateFrom) {
      toExport = toExport.filter(s => s.serviceDate >= exportDateFrom);
    }
    if (exportDateTo) {
      toExport = toExport.filter(s => s.serviceDate <= exportDateTo);
    }

    // Filter by status
    if (exportStatus !== 'todos') {
      toExport = toExport.filter(s => s.status === exportStatus);
    }

    // Filter by selected companies
    if (exportCompanyIds.length > 0) {
      const selectedCompanies = companies.filter(c => exportCompanyIds.includes(c.id));
      toExport = toExport.filter(s =>
        selectedCompanies.some(c => s.companyName === c.name && s.city === c.city)
      );
    }

    toExport.sort((a, b) => new Date(a.serviceDate).getTime() - new Date(b.serviceDate).getTime());

    if (toExport.length === 0) {
      toast.error('Nenhum serviço encontrado com os filtros selecionados');
      return;
    }

    // Build title
    let title = 'RELATÓRIO DE SERVIÇOS';
    if (exportStatus !== 'todos') {
      title += ` — ${exportStatus.toUpperCase()}`;
    }
    if (exportDateFrom && exportDateTo) {
      title += ` — ${fmtDate(exportDateFrom)} a ${fmtDate(exportDateTo)}`;
    } else if (exportDateFrom) {
      title += ` — A partir de ${fmtDate(exportDateFrom)}`;
    } else if (exportDateTo) {
      title += ` — Até ${fmtDate(exportDateTo)}`;
    }

    setPreviewServices(toExport);
    setPreviewTitle(title);
    setExportOpen(false);
    setPreviewOpen(true);
  };

  const handleDownloadDocx = async () => {
    await exportServicesDOCX(previewServices, previewTitle);
    toast.success('Relatório exportado');
  };

  const toggleExportCompany = (id: string) => {
    setExportCompanyIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  // Group companies by name for the export dialog
  const companyGroups = useMemo(() => {
    const q = exportCompanySearch.toLowerCase();
    const filtered = sortedCompanies.filter(c =>
      !q || c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q)
    );
    const map = new Map<string, Company[]>();
    filtered.forEach(c => {
      const list = map.get(c.name) ?? [];
      list.push(c);
      map.set(c.name, list);
    });
    return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
  }, [sortedCompanies, exportCompanySearch]);

  const toggleGroup = (name: string) => {
    setExpandedGroups(prev =>
      prev.includes(name) ? prev.filter(x => x !== name) : [...prev, name]
    );
  };

  const toggleGroupSelection = (items: Company[]) => {
    const ids = items.map(c => c.id);
    const allSelected = ids.every(id => exportCompanyIds.includes(id));
    setExportCompanyIds(prev =>
      allSelected
        ? prev.filter(id => !ids.includes(id))
        : Array.from(new Set([...prev, ...ids]))
    );
  };

  // Selected company label for combobox
  const selectedCompany = companies.find(c => c.id === formCompanyId);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border px-6 py-4 card-shadow">
        <div className="flex items-center justify-between max-w-[1600px] mx-auto">
          <h1 className="text-xl font-bold text-foreground tracking-tight">Painel Administrativo</h1>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground hidden sm:inline-flex items-center gap-1.5 mr-2">
              <UserIcon className="h-3.5 w-3.5" />
              <span className="uppercase font-semibold">{user?.username}</span>
              <Button variant="ghost" size="icon" className="h-6 w-6 ml-1" onClick={openSelfEdit} title="Editar meu perfil">
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            </span>
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={() => navigate('/users')}>
                <Shield className="h-4 w-4 mr-2" /> Usuários
              </Button>
            )}
            {isAdmin && (
              <>
                <Button variant="outline" size="sm" onClick={() => setCompanyOpen(true)}>
                  <Building2 className="h-4 w-4 mr-2" /> Empresas
                </Button>
                <Button variant="outline" size="sm" onClick={() => setCityOpen(true)}>
                  <MapPin className="h-4 w-4 mr-2" /> Cidades
                </Button>
                <Button variant="outline" size="sm" onClick={() => setTechOpen(true)}>
                  <Users className="h-4 w-4 mr-2" /> Técnicos
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" onClick={openExportDialog}>
              <FileText className="h-4 w-4 mr-2" /> Relatório
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/tv')}>
              <Monitor className="h-4 w-4 mr-2" /> Modo TV
            </Button>
            <Button variant="ghost" size="sm" onClick={() => { logout(); navigate('/login', { replace: true }); }} title="Sair">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto p-6 space-y-6">
        {/* KPIs */}
        <div className="grid grid-cols-3 gap-4">
          <Card className="card-shadow">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-lg bg-blue-500/10 flex items-center justify-center">
                <CalendarDays className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Serviços da semana</p>
                <p className="text-2xl font-bold tabular-nums">{weekServices}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="card-shadow">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-lg bg-amber-500/10 flex items-center justify-center">
                <Clock3 className="h-6 w-6 text-amber-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Pendentes</p>
                <p className="text-2xl font-bold tabular-nums">{pendingServices}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="card-shadow">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">Concluídos</p>
                <p className="text-2xl font-bold tabular-nums">{completedServices}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters + Search + Add */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <Tabs value={filter} onValueChange={(v) => setFilter(v as FilterPeriod)}>
              <TabsList>
                <TabsTrigger value="hoje">Hoje</TabsTrigger>
                <TabsTrigger value="semana">Semana</TabsTrigger>
                <TabsTrigger value="mes">Mês</TabsTrigger>
                <TabsTrigger value="todos">Todos</TabsTrigger>
              </TabsList>
            </Tabs>
            <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
              <TabsList>
                <TabsTrigger value="todos">Todos status</TabsTrigger>
                <TabsTrigger value="Agendado">Agendados</TabsTrigger>
                <TabsTrigger value="Em execução">Em execução</TabsTrigger>
                <TabsTrigger value="Concluído">Concluídos</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="admin-search"
                placeholder="Buscar empresa, cidade, técnico..."
                value={search}
                onChange={e => setSearch(upper(e.target.value))}
                className="pl-9 pr-12 uppercase"
              />
              <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">/</kbd>
            </div>
          </div>
          {isAdmin && (
            <Button onClick={openNewForm}>
              <Plus className="h-4 w-4 mr-2" /> Novo Serviço
            </Button>
          )}
        </div>

        {/* Table */}
        <Card className="card-shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  {['Data', 'Empresa', 'Cidade', 'Serviço', 'Técnico', 'Status', 'Ações'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map(s => {
                  const cls = getRowStatusClass(s);
                  return (
                    <tr key={s.id} className={`${rowStatusClasses[cls]} hover:brightness-95 transition-all`}>
                      <td className="px-4 py-3 text-sm font-semibold tabular-nums">
                        {fmtDate(s.serviceDate)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => openHistory(s.companyName, s.city)}
                          className="text-sm font-semibold text-foreground hover:text-blue-600 hover:underline transition-colors uppercase"
                        >
                          {s.companyName}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-sm uppercase">{s.city}</td>
                      <td className="px-4 py-3 text-sm uppercase">{s.description || '—'}</td>
                      <td className="px-4 py-3 text-sm uppercase">{s.techName || '—'}</td>
                      <td className="px-4 py-3">
                        <span className={statusBadgeClasses[cls]}>
                          {cls === 'atrasado' ? 'ATRASADO' : s.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {isAdmin && s.status !== 'Concluído' && (
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50" onClick={() => handleComplete(s.id)} title="Concluir">
                              <Check className="h-4 w-4" />
                            </Button>
                          )}
                          {isAdmin && (
                            <>
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditForm(s)} title="Editar">
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Select value={s.status} onValueChange={(v) => handleStatusChange(s.id, v as ServiceStatus)}>
                                <SelectTrigger className="h-8 w-[120px] text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="Agendado">Agendado</SelectItem>
                                  <SelectItem value="Em execução">Em execução</SelectItem>
                                  <SelectItem value="Concluído">Concluído</SelectItem>
                                </SelectContent>
                              </Select>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-red-50" onClick={() => setDeleteId(s.id)} title="Excluir">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          {!isAdmin && (
                            <span className="text-xs text-muted-foreground italic px-2">Somente leitura</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                      Nenhum serviço encontrado
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </main>

      {/* Service Form Sheet */}
      <Sheet open={formOpen} onOpenChange={setFormOpen}>
        <SheetContent className="w-[440px] sm:max-w-[440px]">
          <SheetHeader>
            <SheetTitle>{editingService ? 'Editar Serviço' : 'Novo Serviço'}</SheetTitle>
            <SheetDescription>
              {editingService ? 'Atualize os dados do serviço.' : 'Cadastre um novo serviço.'}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Empresa *</label>
              <Popover open={formCompanyPopoverOpen} onOpenChange={setFormCompanyPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={formCompanyPopoverOpen}
                    className="w-full mt-1 justify-between font-normal"
                  >
                    {selectedCompany
                      ? `${selectedCompany.name} — ${selectedCompany.city}`
                      : 'Selecionar empresa...'}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[380px] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Buscar empresa ou cidade..." className="uppercase" />
                    <CommandList>
                      <CommandEmpty>Nenhuma empresa encontrada.</CommandEmpty>
                      <CommandGroup>
                        {sortedCompanies.map(c => (
                          <CommandItem
                            key={c.id}
                            value={`${c.name} ${c.city}`}
                            onSelect={() => {
                              setFormCompanyId(c.id);
                              setFormCompanyPopoverOpen(false);
                            }}
                          >
                            <Check className={`mr-2 h-4 w-4 ${formCompanyId === c.id ? 'opacity-100' : 'opacity-0'}`} />
                            <span className="uppercase">{c.name}</span>
                            <span className="ml-auto text-xs text-muted-foreground uppercase">{c.city}</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Data do Serviço *</label>
              <Input type="date" value={formDate} onChange={e => setFormDate(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Tipo de Serviço</label>
              <Input value={formDesc} onChange={e => setFormDesc(upper(e.target.value))} placeholder="Ex: MANUTENÇÃO, INSTALAÇÃO..." className="mt-1 uppercase" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Técnico Responsável</label>
              <Select value={formTechId || 'none'} onValueChange={v => setFormTechId(v === 'none' ? '' : v)}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Selecionar técnico" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {technicians.map(t => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Status</label>
              <Select value={formStatus} onValueChange={v => setFormStatus(v as ServiceStatus)}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Agendado">Agendado</SelectItem>
                  <SelectItem value="Em execução">Em execução</SelectItem>
                  <SelectItem value="Concluído">Concluído</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleSave} className="w-full mt-4">
              {editingService ? 'Atualizar Serviço' : 'Salvar Serviço'}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza que deseja excluir?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O serviço será removido permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Export Dialog */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Relatório</DialogTitle>
            <DialogDescription>Defina os filtros para o relatório. Deixe em branco para incluir tudo.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">Data inicial</label>
                <Input type="date" value={exportDateFrom} onChange={e => setExportDateFrom(e.target.value)} className="mt-1" />
              </div>
              <div>
                <label className="text-sm font-medium">Data final</label>
                <Input type="date" value={exportDateTo} onChange={e => setExportDateTo(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium">Status</label>
              <Select value={exportStatus} onValueChange={(v) => setExportStatus(v as typeof exportStatus)}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="Agendado">Somente Agendados</SelectItem>
                  <SelectItem value="Em execução">Somente Em Execução</SelectItem>
                  <SelectItem value="Concluído">Somente Concluídos</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">Empresas (deixe vazio para todas)</label>
              <Input
                placeholder="Filtrar empresas..."
                value={exportCompanySearch}
                onChange={e => setExportCompanySearch(upper(e.target.value))}
                className="mt-1 uppercase"
              />
              <div className="mt-2 max-h-[240px] overflow-y-auto rounded-md border border-border">
                {companyGroups.map(group => {
                  const ids = group.items.map(c => c.id);
                  const selectedCount = ids.filter(id => exportCompanyIds.includes(id)).length;
                  const allSelected = selectedCount === ids.length;
                  const someSelected = selectedCount > 0 && !allSelected;
                  const expanded = expandedGroups.includes(group.name) || group.items.length === 1;
                  const isSingle = group.items.length === 1;
                  return (
                    <div key={group.name} className="border-b border-border last:border-b-0">
                      <div className="flex items-center gap-2 px-3 py-2 hover:bg-muted/50 transition-colors">
                        {!isSingle ? (
                          <button
                            type="button"
                            onClick={() => toggleGroup(group.name)}
                            className="p-0.5 rounded hover:bg-muted"
                            aria-label={expanded ? 'Recolher' : 'Expandir'}
                          >
                            <ChevronRight className={`h-4 w-4 transition-transform ${expanded ? 'rotate-90' : ''}`} />
                          </button>
                        ) : (
                          <span className="w-5" />
                        )}
                        <Checkbox
                          checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                          onCheckedChange={() => isSingle ? toggleExportCompany(ids[0]) : toggleGroupSelection(group.items)}
                        />
                        <span className="text-sm font-semibold uppercase flex-1">{group.name}</span>
                        {isSingle && (
                          <span className="text-xs text-muted-foreground uppercase">{group.items[0].city}</span>
                        )}
                        {!isSingle && (
                          <span className="text-xs text-muted-foreground">{group.items.length} cidades</span>
                        )}
                      </div>
                      {!isSingle && expanded && (
                        <div className="bg-muted/30">
                          {group.items.map(c => (
                            <label
                              key={c.id}
                              className="flex items-center gap-2 pl-11 pr-3 py-1.5 hover:bg-muted/60 cursor-pointer transition-colors"
                            >
                              <Checkbox
                                checked={exportCompanyIds.includes(c.id)}
                                onCheckedChange={() => toggleExportCompany(c.id)}
                              />
                              <span className="text-sm uppercase">{c.city}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {companyGroups.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">Nenhuma empresa encontrada</p>
                )}
              </div>
              {exportCompanyIds.length > 0 && (
                <p className="text-xs text-muted-foreground mt-1">{exportCompanyIds.length} empresa(s) selecionada(s)</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExportOpen(false)}>Cancelar</Button>
            <Button onClick={handleExport}>
              <FileText className="h-4 w-4 mr-2" /> Gerar Relatório
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Report Preview Dialog */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-[900px]">
          <DialogHeader>
            <DialogTitle>{previewTitle}</DialogTitle>
            <DialogDescription>
              Gerado em {format(new Date(), 'dd/MM/yyyy HH:mm')} • Total: {previewServices.length} serviço(s)
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted sticky top-0">
                <tr>
                  <th className="text-left p-2 font-semibold">Data</th>
                  <th className="text-left p-2 font-semibold">Empresa</th>
                  <th className="text-left p-2 font-semibold">Cidade</th>
                  <th className="text-left p-2 font-semibold">Serviço</th>
                  <th className="text-left p-2 font-semibold">Técnico</th>
                  <th className="text-left p-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {previewServices.map(s => (
                  <tr key={s.id} className="border-t">
                    <td className="p-2 whitespace-nowrap">{fmtDate(s.serviceDate)}</td>
                    <td className="p-2">{s.companyName}</td>
                    <td className="p-2">{s.city}{s.state ? ` - ${s.state}` : ''}</td>
                    <td className="p-2">{s.description || '—'}</td>
                    <td className="p-2">{s.techName || '—'}</td>
                    <td className="p-2 whitespace-nowrap">{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>Fechar</Button>
            <Button onClick={handleDownloadDocx}>
              <FileText className="h-4 w-4 mr-2" /> Exportar DOC
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Technician Manager Sheet */}
      <Sheet open={techOpen} onOpenChange={setTechOpen}>
        <SheetContent className="w-[440px] sm:max-w-[440px]">
          <SheetHeader>
            <SheetTitle>Gerenciar Técnicos</SheetTitle>
            <SheetDescription>Cadastre e gerencie os técnicos da equipe.</SheetDescription>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            <div className="flex gap-2">
              <Input value={techName} onChange={e => setTechName(upper(e.target.value))} placeholder="Nome" className="flex-1 uppercase" />
              <Button size="sm" onClick={handleSaveTech}>
                {editingTech ? 'Salvar' : <Plus className="h-4 w-4" />}
              </Button>
            </div>
            {editingTech && (
              <Button variant="ghost" size="sm" onClick={() => { setEditingTech(null); setTechName(''); }}>
                Cancelar edição
              </Button>
            )}
            <div className="space-y-2 mt-4 max-h-[calc(100vh-240px)] overflow-y-auto pr-2">
              {technicians.map(t => (
                <div key={t.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div>
                    <p className="text-sm font-semibold uppercase">{t.name}</p>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingTech(t); setTechName(t.name); }}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDeleteTech(t.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              {technicians.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhum técnico cadastrado</p>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Company Manager Sheet */}
      <Sheet open={companyOpen} onOpenChange={setCompanyOpen}>
        <SheetContent className="w-[440px] sm:max-w-[440px]">
          <SheetHeader>
            <SheetTitle>Gerenciar Empresas</SheetTitle>
            <SheetDescription>Cadastre e gerencie as empresas atendidas.</SheetDescription>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            <div className="space-y-2">
              <Input value={compName} onChange={e => setCompName(upper(e.target.value))} placeholder="Nome da empresa" className="uppercase" />
              <Popover open={compCityPopoverOpen} onOpenChange={setCompCityPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
                    {(() => {
                      const sel = cities.find(c => c.id === compCityId);
                      return sel ? `${sel.name}${sel.state ? ' - ' + sel.state : ''}` : 'Selecionar cidade...';
                    })()}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[380px] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Buscar cidade ou estado..." className="uppercase" />
                    <CommandList>
                      <CommandEmpty>
                        Nenhuma cidade encontrada. Cadastre em &quot;Cidades&quot;.
                      </CommandEmpty>
                      <CommandGroup>
                        {sortedCities.map(c => (
                          <CommandItem
                            key={c.id}
                            value={`${c.name} ${c.state}`}
                            onSelect={() => { setCompCityId(c.id); setCompCityPopoverOpen(false); }}
                          >
                            <Check className={`mr-2 h-4 w-4 ${compCityId === c.id ? 'opacity-100' : 'opacity-0'}`} />
                            <span className="uppercase">{c.name}</span>
                            <span className="ml-auto text-xs text-muted-foreground uppercase">{c.state || '—'}</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <div className="flex gap-2 justify-end">
                {editingComp && (
                  <Button variant="ghost" size="sm" onClick={() => { setEditingComp(null); setCompName(''); setCompCityId(''); }}>
                    Cancelar
                  </Button>
                )}
                <Button size="sm" onClick={handleSaveComp}>
                  {editingComp ? 'Salvar' : (<><Plus className="h-4 w-4 mr-1" /> Adicionar</>)}
                </Button>
              </div>
            </div>
            <div className="space-y-2 mt-4 max-h-[calc(100vh-240px)] overflow-y-auto pr-2">
              {sortedCompanies.map(c => (
                <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div>
                    <p className="text-sm font-semibold uppercase">{c.name}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> {c.city}{c.state ? ` - ${c.state}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => openHistory(c.name, c.city)}>
                      <History className="h-3.5 w-3.5 mr-1" /> Histórico
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => {
                      setEditingComp(c);
                      setCompName(c.name);
                      const match = cities.find(ct => ct.name.trim().toUpperCase() === c.city.trim().toUpperCase() && (ct.state || '').trim().toUpperCase() === (c.state || '').trim().toUpperCase());
                      setCompCityId(match?.id || '');
                    }}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDeleteComp(c.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              {companies.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhuma empresa cadastrada</p>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* City Manager Sheet */}
      <Sheet open={cityOpen} onOpenChange={setCityOpen}>
        <SheetContent className="w-[440px] sm:max-w-[440px]">
          <SheetHeader>
            <SheetTitle>Gerenciar Cidades</SheetTitle>
            <SheetDescription>Cadastre cidades com estado. Elas ficam disponíveis ao cadastrar empresas.</SheetDescription>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            <div className="flex gap-2">
              <Input
                value={cityName}
                onChange={e => setCityName(upper(e.target.value))}
                placeholder="Nome da cidade"
                className="flex-1 uppercase"
              />
              <Input
                value={cityState}
                onChange={e => setCityState(upper(e.target.value).slice(0, 2))}
                placeholder="UF"
                maxLength={2}
                className="w-20 uppercase text-center"
              />
              <Button size="sm" onClick={handleSaveCity}>
                {editingCity ? 'Salvar' : <Plus className="h-4 w-4" />}
              </Button>
            </div>
            {editingCity && (
              <Button variant="ghost" size="sm" onClick={() => { setEditingCity(null); setCityName(''); setCityState(''); }}>
                Cancelar edição
              </Button>
            )}
            <div className="space-y-2 mt-4 max-h-[calc(100vh-240px)] overflow-y-auto pr-2">
              {sortedCities.map(c => (
                <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm font-semibold uppercase">{c.name}</p>
                    <span className="text-xs text-muted-foreground uppercase">- {c.state || '—'}</span>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingCity(c); setCityName(c.name); setCityState(c.state || ''); }}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDeleteCity(c.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              {cities.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhuma cidade cadastrada</p>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Company History Sheet */}
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent className="w-[500px] sm:max-w-[500px]">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              {historyCompany?.name}
            </SheetTitle>
            <SheetDescription>{historyCompany?.city} — Histórico completo de serviços</SheetDescription>
          </SheetHeader>
          <div className="mt-6 space-y-3">
            {companyHistory.map(s => (
              <div key={s.id} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                <div className="text-sm font-bold tabular-nums text-muted-foreground min-w-[80px]">
                  {fmtDate(s.serviceDate)}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium uppercase">{s.description || 'Serviço'}</p>
                  <p className="text-xs text-muted-foreground uppercase">
                    {s.techName ? `Técnico: ${s.techName}` : 'Sem técnico definido'}
                  </p>
                </div>
                <span className={`${statusBadgeClasses[getRowStatusClass(s)]} text-[10px]`}>
                  {s.status}
                </span>
              </div>
            ))}
            {companyHistory.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-8">Nenhum serviço registrado para esta empresa</p>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Self profile edit dialog */}
      <Dialog open={selfEditOpen} onOpenChange={setSelfEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar meu perfil</DialogTitle>
            <DialogDescription>Atualize seu nome de exibição e/ou senha.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nome de exibição</Label>
              <Input value={selfUsername} onChange={e => setSelfUsername(upper(e.target.value))} />
            </div>
            <div className="space-y-2">
              <Label>Nova senha (opcional)</Label>
              <Input type="password" value={selfPassword} onChange={e => setSelfPassword(e.target.value)} placeholder="Deixe em branco para não alterar" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelfEditOpen(false)}>Cancelar</Button>
            <Button onClick={handleSelfSave} disabled={selfSaving}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Admin;
