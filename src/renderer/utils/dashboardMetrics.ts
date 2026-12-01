/**
 * Dashboard de Produtividade — cálculos (tudo no computador, sem serviço externo).
 *
 * Conceitos usados:
 * - E-mail ACIONÁVEL: recebido de uma pessoa (triagem "Prioritários"; fora newsletters,
 *   notificações, Lixo eletrônico e mensagens enviadas por você).
 * - RESPOSTA: e-mail enviado por você que responde a um recebido. A ligação é feita pelos
 *   cabeçalhos (In-Reply-To / References); sem eles, pelo assunto e pelo contato.
 * - CONVERSA (thread): assunto normalizado + contato externo.
 */
import type { EmailItem, TaskItem } from '../types/email';
import { getEmailTimestampMs } from './dateSortUtils';
import { classifyEmailTriage } from './triageAndTemplates';
import { addressesIn, normalizeSubject } from './astroAgenda';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Parado há mais de 48 horas = atrasado. */
export const AGING_MS = 48 * HOUR;

export type DashRange = 7 | 30 | 0; // 0 = tudo

const NOT_RECEIVED = new Set(['sent', 'drafts', 'outbox']);
const AUTOMATED_RE =
  /^(no-?reply|donotreply|do-not-reply|mailer-daemon|postmaster|notifications?|alerts?|automated|bounce|system)@/i;

const normId = (id?: string) => (id || '').trim().replace(/^<|>$/g, '').toLowerCase();

export const accountOf = (e: EmailItem, defaultAccountId: string) => e.accountId || defaultAccountId;

export interface DashContext {
  now: number;
  myAddresses: Set<string>;
}

/** Recebido (não é enviado/rascunho/saída nem Lixo eletrônico). */
export const isReceived = (e: EmailItem) => !NOT_RECEIVED.has(e.folder) && e.folder !== 'junk';

/** Recebido de uma pessoa, que pede atenção (fora newsletters e notificações). */
export function isActionable(e: EmailItem, ctx: DashContext): boolean {
  if (!isReceived(e)) return false;
  const from = (e.senderEmail || '').trim().toLowerCase();
  if (!from || ctx.myAddresses.has(from) || AUTOMATED_RE.test(from)) return false;
  const cat = classifyEmailTriage(e);
  if (cat === 'newsletters') return false;
  // A triagem chama de "notificação" também assuntos como "boleto" ou "pedido"; aqui só conta
  // como notificação o que vem de remetente automático (uma pessoa mandando um boleto pede atenção).
  if (cat === 'notifications') return classifyEmailTriage({ ...e, subject: '' }) !== 'notifications';
  return true;
}

// ---------------------------------------------------------------------------
// Respostas e conversas
// ---------------------------------------------------------------------------

export interface ReplyIndex {
  /** id do e-mail recebido → horários das respostas enviadas a ele (crescente). */
  replies: Map<string, number[]>;
  threads: ThreadInfo[];
}

export interface ThreadInfo {
  key: string;
  /** Recebidos do contato nesta conversa (horários, crescente). */
  received: Array<{ id: string; ts: number }>;
  /** Enviados por você ao contato nesta conversa (horários, crescente). */
  sent: number[];
}

/**
 * Liga cada e-mail enviado ao recebido que ele responde e agrupa as conversas.
 * O(n): índices por Message-ID e por "assunto|contato".
 */
