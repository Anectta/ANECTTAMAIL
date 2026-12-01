/**
 * Envio em massa: aviso antes de mandar para muitos destinatários e envio em lotes.
 *
 * - O aviso aparece quando a mensagem passa de N destinatários (configurável; padrão 50).
 * - Em lotes, os destinatários são divididos em mensagens separadas de até X pessoas
 *   (padrão 50), enviadas uma a cada Y segundos (padrão 60). Cada pessoa recebe uma vez só.
 *   O 1º lote sai pelo envio normal (com "Desfazer"); os outros ficam na Caixa de Saída como
 *   envios agendados.
 * - Se o app ficar fechado e vários lotes vencerem juntos, sai um por vez, mantendo o intervalo.
 */
import type { SendingSettings } from '../types/settings';
import { splitRecipientTokens, tokenAddress } from './contactGroups';

export interface MassSendConfig {
  warnEnabled: boolean;
  warnThreshold: number;
  batchSize: number;
  intervalSeconds: number;
}

export const MASS_SEND_DEFAULTS: MassSendConfig = {
  warnEnabled: true,
  warnThreshold: 50,
  batchSize: 50,
  intervalSeconds: 60,
};

export const MASS_SEND_LIMITS = {
  warnThreshold: { min: 2, max: 2000 },
  batchSize: { min: 1, max: 500 },
  intervalSeconds: { min: 10, max: 3600 },
} as const;

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function massSendConfig(sending?: Partial<SendingSettings>): MassSendConfig {
  const d = MASS_SEND_DEFAULTS;
  const l = MASS_SEND_LIMITS;
  return {
    warnEnabled: sending?.massWarnEnabled ?? d.warnEnabled,
    warnThreshold: clampInt(sending?.massWarnThreshold ?? d.warnThreshold, l.warnThreshold.min, l.warnThreshold.max, d.warnThreshold),
    batchSize: clampInt(sending?.massBatchSize ?? d.batchSize, l.batchSize.min, l.batchSize.max, d.batchSize),
    intervalSeconds: clampInt(
      sending?.massBatchIntervalSeconds ?? d.intervalSeconds,
      l.intervalSeconds.min,
      l.intervalSeconds.max,
      d.intervalSeconds
    ),
  };
}

export interface RecipientFields {
  to: string;
  cc: string;
  bcc: string;
}

type Field = keyof RecipientFields;
const FIELDS: Field[] = ['to', 'cc', 'bcc'];

/** Itens de cada campo, sem repetir endereço entre os campos (o primeiro lugar vale). */
function entries(fields: RecipientFields): Array<{ field: Field; token: string; address: string | null }> {
  const seen = new Set<string>();
  const out: Array<{ field: Field; token: string; address: string | null }> = [];
  for (const field of FIELDS) {
    for (const token of splitRecipientTokens(fields[field] || '')) {
      const address = tokenAddress(token);
      if (address) {
        if (seen.has(address)) continue;
        seen.add(address);
      }
      out.push({ field, token, address });
    }
  }
  return out;
}

/** Quantas pessoas recebem a mensagem (sem contar o mesmo endereço duas vezes). */
export function countRecipients(fields: RecipientFields): { to: number; cc: number; bcc: number; total: number } {
  const counts = { to: 0, cc: 0, bcc: 0, total: 0 };
  for (const e of entries(fields)) {
    counts[e.field] += 1;
    counts.total += 1;
  }
  return counts;
}

/**
 * Divide os destinatários em lotes de até `batchSize` pessoas, na ordem Para → Cc → CCO,
 * mantendo cada pessoa no campo em que estava. Cada pessoa aparece em um lote só.
 */
export function planBatches(fields: RecipientFields, batchSize: number): RecipientFields[] {
  const size = Math.max(1, Math.floor(batchSize) || 1);
  const list = entries(fields);
  if (list.length === 0) return [];
  const batches: Array<Record<Field, string[]>> = [];
  for (let i = 0; i < list.length; i += size) {
    const chunk = list.slice(i, i + size);
    const b: Record<Field, string[]> = { to: [], cc: [], bcc: [] };
    for (const e of chunk) b[e.field].push(e.token);
    batches.push(b);
  }
  return batches.map((b) => ({ to: b.to.join(', '), cc: b.cc.join(', '), bcc: b.bcc.join(', ') }));
}

/** Passa os endereços de Para e Cc para CCO (em CCO ninguém vê os endereços dos outros). */
export function moveVisibleIntoBcc(fields: RecipientFields): RecipientFields {
  const visible = [...splitRecipientTokens(fields.to), ...splitRecipientTokens(fields.cc)];
  if (visible.length === 0) return fields;
  return { to: '', cc: '', bcc: [...visible, ...splitRecipientTokens(fields.bcc)].join(', ') };
}

// ---- Lotes agendados (Caixa de Saída)

export interface BatchMeta {
  /** Mesmo id para todos os lotes de uma mensagem. */
  groupId: string;
  /** 1, 2, 3... */
  index: number;
  total: number;
  intervalMs: number;
  /** Saiu do horário normal para respeitar o limite de envio da conta. */
  waitingLimit?: boolean;
}

export interface SchedulableItem {
  id: string;
  scheduledAt: number;
  batch?: BatchMeta;
}

/**
 * Itens agendados que podem sair agora. Envios comuns vencidos saem todos; de cada envio em
 * lotes sai só o lote vencido mais antigo, e os seguintes são reagendados para manter o
 * intervalo (ex.: o app ficou fechado e vários lotes venceram juntos).
 */
export function takeDueScheduled<T extends SchedulableItem>(
  items: T[],
  now: number
): { due: T[]; remaining: T[]; rescheduled: T[] } {
  const due: T[] = [];
  const keep = new Map<string, T>();
  const rescheduled: T[] = [];

  const groups = new Map<string, T[]>();
  for (const item of items) {
    if (!item.batch) {
      if (item.scheduledAt <= now) due.push(item);
      else keep.set(item.id, item);
      continue;
    }
    const list = groups.get(item.batch.groupId) || [];
    list.push(item);
    groups.set(item.batch.groupId, list);
  }

  for (const list of groups.values()) {
    list.sort((a, b) => a.batch!.index - b.batch!.index);
    const first = list[0];
    if (first.scheduledAt > now) {
      list.forEach((i) => keep.set(i.id, i));
      continue;
    }
    due.push(first);
    // Os próximos lotes: nunca antes de "agora + k intervalos"
    list.slice(1).forEach((item, k) => {
      const earliest = now + (k + 1) * item.batch!.intervalMs;
      if (item.scheduledAt < earliest) {
        const moved = { ...item, scheduledAt: earliest };
        rescheduled.push(moved);
        keep.set(item.id, moved);
      } else {
        keep.set(item.id, item);
      }
    });
  }

  const remaining = items.filter((i) => keep.has(i.id)).map((i) => keep.get(i.id)!);
  return { due, remaining, rescheduled };
}

/** Texto do lote na Caixa de Saída: "[Lote 2/5 · 10:42]" ou "[Lote 3/5 · aguarda o limite da conta · sai 03/12 09:15]". */
export function batchLabel(meta: BatchMeta, when: number, now = Date.now()): string {
  const d = new Date(when);
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const whenText =
    d.toDateString() === new Date(now).toDateString()
      ? time
      : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${time}`;
  const lote = meta.total > 1 ? `Lote ${meta.index}/${meta.total} · ` : '';
  return meta.waitingLimit ? `${lote}aguarda o limite da conta · sai ${whenText}` : `${lote || 'Envio '}${whenText}`;
}
