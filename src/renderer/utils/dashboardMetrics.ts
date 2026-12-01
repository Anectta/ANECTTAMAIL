/**
 * Dashboard de Produtividade — cálculos (tudo no computador, sem servidor e sem IA).
 *
 * Segue o "Anexo Técnico: Regras de Backend, Regex e Lógica de Dados":
 * - Ruído (1): newsletter = List-Unsubscribe ou remetente newsletter@/marketing@/news@;
 *   notificação = remetente noreply@/no-reply@/nao-responda@/notificacao@ — exceto os portais
 *   de compras (SAP Ariba, REDESC), que sempre contam como cliente.
 * - Conversa (2): agrupada pelos cabeçalhos RFC 5322 (Message-ID, In-Reply-To, References);
 *   sem cabeçalho, pelo assunto + contato (dentro de 30 dias).
 * - SLA (2): 1ª resposta da equipe − 1º e-mail do cliente na conversa, contando só o horário
 *   comercial configurado.
 * - FCR (2): uma única resposta da equipe e nenhuma réplica do cliente em 72h.
 * - Backlog (2): conversas acionáveis recebidas − conversas resolvidas no período.
 * - Saúde da Caixa (5): 100 − atrasos (2/conversa, máx. 40) − não lidos (1 a cada 500, máx. 30)
 *   − tarefas vencidas (3/tarefa, máx. 30).
 */
import type { EmailItem, TaskItem } from '../types/email';
import { getEmailTimestampMs } from './dateSortUtils';
import { addressesIn, normalizeSubject } from './astroAgenda';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Parado há mais de 48 horas = atrasado. */
export const AGING_MS = 48 * HOUR;
/** FCR: espera 72h sem réplica do cliente para considerar resolvido no 1º contato. */
export const FCR_WAIT_MS = 72 * HOUR;
/** Ping-pong: mais de 6 mensagens na mesma conversa dentro de 7 dias. */
export const PING_PONG_MSGS = 6;
const PING_PONG_WINDOW = 7 * DAY;
/** Sem cabeçalho, mensagens com o mesmo assunto e contato só se juntam até 30 dias de distância. */
const SUBJECT_JOIN_MS = 30 * DAY;

export type DashRange = 7 | 30 | 0; // 0 = tudo

const NOT_RECEIVED = new Set(['sent', 'drafts', 'outbox']);
const normId = (id?: string) => (id || '').trim().replace(/^<|>$/g, '').toLowerCase();

export const accountOf = (e: EmailItem, defaultAccountId: string) => e.accountId || defaultAccountId;

export interface DashContext {
  now: number;
  myAddresses: Set<string>;
}

// ---------------------------------------------------------------------------
// 1. Ruído (regex do anexo)
// ---------------------------------------------------------------------------

/** Portais de compras B2B (whitelist comercial): SAP Ariba e REDESC. */
export const isPortalSender = (from: string) => /@ansmtp\.ariba\.com|redesc/i.test(from || '');
const NEWSLETTER_SENDER_RE = /(newsletter|marketing|news)@/i;
// Além da lista do anexo, devoluções do servidor (mailer-daemon/postmaster) nunca são de pessoas.
const NOTIFICATION_SENDER_RE = /(noreply|no-reply|nao-responda|notificacao|mailer-daemon|postmaster)@/i;

export type NoiseKind = 'priority' | 'newsletters' | 'notifications';

export function noiseKind(e: EmailItem): NoiseKind {
  const from = (e.senderEmail || '').trim().toLowerCase();
  if (isPortalSender(from)) return 'priority';
  if (e.listUnsubscribe || NEWSLETTER_SENDER_RE.test(from)) return 'newsletters';
  if (NOTIFICATION_SENDER_RE.test(from)) return 'notifications';
  return 'priority';
}

/** Recebido (não é enviado/rascunho/saída nem Lixo eletrônico). */
export const isReceived = (e: EmailItem) => !NOT_RECEIVED.has(e.folder) && e.folder !== 'junk';

/** Recebido de uma pessoa (ou portal de compras), que pede atenção. */
export function isActionable(e: EmailItem, ctx: DashContext): boolean {
  if (!isReceived(e)) return false;
  const from = (e.senderEmail || '').trim().toLowerCase();
  if (!from || ctx.myAddresses.has(from)) return false;
  return noiseKind(e) === 'priority';
}