export function buildReplyIndex(emails: EmailItem[], ctx: DashContext): ReplyIndex {
  const byMessageId = new Map<string, { id: string; ts: number }>();
  const bySubjectFrom = new Map<string, Array<{ id: string; ts: number }>>();
  const threads = new Map<string, ThreadInfo>();
  const thread = (key: string) => {
    let t = threads.get(key);
    if (!t) {
      t = { key, received: [], sent: [] };
      threads.set(key, t);
    }
    return t;
  };

  for (const e of emails) {
    if (!isReceived(e)) continue;
    const from = (e.senderEmail || '').trim().toLowerCase();
    if (!from || ctx.myAddresses.has(from)) continue;
    const ts = getEmailTimestampMs(e);
    if (!ts) continue;
    const item = { id: e.id, ts };
    const mid = normId(e.messageIdHeader);
    if (mid) byMessageId.set(mid, item);
    const key = `${normalizeSubject(e.subject)}|${from}`;
    const list = bySubjectFrom.get(key);
    if (list) list.push(item);
    else bySubjectFrom.set(key, [item]);
    thread(key).received.push(item);
  }
  for (const list of bySubjectFrom.values()) list.sort((a, b) => a.ts - b.ts);

  const replies = new Map<string, number[]>();
  const addReply = (receivedId: string, ts: number) => {
    const list = replies.get(receivedId);
    if (list) list.push(ts);
    else replies.set(receivedId, [ts]);
  };

  for (const s of emails) {
    if (s.folder !== 'sent') continue;
    const ts = getEmailTimestampMs(s);
    if (!ts) continue;
    const subj = normalizeSubject(s.subject);
    const to = [...new Set(addressesIn(`${s.recipient || ''},${s.cc || ''}`))].filter((a) => !ctx.myAddresses.has(a));
    for (const a of to) {
      const key = `${subj}|${a}`;
      if (threads.has(key)) threads.get(key)!.sent.push(ts);
    }

    // 1) Pelos cabeçalhos: In-Reply-To primeiro, depois o último de References
    let target: { id: string; ts: number } | undefined;
    const direct = byMessageId.get(normId(s.inReplyToHeader));
    if (direct && direct.ts <= ts) target = direct;
    if (!target && s.referencesHeader?.length) {
      for (let i = s.referencesHeader.length - 1; i >= 0 && !target; i--) {
        const r = byMessageId.get(normId(s.referencesHeader[i]));
        if (r && r.ts <= ts) target = r;
      }
    }
    // 2) Sem cabeçalho: o último recebido do contato, no mesmo assunto, antes do envio
    if (!target) {
      for (const a of to) {
        const list = bySubjectFrom.get(`${subj}|${a}`);
        if (!list) continue;
        for (let i = list.length - 1; i >= 0; i--) {
          if (list[i].ts <= ts) {
            if (!target || list[i].ts > target.ts) target = list[i];
            break;
          }
        }
      }
    }
    if (target) addReply(target.id, ts);
  }
  for (const list of replies.values()) list.sort((a, b) => a - b);
  for (const t of threads.values()) {
    t.received.sort((a, b) => a.ts - b.ts);
    t.sent.sort((a, b) => a - b);
  }
  return { replies, threads: [...threads.values()] };
}

// ---------------------------------------------------------------------------
// Indicadores de um período
// ---------------------------------------------------------------------------

export interface PeriodMetrics {
  received: number;
  sent: number;
  /** Não lidos na Caixa de Entrada, entre os recebidos no período. */
  unreadReceived: number;
  /** Tempo médio até a primeira resposta (ms); null sem respostas no período. */
  slaAvgMs: number | null;
  slaSamples: number;
  /** Conversas respondidas no período. */
  repliedThreads: number;
  /** Resolvidas com uma única resposta e sem nova mensagem do contato depois. */
  fcrThreads: number;
  fcrPct: number | null;
  /** Conversas respondidas em que o contato escreveu de novo depois da sua resposta. */
  reopenedThreads: number;
  reopenPct: number | null;
  actionable: number;
  resolvedIds: string[];
  waitingIds: string[];
  overdueIds: string[];
  resolutionPct: number | null;
  /** Entradas (acionáveis recebidos) − saídas (respondidos ou tirados da Caixa) no período. */
  backlog: number;
  tasksDone: number;
}

export function periodWindow(range: DashRange, now: number, offset = 0): { from: number; to: number } {
  if (range === 0) return { from: 0, to: now };
  const len = range * DAY;
  return { from: now - len * (offset + 1), to: now - len * offset };
}

