import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getServices, initializeAsync, subscribe } from '@/lib/storage';
import { Service, FilterPeriod } from '@/types';
import { format, isBefore, startOfDay, isToday, isThisWeek, isThisMonth } from 'date-fns';
import { fmtDate, safeDate } from '@/lib/date-utils';
import { ptBR } from 'date-fns/locale';
import { motion, AnimatePresence } from 'framer-motion';
import { Monitor, CalendarDays, Clock, ArrowLeft } from 'lucide-react';

function getStatusClass(service: Service): string {
  const today = startOfDay(new Date());
  const serviceDate = startOfDay(safeDate(service.serviceDate) ?? new Date(0));

  // Agendado virou atrasado
  if (service.status === 'Agendado' && isBefore(serviceDate, today)) {
    return 'atrasado';
  }

  // Agendado no dia do atendimento
  if (service.status === 'Agendado' && isToday(serviceDate)) {
    return 'agendado';
  }

  // Agendado para datas futuras
  if (service.status === 'Agendado') {
    return 'normal';
  }

  if (service.status === 'Em execução') {
    return 'execucao';
  }

  return 'concluido';
}

function getStatusLabel(service: Service): string {
  const cls = getStatusClass(service);

  if (cls === 'atrasado') return 'ATRASADO';
  if (cls === 'agendado') return 'AGENDADO';
  if (cls === 'normal') return 'AGENDADO';
  if (cls === 'execucao') return 'EM EXECUÇÃO';

  return 'CONCLUÍDO';
}

const rowStatusClasses: Record<string, string> = {
  normal: 'tv-row-normal',
  agendado: 'tv-row-agendado',
  execucao: 'tv-row-execucao',
  concluido: 'tv-row-concluido',
  atrasado: 'tv-row-atrasado',
};

const tvStatusClasses: Record<string, string> = {
  normal: 'tv-status-normal',
  agendado: 'tv-status-agendado',
  execucao: 'tv-status-execucao',
  concluido: 'tv-status-concluido',
  atrasado: 'tv-status-atrasado',
};

type TVFilter = FilterPeriod | 'concluidos';

const filterLabels: Record<TVFilter, string> = {
  hoje: 'HOJE',
  semana: 'SEMANA',
  mes: 'MÊS',
  todos: 'TODOS',
  concluidos: 'CONCLUÍDOS',
};

