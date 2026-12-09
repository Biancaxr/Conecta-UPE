import type { Person } from '@/data/schema';
import { toIsoDate } from './dates';
import type { CalendarItem } from './calendar';

/**
 * CSV separado por ponto e vírgula (padrão do Excel em pt-BR).
 * Valores que começam com = + - @ recebem apóstrofo para evitar injeção de fórmulas.
 */
export function toCsv(rows: unknown[][]): string {
  return rows
    .map((row) =>
      row
        .map((value) => {
          let s = String(value ?? '');
          if (/^[\s]*[=+\-@]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        })
        .join(';'),
    )
    .join('\r\n');
}

/** Linhas do arquivo de contatos da Comunidade (mesmas colunas de `exportPeople`). */
export function peopleCsvRows(people: Person[]): unknown[][] {
  return [
    ['Nome', 'Vínculo', 'Etapa', 'Curso / setor', 'Período', 'E-mail institucional', 'E-mail pessoal', 'Telefone', 'Nascimento', 'Ingresso', 'Situação profissional', 'Receber comunicações'],
    ...people.map((p) => [p.name, p.type, p.stage, p.course, p.period, p.email, p.personal, p.phone, p.birthday, p.joined, p.employment, p.consent ? 'Sim' : 'Não']),
  ];
}

function escapeIcs(value: unknown): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Quebra linhas acima de 75 bytes, como exige a RFC 5545. */
function fold(line: string): string {
  const out: string[] = [];
  let chunk = '';
  let bytes = 0;
  const encoder = new TextEncoder();
  for (const c of line) {
    const size = encoder.encode(c).length;
    if (bytes + size > 75) {
      out.push(chunk);
      chunk = ' ';
      bytes = 1;
    }
    chunk += c;
    bytes += size;
  }
  out.push(chunk);
  return out.join('\r\n');
}

/** Arquivo .ics com as atividades informadas (mesmo formato de `calendarICS`). */
export function toIcs(items: CalendarItem[], now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UPE Conecta//Calendario academico//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of items) {
    lines.push('BEGIN:VEVENT', `UID:${e.key.replace(/[^a-zA-Z0-9:._-]/g, '')}@upe-conecta`, 'DTSTAMP:' + stamp);
    const date = e.date.replaceAll('-', '');
    if (e.time) {
      lines.push('DTSTART:' + date + 'T' + e.time.replace(':', '') + '00');
      if (e.endTime) lines.push('DTEND:' + date + 'T' + e.endTime.replace(':', '') + '00');
    } else {
      const next = new Date(e.date + 'T12:00:00');
      next.setDate(next.getDate() + 1);
      lines.push('DTSTART;VALUE=DATE:' + date, 'DTEND;VALUE=DATE:' + toIsoDate(next).replaceAll('-', ''));
    }
    lines.push('SUMMARY:' + escapeIcs(e.title), 'DESCRIPTION:' + escapeIcs([e.category, e.detail, e.description].filter(Boolean).join('\n')));
    if (e.location) lines.push('LOCATION:' + escapeIcs(e.location));
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