export function computePeriod(
  emails: EmailItem[],
  tasks: TaskItem[],
  index: ReplyIndex,
  win: { from: number; to: number },
  ctx: DashContext
): PeriodMetrics {
  const inWin = (ts: number) => ts >= win.from && ts <= win.to;
  let received = 0;
  let sent = 0;
  let unreadReceived = 0;
  let slaTotal = 0;
  let slaSamples = 0;
  const resolvedIds: string[] = [];
  const waitingIds: string[] = [];
  const overdueIds: string[] = [];
  let actionable = 0;
  let exits = 0;

  for (const e of emails) {
    const ts = getEmailTimestampMs(e);
    if (e.folder === 'sent') {
      if (inWin(ts)) sent++;
      continue;
    }
    if (!isReceived(e)) continue;
    const isAct = isActionable(e, ctx);
    const replyTimes = isAct ? index.replies.get(e.id) : undefined;
    const firstReply = replyTimes?.[0];
    // Saída por resposta enviada no período (mesmo que o e-mail seja de antes)
    if (isAct && firstReply !== undefined && inWin(firstReply)) exits++;
    if (!inWin(ts)) continue;

    received++;
    if (e.folder === 'inbox' && !e.isRead) unreadReceived++;
    if (!isAct) continue;
    actionable++;

    if (firstReply !== undefined && firstReply >= ts) {
      slaTotal += firstReply - ts;
      slaSamples++;
    }
    const outOfInbox = e.folder !== 'inbox' && e.folder !== 'snooze';
    if (firstReply !== undefined || outOfInbox) {
      resolvedIds.push(e.id);
      if (firstReply === undefined) exits++; // arquivado/excluído/movido sem resposta
    } else if (ctx.now - ts > AGING_MS) {
      overdueIds.push(e.id);
    } else {
      waitingIds.push(e.id);
    }
  }

  // Conversas respondidas no período (FCR e reabertura)
  let repliedThreads = 0;
  let fcrThreads = 0;
  let reopenedThreads = 0;
  for (const t of index.threads) {
    if (t.received.length === 0 || t.sent.length === 0) continue;
    const firstIn = t.received[0].ts;
    const repliesAfter = t.sent.filter((s) => s >= firstIn);
    if (repliesAfter.length === 0 || !inWin(repliesAfter[0])) continue;
    repliedThreads++;
    const reopened = t.received.some((r) => r.ts > repliesAfter[0]);
    if (reopened) reopenedThreads++;
    if (repliesAfter.length === 1 && !reopened) fcrThreads++;
  }

  const tasksDone = tasks.filter((t) => {
    if (t.status !== 'done') return false;
    const at = Date.parse(t.completedAt || '');
    return Number.isFinite(at) ? inWin(at) : win.from === 0;
  }).length;

  const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
  return {
    received,
    sent,
    unreadReceived,
    slaAvgMs: slaSamples > 0 ? slaTotal / slaSamples : null,
    slaSamples,
    repliedThreads,
    fcrThreads,
    fcrPct: pct(fcrThreads, repliedThreads),
    reopenedThreads,
    reopenPct: pct(reopenedThreads, repliedThreads),
    actionable,
    resolvedIds,
    waitingIds,
    overdueIds,
    resolutionPct: pct(resolvedIds.length, actionable),
    backlog: actionable - exits,
    tasksDone,
  };
}

