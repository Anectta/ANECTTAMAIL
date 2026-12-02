import { EmailItem } from '@/types/email';

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  fev: 1,
  mar: 2,
  abr: 3,
  mai: 4,
  jun: 5,
  jul: 6,
  ago: 7,
  set: 8,
  out: 9,
  nov: 10,
  dez: 11,
};

const pad2 = (n: number): string => String(n).padStart(2, '0');

/**
 * Converte string de data (ISO, RFC 2822 ou legado pt-BR dd/mm/aaaa) em Date válido.
 * Trata dd/mm/aaaa antes de `new Date()` para evitar inversão mês/dia no parser JS.
 */
function parseDateValue(raw?: string, fallbackTimeStr?: string): Date | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    const day = parseInt(brMatch[1], 10);
    const month = parseInt(brMatch[2], 10);
    const year = parseInt(brMatch[3], 10);
    let hours = 12;
    let minutes = 0;
    const timeMatch = (fallbackTimeStr || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (timeMatch) {
      const parsedH = parseInt(timeMatch[1], 10);
      const parsedM = parseInt(timeMatch[2], 10);
      if (parsedH >= 0 && parsedH <= 23 && parsedM >= 0 && parsedM <= 59) {
        hours = parsedH;
        minutes = parsedM;
      }
    }
    const d = new Date(year, month - 1, day, hours, minutes, 0, 0);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return d;
    }
    return null;
  }

  const d = new Date(trimmed);
  if (!isNaN(d.getTime()) && d.getTime() > 0) return d;
  return null;
}

/**
 * Converte qualquer representação de data/hora de um EmailItem
 * em um timestamp em milissegundos para ordenação cronológica precisa.
 */
export function getEmailTimestampMs(email: EmailItem): number {
  // 1. Prioridade máxima: dateStr (ISO ou legado dd/mm/aaaa)
  const parsed = parseDateValue(email.dateStr, email.timestamp);
  if (parsed) return parsed.getTime();

  const rawTimestamp = (email.timestamp || '').trim();

  // 2. Formato hora do dia "HH:mm" (e.g. "11:18", "07:18", "01:22")
  const timeMatch = rawTimestamp.match(/^(\d{1,2}):(\d{2})$/);
  if (timeMatch) {
    const h = parseInt(timeMatch[1], 10);
    const m = parseInt(timeMatch[2], 10);
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);

    if (email.period === 'yesterday') {
      d.setDate(d.getDate() - 1);
    } else if (email.period === 'last_week') {
      d.setDate(d.getDate() - 5);
    } else if (email.period === 'older') {
      d.setDate(d.getDate() - 30);
    }
    return d.getTime();
  }

  // 3. Formato com data curta (e.g. "qui 05/11", "05/11", "12/11")
  const slashMatch = rawTimestamp.match(/(\d{1,2})\/(\d{1,2})/);
  if (slashMatch) {
    const day = parseInt(slashMatch[1], 10);
    const month = parseInt(slashMatch[2], 10) - 1;
    const now = new Date();
    return new Date(now.getFullYear(), month, day, 12, 0, 0, 0).getTime();
  }

  // 4. Formato com dia e mês textual (e.g. "12 nov", "05 out")
  const textMonthMatch = rawTimestamp.toLowerCase().match(/(\d{1,2})\s+(?:de\s+)?([a-z]{3})/);
  if (textMonthMatch) {
    const day = parseInt(textMonthMatch[1], 10);
    const monthStr = textMonthMatch[2];
    const month = MONTH_MAP[monthStr] ?? 0;
    const now = new Date();
    return new Date(now.getFullYear(), month, day, 12, 0, 0, 0).getTime();
  }

  // 5. Fallback baseado no período do e-mail
  const now = Date.now();
  if (email.period === 'today') return now;
  if (email.period === 'yesterday') return now - 86400000;
  if (email.period === 'last_week') return now - 86400000 * 5;
  return now - 86400000 * 30;
}


/**
 * Rótulo compacto de data/hora:
 * - Hoje: "Hoje 12:09"
 * - Ontem: "Ontem 14:33"
 * - Mesmo ano: "02/12 12:09"
 * - Outros anos: "02/12/2025 12:09"
 */
export function formatReceivedLabel(
  email: EmailItem,
  source: 'received' | 'sent' = 'received',
  nowRef?: Date
): string {
  const fallback = email.timestamp || '';
  const candidates =
    source === 'sent'
      ? [email.dateStr, email.receivedDateStr]
      : [email.receivedDateStr, email.dateStr];

  let d: Date | null = null;
  for (const cand of candidates) {
    d = parseDateValue(cand, email.timestamp);
    if (d) break;
  }
  if (!d) return fallback;

  const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const now = nowRef ?? new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const DAY = 24 * 60 * 60 * 1000;
  const ms = d.getTime();

  if (ms >= todayStart && ms < todayStart + DAY) return `Hoje ${time}`;
  if (ms >= todayStart - DAY && ms < todayStart) return `Ontem ${time}`;

  const ddmm = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`;
  if (d.getFullYear() === now.getFullYear()) return `${ddmm} ${time}`;
  return `${ddmm}/${d.getFullYear()} ${time}`;
}
