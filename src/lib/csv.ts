import { Service } from '@/types';
import { format, parseISO } from 'date-fns';

export function exportServicesCSV(services: Service[]): void {
  const headers = ['Data', 'Empresa', 'Cidade', 'Serviço', 'Técnico', 'Status', 'Criado em'];
  const rows = services.map(s => [
    format(parseISO(s.serviceDate), 'dd/MM/yyyy'),
    s.companyName,
    s.city,
    s.description || '',
    s.techName || '',
    s.status,
    format(parseISO(s.createdAt), 'dd/MM/yyyy HH:mm'),
  ]);

  const csv = [headers, ...rows]
    .map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `servicos-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
