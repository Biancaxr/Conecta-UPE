/** Utilitários de data e texto portados de dist/app.js (mesmo comportamento). */

/** Data local no formato AAAA-MM-DD. */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function today(now: Date = new Date()): string {
  return toIsoDate(now);
}

export function dayOffset(days: number, now: Date = new Date()): string {
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** Datas só com dia são lidas ao meio-dia para não mudarem de dia por fuso horário. */
function parse(value: string): Date {
  return new Date(value.length === 10 ? `${value}T12:00:00` : value);
}

export function dateLabel(value?: string): string {
  return value
    ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).format(parse(value))
    : 'Não informado';
}

export function shortDate(value?: string): string {
  return value ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(parse(value)) : 'Sem data';
}

/** Iniciais do primeiro e do último nome. */
export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .filter((_, index, all) => index === 0 || index === all.length - 1)
    .join('')
    .slice(0, 2);
}

/** Minúsculas e sem acentos, para busca. */
export function normalize(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}