const TVPanel = () => {
  const navigate = useNavigate();
  const [services, setServices] = useState<Service[]>([]);
  const [clock, setClock] = useState(new Date());
  const [filter, setFilter] = useState<TVFilter>('hoje');
  const [currentPage, setCurrentPage] = useState(0);
  const ROWS_PER_PAGE = 8;

  const loadServices = useCallback(() => {
    let all = getServices();
    if (filter === 'concluidos') {
      all = all.filter(s => s.status === 'Concluído');
      all.sort((a, b) => new Date(a.serviceDate).getTime() - new Date(b.serviceDate).getTime());
    } else {
      all = all.filter(s => s.status !== 'Concluído');
      all = all.filter(s => {
        const d = safeDate(s.serviceDate) ?? new Date(0);
        if (filter === 'hoje') return isToday(d);
        if (filter === 'semana') return isThisWeek(d);
        if (filter === 'mes') return isThisMonth(d);
        return true;
      });
      if (filter === 'hoje') {
        all.sort((a, b) => new Date(a.serviceDate).getTime() - new Date(b.serviceDate).getTime());
      } else {
        const rank: Record<string, number> = { atrasado: 0, execucao: 1, agendado: 2, normal: 3, concluido: 4 };
        all.sort((a, b) => {
          const ra = rank[getStatusClass(a)] ?? 99;
          const rb = rank[getStatusClass(b)] ?? 99;
          if (ra !== rb) return ra - rb;
          return new Date(a.serviceDate).getTime() - new Date(b.serviceDate).getTime();
        });
      }
    }
    setServices(all);
  }, [filter]);

  useEffect(() => {
    initializeAsync().then(loadServices);
    const unsub = subscribe(loadServices);
    const interval = setInterval(loadServices, 10000);
    return () => { clearInterval(interval); unsub(); };
  }, [loadServices]);

  useEffect(() => {
    const interval = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const totalPages = Math.max(1, Math.ceil(services.length / ROWS_PER_PAGE));
  useEffect(() => {
    if (totalPages <= 1) return;
    const interval = setInterval(() => {
      setCurrentPage(prev => (prev + 1) % totalPages);
    }, 10000);
    return () => clearInterval(interval);
  }, [totalPages]);

  useEffect(() => { setCurrentPage(0); }, [filter]);

  const pageServices = services.slice(
    currentPage * ROWS_PER_PAGE,
    (currentPage + 1) * ROWS_PER_PAGE
  );

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.();
        } else {
          document.exitFullscreen?.();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const activeCount = services.filter(s => getStatusClass(s) !== 'concluido').length;
  const delayedCount = services.filter(s => getStatusClass(s) === 'atrasado').length;
  const todayCount = services.filter(s => getStatusClass(s) === 'agendado').length;
  const executionCount = services.filter(s => getStatusClass(s) === 'execucao').length;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="bg-gradient-to-r from-[#081225] via-[#0b1d3a] to-[#081225] px-8 py-5 flex items-center justify-between border-b border-blue-900/40 shadow-lg">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/admin')}
            className="h-10 w-10 rounded-lg bg-primary-foreground/10 hover:bg-primary-foreground/20 flex items-center justify-center transition-colors"
            title="Voltar ao painel administrativo"
          >
            <ArrowLeft className="h-5 w-5 text-primary-foreground" />
          </button>
          <Monitor className="h-8 w-8 text-primary-foreground/70" />
          <div>
            <h1 className="text-2xl font-bold text-primary-foreground tracking-tight">
              PAINEL DE SERVIÇOS
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-6">
          {/* Period filters */}
          <div className="flex items-center gap-1 bg-primary-foreground/10 rounded-lg p-1">
            {(Object.keys(filterLabels) as TVFilter[]).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-4 py-2 rounded-md text-sm font-bold transition-colors ${
                  filter === f
                    ? 'bg-primary-foreground text-primary'
                    : 'text-primary-foreground/70 hover:text-primary-foreground hover:bg-primary-foreground/10'
                }`}
              >
                {filterLabels[f]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-6 text-primary-foreground">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary-foreground/60" />
              {filter === 'hoje' && (
                <>
                  <span className="tv-status-agendado text-lg font-semibold tabular-nums">
                    {activeCount} ativos
                  </span>
                  {executionCount > 0 && (
                    <span className="tv-status-execucao text-sm ml-1">
                      {executionCount} em execução
                    </span>
                  )}
                </>
              )}
              {filter === 'concluidos' && (
                <span className="tv-status-concluido text-lg font-semibold tabular-nums">
                  {services.length} concluídos
                </span>
              )}
              {filter !== 'hoje' && filter !== 'concluidos' && (
                <>
                  <span className="text-lg font-semibold tabular-nums">
                    {activeCount} ativos
                  </span>
                  {executionCount > 0 && (
                    <span className="tv-status-execucao text-sm ml-1">
                      {executionCount} em execução
                    </span>
                  )}
                  {todayCount > 0 && (
                    <span className="tv-status-agendado text-sm ml-1">
                      {todayCount} hoje
                    </span>
                  )}
                  {delayedCount > 0 && (
                    <span className="tv-status-atrasado text-sm ml-1">
                      {delayedCount} atrasados
                    </span>
                  )}
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary-foreground/60" />
              <div className="flex flex-col items-center leading-tight">
                <span className="text-xs font-semibold uppercase text-primary-foreground/70">
                  {format(clock, "EEEE", { locale: ptBR })}
                </span>
                <span className="text-3xl font-bold tabular-nums tracking-tight">
                  {format(clock, 'HH:mm:ss')}
                </span>
                <span className="text-xs font-semibold tabular-nums text-primary-foreground/70">
                  {format(clock, 'dd/MM/yyyy')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 p-6">
        <div className="bg-card rounded-lg card-shadow overflow-hidden h-full">
          <table className="w-full">
            <thead>
              <tr className="border-b-2 border-border">
                {['DATA', 'EMPRESA', 'CIDADE', 'SERVIÇO', 'TÉCNICO', 'STATUS'].map(col => (
                  <th
                    key={col}
                    className="text-left px-6 py-4 text-sm font-bold text-muted-foreground uppercase tracking-wider"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <AnimatePresence mode="popLayout">
                {pageServices.map(service => {
                  const statusCls = getStatusClass(service);
                  return (
                    <motion.tr
                      key={service.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.3, ease: [0.25, 0.1, 0.25, 1] }}
                      className={rowStatusClasses[statusCls]}
                    >
                      <td className="px-6 py-6 text-xl font-bold tabular-nums tracking-tight">
                        {fmtDate(service.serviceDate)}
                      </td>
                      <td className="px-6 py-6 text-xl font-bold uppercase">
                        {service.companyName}
                      </td>
                      <td className="px-6 py-6 text-xl font-semibold">
                        {service.city}{service.state ? ` - ${service.state}` : ''}
                      </td>
                      <td className="px-6 py-6 text-xl">
                        {service.description || '—'}
                      </td>
                      <td className="px-6 py-6 text-xl">
                        {service.techName || '—'}
                      </td>
                      <td className="px-6 py-6">
                        <span className={`${tvStatusClasses[statusCls]} text-base`}>
                          {getStatusLabel(service)}
                        </span>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
              {pageServices.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-20 text-center text-xl text-muted-foreground">
                    Nenhum serviço programado
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex justify-center mt-4 gap-2">
            {Array.from({ length: totalPages }).map((_, i) => (
              <div
                key={i}
                className={`h-2 w-8 rounded-full transition-colors ${
                  i === currentPage ? 'bg-primary' : 'bg-border'
                }`}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default TVPanel;
