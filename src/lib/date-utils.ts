import { format, parseISO, isValid } from 'date-fns';

/** Parses an ISO/date string safely. Returns null when invalid or empty. */
export function safeDate(value?: string | null): Date | null {
  if (!value) return null;
  const d = typeof value === 'string' && value.length <= 10 && value.includes('-')
    ? parseISO(value)
    : new Date(value);
  return isValid(d) ? d : null;
}

/** Formats a date string safely, returning a dash when the value is invalid. */
export function fmtDate(value?: string | null, pattern = 'dd/MM/yyyy'): string {
  const d = safeDate(value);
  return d ? format(d, pattern) : '—';
}