// ---------------------------------------------------------------------------
// Horário comercial
// ---------------------------------------------------------------------------

export interface BusinessHours {
  /** Dias da semana (0 = domingo … 6 = sábado). */
  days: number[];
  /** Hora de início e de fim (0–24). */
  start: number;
  end: number;
}
export const DEFAULT_BUSINESS_HOURS: BusinessHours = { days: [1, 2, 3, 4, 5], start: 8, end: 18 };

/** Tempo entre duas datas contando só o horário comercial. */
export function businessMs(from: number, to: number, bh: BusinessHours): number {
  if (!(to > from) || bh.end <= bh.start || bh.days.length === 0) return 0;
  let total = 0;
  const day = new Date(from);
  day.setHours(0, 0, 0, 0);
  for (let i = 0; i < 800 && day.getTime() < to; i++) {
    if (bh.days.includes(day.getDay())) {
      const open = new Date(day);
      open.setHours(bh.start, 0, 0, 0);
      const close = new Date(day);
      if (bh.end >= 24) close.setHours(23, 59, 59, 999);
      else close.setHours(bh.end, 0, 0, 0);
      const a = Math.max(from, open.getTime());
      const b = Math.min(to, close.getTime());
      if (b > a) total += b - a;
    }
    day.setDate(day.getDate() + 1);
  }
  return total;
}

// ---------------------------------------------------------------------------
// 2. Conversas (thread_id pelos cabeçalhos)
// ---------------------------------------------------------------------------

export interface ThreadMsg {
  id: string;
  ts: number;
  /** 'in' = recebido do cliente; 'out' = enviado pela equipe. */
  dir: 'in' | 'out';
  email: EmailItem;
}

export interface Thread {
  id: string;
  msgs: ThreadMsg[];
  accountId: string;
  /** 1º e-mail do cliente na conversa. */
  firstIn?: ThreadMsg;
  /** O 1º e-mail do cliente pede atenção (não é ruído). */
  actionable: boolean;
  /** A conversa começou por um e-mail do cliente (não por você). */
  startedByClient: boolean;
}

