export type ServiceStatus = 'Agendado' | 'Em execução' | 'Concluído';

export type FilterPeriod = 'hoje' | 'semana' | 'mes' | 'todos';

export interface Technician {
  id: string;
  name: string;
}

export interface Company {
  id: string;
  name: string;
  city: string;
  state: string;
}

export interface City {
  id: string;
  name: string;
  state: string;
}

export interface Service {
  id: string;
  companyName: string;
  city: string;
  state: string;
  serviceDate: string;
  description: string;
  techId: string;
  techName: string;
  status: ServiceStatus;
  createdAt: string;
  updatedAt: string;
}