/** Variação percentual em relação ao período anterior (null quando não dá para comparar). */
export function trendPct(cur: number | null, prev: number | null): number | null {
  if (cur === null || prev === null || prev === 0) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

// ---------------------------------------------------------------------------
// Tópicos e tom (classificação por palavras-chave, no computador)
// ---------------------------------------------------------------------------

export const TOPICS = [
  { id: 'cotacoes', label: 'Cotações', re: /cota[çc][aã]o|cota[çc][õo]es|or[çc]amento|proposta comercial|pedido de pre[çc]o|tabela de pre[çc]o|\brfq\b/i },
  { id: 'financeiro', label: 'Financeiro / Cobrança', re: /boleto|fatura|nota fiscal|\bnf-?e\b|\bnfs-?e\b|pagamento|cobran[çc]a|vencimento|reembolso|duplicata|\bpix\b|comprovante/i },
  { id: 'suporte', label: 'Suporte / Atendimento', re: /suporte|chamado|ticket|protocolo|problema|\berro\b|falha|n[aã]o funciona|reclama[çc][aã]o|atendimento|d[uú]vida|ajuda/i },
  { id: 'pedidos', label: 'Pedidos / Entregas', re: /pedido|entrega|rastreio|rastreamento|frete|ordem de compra|\bo\.?c\.?\s*\d/i },
] as const;
export type TopicId = (typeof TOPICS)[number]['id'];

const URGENT_RE =
  /urgente|urg[êe]ncia|imediat[oa]|imediatamente|cr[ií]tic[oa]|o quanto antes|\basap\b|reclama[çc][aã]o|insatisfeit|absurdo|inaceit[aá]vel|procon|cancelar (o )?contrato|advogad|processo judicial|descaso|!!/i;

const textOf = (e: EmailItem) => `${e.subject || ''} ${e.snippet || ''}`;

export function topicOf(e: EmailItem): TopicId | null {
  const text = textOf(e);
  for (const t of TOPICS) if (t.re.test(text)) return t.id;
  return null;
}

export function isUrgent(e: EmailItem): boolean {
  return e.priority === 'high' || URGENT_RE.test(textOf(e));
}

export interface TopicStats {
  total: number;
  topics: Array<{ id: TopicId; label: string; count: number; pct: number; ids: string[] }>;
  urgentIds: string[];
}

/** Tópicos dos e-mails acionáveis recebidos no período e os de tom urgente/insatisfeito. */
export function computeTopics(emails: EmailItem[], win: { from: number; to: number }, ctx: DashContext): TopicStats {
  const buckets = new Map<TopicId, string[]>();
  const urgentIds: string[] = [];
  let total = 0;
  for (const e of emails) {
    const ts = getEmailTimestampMs(e);
    if (ts < win.from || ts > win.to || !isActionable(e, ctx)) continue;
    total++;
    const t = topicOf(e);
    if (t) {
      const list = buckets.get(t);
      if (list) list.push(e.id);
      else buckets.set(t, [e.id]);
    }
    if (isUrgent(e)) urgentIds.push(e.id);
  }
  const topics = TOPICS.map((t) => {
    const ids = buckets.get(t.id) || [];
    return { id: t.id, label: t.label, count: ids.length, pct: total > 0 ? Math.round((ids.length / total) * 100) : 0, ids };
  });
  return { total, topics, urgentIds };
}

// ---------------------------------------------------------------------------
// Horários de pico (mapa de calor)
// ---------------------------------------------------------------------------

export const HEAT_DAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;
export const HEAT_BANDS = [
  { label: '<08h', from: 0, to: 8 },
  { label: '08h', from: 8, to: 10 },
  { label: '10h', from: 10, to: 12 },
  { label: '12h', from: 12, to: 14 },
  { label: '14h', from: 14, to: 16 },
  { label: '16h', from: 16, to: 18 },
  { label: '18h+', from: 18, to: 24 },
] as const;

/** Recebidos por dia da semana (Seg..Dom) × faixa de horário. */
export function computeHeatmap(emails: EmailItem[], win: { from: number; to: number }): { grid: number[][]; max: number } {
  const grid = HEAT_DAYS.map(() => HEAT_BANDS.map(() => 0));
  let max = 0;
  for (const e of emails) {
    if (!isReceived(e)) continue;
    const ts = getEmailTimestampMs(e);
    if (!ts || ts < win.from || ts > win.to) continue;
    const d = new Date(ts);
    const row = (d.getDay() + 6) % 7; // segunda = 0
    const h = d.getHours();
    const col = HEAT_BANDS.findIndex((b) => h >= b.from && h < b.to);
    if (col < 0) continue;
    grid[row][col] += 1;
    if (grid[row][col] > max) max = grid[row][col];
  }
  return { grid, max };
}

// ---------------------------------------------------------------------------
// Remetentes mais frequentes (agrupando o mesmo contato)
// ---------------------------------------------------------------------------

export interface SenderGroup {
  name: string;
  /** Endereço principal (o que mais mandou). */
  email: string;
  addresses: string[];
  avatar?: string;
  count: number;
  ids: string[];
}

const nameKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * Agrupa pelo endereço e junta os endereços diferentes com o mesmo nome (ex.: "Jhonata Oliveira"
 * escrevendo de dois e-mails). Nomes que são só o endereço não juntam nada.
 */
export function topSenders(emails: EmailItem[], win: { from: number; to: number }, limit = 8): SenderGroup[] {
  const byAddr = new Map<string, { name: string; avatar?: string; ids: string[] }>();
  for (const e of emails) {
    if (!isReceived(e)) continue;
    const ts = getEmailTimestampMs(e);
    if (ts < win.from || ts > win.to) continue;
    const addr = (e.senderEmail || '').trim().toLowerCase();
    if (!addr) continue;
    const g = byAddr.get(addr);
    if (g) {
      g.ids.push(e.id);
      if (!g.avatar && e.avatar) g.avatar = e.avatar;
    } else {
      byAddr.set(addr, { name: (e.sender || '').trim(), avatar: e.avatar, ids: [e.id] });
    }
  }
  const groups = new Map<string, SenderGroup>();
  for (const [addr, g] of byAddr) {
    const nk = g.name && !g.name.includes('@') && nameKey(g.name).length >= 3 ? `n:${nameKey(g.name)}` : `a:${addr}`;
    const cur = groups.get(nk);
    if (!cur) {
      groups.set(nk, { name: g.name || addr.split('@')[0], email: addr, addresses: [addr], avatar: g.avatar, count: g.ids.length, ids: [...g.ids] });
      continue;
    }
    // O endereço que mais mandou vira o principal
    const curTop = byAddr.get(cur.email)?.ids.length || 0;
    if (g.ids.length > curTop) cur.email = addr;
    cur.addresses.push(addr);
    cur.count += g.ids.length;
    cur.ids.push(...g.ids);
    if (!cur.avatar && g.avatar) cur.avatar = g.avatar;
  }
  return [...groups.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

// ---------------------------------------------------------------------------
// Saúde da Caixa
// ---------------------------------------------------------------------------

export function healthScore(p: {
  unreadInbox: number;
  inboxTotal: number;
  overdue: number;
  taskRate: number;
  offlineQueue: number;
}): { score: number; reason: string } {
  const readRate = p.inboxTotal > 0 ? ((p.inboxTotal - p.unreadInbox) / p.inboxTotal) * 100 : 100;
  const overduePenalty = Math.min(20, p.overdue);
  const score = Math.max(
    0,
    Math.min(100, Math.round(readRate * 0.6 + p.taskRate * 0.3 + (p.offlineQueue === 0 ? 10 : 0) - overduePenalty))
  );
  let reason = 'Caixa em dia';
  if (score < 80) {
    if (readRate < 70) reason = 'Alto volume acumulado';
    else if (p.overdue > 0) reason = `${p.overdue} parado(s) > 48h`;
    else if (p.taskRate < 50) reason = 'Tarefas pendentes';
    else if (p.offlineQueue > 0) reason = 'Envios na fila';
    else reason = 'Atenção à caixa';
  }
  return { score, reason };
}

/** "2h 15m", "45m", "3d 4h". */
export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.round(ms / 60_000));
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d}d${h ? ` ${h}h` : ''}`;
  if (h > 0) return `${h}h${m ? ` ${m}m` : ''}`;
  return `${m}m`;
}