/** Agrupa e-mails recebidos e enviados em conversas (union-find pelos cabeçalhos). */
export function buildThreads(emails: EmailItem[], ctx: DashContext, defaultAccountId: string): Thread[] {
  const nodes: ThreadMsg[] = [];
  for (const e of emails) {
    const out = e.folder === 'sent';
    if (!out && !isReceived(e)) continue;
    const ts = getEmailTimestampMs(e);
    if (!ts) continue;
    const from = (e.senderEmail || '').trim().toLowerCase();
    nodes.push({ id: e.id, ts, dir: out || ctx.myAddresses.has(from) ? 'out' : 'in', email: e });
  }
  const parent = nodes.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const byMsgId = new Map<string, number>();
  nodes.forEach((n, i) => {
    const mid = normId(n.email.messageIdHeader);
    if (!mid) return;
    const prev = byMsgId.get(mid);
    if (prev === undefined) byMsgId.set(mid, i);
    else union(prev, i); // a mesma mensagem em duas contas
  });

  // Sem ligação por cabeçalho: assunto + contato (+ conta), até 30 dias entre mensagens
  const fallback = new Map<string, number[]>();
  nodes.forEach((n, i) => {
    const refs = [normId(n.email.inReplyToHeader), ...(n.email.referencesHeader || []).map(normId)].filter(Boolean);
    let linked = false;
    for (const r of refs) {
      const j = byMsgId.get(r);
      if (j !== undefined) {
        union(i, j);
        linked = true;
      }
    }
    if (linked) return;
    const subj = normalizeSubject(n.email.subject);
    if (!subj) return;
    const acc = accountOf(n.email, defaultAccountId);
    const counterparts =
      n.dir === 'in'
        ? [(n.email.senderEmail || '').trim().toLowerCase()]
        : addressesIn(`${n.email.recipient || ''},${n.email.cc || ''}`).filter((a) => !ctx.myAddresses.has(a));
    for (const c of counterparts) {
      if (!c) continue;
      const key = `${acc}|${subj}|${c}`;
      const list = fallback.get(key);
      if (list) list.push(i);
      else fallback.set(key, [i]);
    }
  });
  for (const list of fallback.values()) {
    list.sort((a, b) => nodes[a].ts - nodes[b].ts);
    for (let k = 1; k < list.length; k++) {
      if (nodes[list[k]].ts - nodes[list[k - 1]].ts <= SUBJECT_JOIN_MS) union(list[k - 1], list[k]);
    }
  }

  const groups = new Map<number, ThreadMsg[]>();
  nodes.forEach((n, i) => {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(n);
    else groups.set(r, [n]);
  });

  const threads: Thread[] = [];
  for (const raw of groups.values()) {
    // A mesma mensagem baixada em duas contas conta uma vez só
    const seen = new Set<string>();
    const msgs = raw
      .sort((a, b) => a.ts - b.ts)
      .filter((m) => {
        const key = normId(m.email.messageIdHeader) || `id:${m.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    const firstIn = msgs.find((m) => m.dir === 'in');
    threads.push({
      id: msgs[0].id,
      msgs,
      accountId: accountOf(msgs[0].email, defaultAccountId),
      firstIn,
      actionable: Boolean(firstIn && isActionable(firstIn.email, ctx)),
      startedByClient: msgs[0].dir === 'in',
    });
  }
  return threads;
}

/** 1ª mensagem da equipe depois do 1º e-mail do cliente. */
export const firstReplyOf = (t: Thread) => (t.firstIn ? t.msgs.find((m) => m.dir === 'out' && m.ts >= t.firstIn!.ts) : undefined);
const lastIn = (t: Thread) => {
  for (let i = t.msgs.length - 1; i >= 0; i--) if (t.msgs[i].dir === 'in') return t.msgs[i];
  return undefined;
};
/** Alguma mensagem do cliente ainda está na Caixa de Entrada (ou adiada). */
export const stillInInbox = (t: Thread) => t.msgs.some((m) => m.dir === 'in' && (m.email.folder === 'inbox' || m.email.folder === 'snooze'));

export type ThreadStatus = 'resolved' | 'waiting' | 'overdue';

/** Resolvida = a última palavra é da equipe, ou o cliente já saiu da Caixa de Entrada. */
export function threadStatus(t: Thread, now: number): ThreadStatus {
  const last = t.msgs[t.msgs.length - 1];
  if (last.dir === 'out' || !stillInInbox(t)) return 'resolved';
  const li = lastIn(t);
  return li && now - li.ts > AGING_MS ? 'overdue' : 'waiting';
}

/** Quando a conversa foi resolvida (null = ainda aberta ou sem data conhecida). */
export function resolvedAt(t: Thread, leftInboxAt: Record<string, number>): number | null {
  const last = t.msgs[t.msgs.length - 1];
  if (last.dir === 'out') return last.ts;
  if (stillInInbox(t)) return null;
  let at = 0;
  for (const m of t.msgs) if (m.dir === 'in' && leftInboxAt[m.id]) at = Math.max(at, leftInboxAt[m.id]);
  return at || null;
}

/** Algum intervalo de 7 dias com mais de 6 mensagens. */
export function isPingPong(t: Thread): boolean {
  if (t.msgs.length <= PING_PONG_MSGS) return false;
  for (let i = 0, j = 0; j < t.msgs.length; j++) {
    while (t.msgs[j].ts - t.msgs[i].ts > PING_PONG_WINDOW) i++;
    if (j - i + 1 > PING_PONG_MSGS) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Indicadores de um período
// ---------------------------------------------------------------------------

export interface PeriodMetrics {
  received: number;
  sent: number;
  /** Não lidos na Caixa de Entrada, entre os recebidos no período. */
  unreadReceived: number;
  /** SLA médio em horário comercial (ms); null sem respostas no período. */
  slaAvgMs: number | null;
  slaSamples: number;
  /** Conversas respondidas no período há mais de 72h (as que já dá para avaliar o FCR). */
  fcrEligible: number;
  fcrThreads: number;
  fcrPct: number | null;
  /** Conversas respondidas no período. */
  repliedThreads: number;
  /** O cliente escreveu de novo depois da 1ª resposta da equipe. */
  reopenedThreads: number;
  reopenPct: number | null;
  /** Conversas acionáveis que começaram no período. */
  actionable: number;
  /** E-mails para o "clique para agir" (o último do cliente em cada conversa). */
  resolvedIds: string[];
  waitingIds: string[];
  overdueIds: string[];
  resolutionPct: number | null;
  /** Conversas acionáveis recebidas − conversas resolvidas no período. */
  backlog: number;
  /** Conversas com mais de 6 mensagens em 7 dias (ativas no período). */
  pingPongIds: string[];
  tasksDone: number;
}

export function periodWindow(range: DashRange, now: number, offset = 0): { from: number; to: number } {
  if (range === 0) return { from: 0, to: now };
  const len = range * DAY;
  return { from: now - len * (offset + 1), to: now - len * offset };
}

export function computePeriod(
  emails: EmailItem[],
  threads: Thread[],
  tasks: TaskItem[],
  win: { from: number; to: number },
  ctx: DashContext,
  opts: { businessHours?: BusinessHours; leftInboxAt?: Record<string, number> } = {}
): PeriodMetrics {
  const bh = opts.businessHours || DEFAULT_BUSINESS_HOURS;
  const left = opts.leftInboxAt || {};
  const inWin = (ts: number) => ts >= win.from && ts <= win.to;

  let received = 0;
  let sent = 0;
  let unreadReceived = 0;
  for (const e of emails) {
    const ts = getEmailTimestampMs(e);
    if (!inWin(ts)) continue;
    if (e.folder === 'sent') sent++;
    else if (isReceived(e)) {
      received++;
      if (e.folder === 'inbox' && !e.isRead) unreadReceived++;
    }
  }

  let slaTotal = 0;
  let slaSamples = 0;
  let fcrEligible = 0;
  let fcrThreads = 0;
  let repliedThreads = 0;
  let reopenedThreads = 0;
  let actionable = 0;
  let exits = 0;
  const resolvedIds: string[] = [];
  const waitingIds: string[] = [];
  const overdueIds: string[] = [];
  const pingPongIds: string[] = [];

  for (const t of threads) {
    const last = t.msgs[t.msgs.length - 1];
    if (isPingPong(t) && inWin(last.ts)) pingPongIds.push((lastIn(t) || last).id);
    if (!t.actionable || !t.firstIn) continue;

    const done = resolvedAt(t, left);
    if (done !== null && inWin(done)) exits++;

    const reply = firstReplyOf(t);
    if (reply && inWin(reply.ts)) {
      repliedThreads++;
      const reopened = t.msgs.some((m) => m.dir === 'in' && m.ts > reply.ts);
      if (reopened) reopenedThreads++;
      if (ctx.now - reply.ts >= FCR_WAIT_MS) {
        fcrEligible++;
        const outs = t.msgs.filter((m) => m.dir === 'out' && m.ts >= t.firstIn!.ts).length;
        const replicaEm72h = t.msgs.some((m) => m.dir === 'in' && m.ts > reply.ts && m.ts - reply.ts <= FCR_WAIT_MS);
        if (outs === 1 && !replicaEm72h && !reopened) fcrThreads++;
      }
    }

    if (!inWin(t.firstIn.ts)) continue;
    actionable++;
    if (reply) {
      slaTotal += businessMs(t.firstIn.ts, reply.ts, bh);
      slaSamples++;
    }
    const rep = (lastIn(t) || t.firstIn).id;
    const st = threadStatus(t, ctx.now);
    if (st === 'resolved') resolvedIds.push(rep);
    else if (st === 'overdue') overdueIds.push(rep);
    else waitingIds.push(rep);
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
    fcrEligible,
    fcrThreads,
    fcrPct: pct(fcrThreads, fcrEligible),
    repliedThreads,
    reopenedThreads,
    reopenPct: pct(reopenedThreads, repliedThreads),
    actionable,
    resolvedIds,
    waitingIds,
    overdueIds,
    resolutionPct: pct(resolvedIds.length, actionable),
    backlog: actionable - exits,
    pingPongIds,
    tasksDone,
  };
}

/** Variação percentual em relação ao período anterior (null quando não dá para comparar). */
export function trendPct(cur: number | null, prev: number | null): number | null {
  if (cur === null || prev === null || prev === 0) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

// ---------------------------------------------------------------------------
// Tópicos e tom (regex no assunto)
// ---------------------------------------------------------------------------

export const TOPICS = [
  { id: 'cotacoes', label: 'Cotações', re: /cota[çc][aã]o|cota[çc][õo]es|or[çc]amento|proposta comercial|pedido de pre[çc]o|tabela de pre[çc]o|\brfq\b|request for quotation/i },
  // Regex do anexo (item 1 — Classificação Financeira)
  { id: 'financeiro', label: 'Financeiro / Cobrança', re: /(boleto|nota fiscal|nf-e|nfe|fatura|comprovante|pagamento|cobran[cç]a|recibo|pix|vencimento)/i },
  { id: 'suporte', label: 'Suporte / Atendimento', re: /suporte|chamado|ticket|protocolo|problema|\berro\b|falha|n[aã]o funciona|reclama[çc][aã]o|atendimento|d[uú]vida|ajuda/i },
  { id: 'pedidos', label: 'Pedidos / Entregas', re: /pedido|entrega|rastreio|rastreamento|frete|ordem de compra|purchase order/i },
] as const;
export type TopicId = (typeof TOPICS)[number]['id'];

const URGENT_RE =
  /urgente|urg[êe]ncia|imediat[oa]|imediatamente|cr[ií]tic[oa]|o quanto antes|\basap\b|reclama[çc][aã]o|insatisfeit|absurdo|inaceit[aá]vel|procon|cancelar (o )?contrato|advogad|processo judicial|descaso|!!/i;

export function topicOf(e: EmailItem): TopicId | null {
  const subject = e.subject || '';
  for (const t of TOPICS) if (t.re.test(subject)) return t.id;
  return null;
}

export function isUrgent(e: EmailItem): boolean {
  return e.priority === 'high' || URGENT_RE.test(`${e.subject || ''} ${e.snippet || ''}`);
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
// 5. Saúde da Caixa (fórmula do anexo)
// ---------------------------------------------------------------------------

export interface HealthResult {
  score: number;
  reason: string;
  penalties: { overdue: number; unread: number; tasks: number };
}

export function healthScore(p: { overdueThreads: number; unreadInbox: number; overdueTasks: number }): HealthResult {
  const overdue = Math.min(40, 2 * p.overdueThreads);
  const unread = Math.min(30, Math.floor(p.unreadInbox / 500));
  const tasks = Math.min(30, 3 * p.overdueTasks);
  const score = Math.max(0, 100 - overdue - unread - tasks);
  let reason = 'Caixa em dia';
  const worst = Math.max(overdue, unread, tasks);
  if (worst > 0) {
    if (worst === overdue) reason = `${p.overdueThreads} sem resposta > 48h`;
    else if (worst === unread) reason = 'Alto volume acumulado';
    else reason = `${p.overdueTasks} tarefa(s) vencida(s)`;
  }
  return { score, reason, penalties: { overdue, unread, tasks } };
}

/** Tarefas não concluídas com prazo vencido. */
export function overdueTasks(tasks: TaskItem[], now: number): number {
  const d = new Date(now);
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < today).length;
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

// ---------------------------------------------------------------------------
// Configurações e registros locais
// ---------------------------------------------------------------------------

const BH_KEY = 'anectta_dashboard_business_hours_v1';
export function loadBusinessHours(): BusinessHours {
  try {
    const raw = JSON.parse(localStorage.getItem(BH_KEY) || 'null');
    if (raw && Array.isArray(raw.days) && Number.isFinite(raw.start) && Number.isFinite(raw.end) && raw.end > raw.start) {
      return { days: raw.days.filter((d: unknown) => Number.isInteger(d)), start: raw.start, end: raw.end };
    }
  } catch {
    /* padrão */
  }
  return DEFAULT_BUSINESS_HOURS;
}
export function saveBusinessHours(bh: BusinessHours): void {
  try {
    localStorage.setItem(BH_KEY, JSON.stringify(bh));
  } catch {
    /* só não lembra */
  }
}

/**
 * Quando cada e-mail saiu da Caixa de Entrada (arquivado, excluído, movido). O app passa a
 * registrar a partir desta versão; e-mails tirados antes não têm data.
 */
const LEFT_INBOX_KEY = 'anectta_mail_left_inbox_at_v1';
export function loadLeftInboxAt(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(LEFT_INBOX_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}
export function saveLeftInboxAt(map: Record<string, number>): void {
  try {
    const entries = Object.entries(map);
    const kept = entries.length > 20000 ? entries.sort((a, b) => b[1] - a[1]).slice(0, 20000) : entries;
    localStorage.setItem(LEFT_INBOX_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    /* sem armazenamento */
  }
}
