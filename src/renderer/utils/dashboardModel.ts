/**
 * Modelo do Dashboard por CONTA + por OPERADOR.
 *
 * O mesmo cálculo serve para três coisas:
 * - "Minhas métricas": modelos das contas deste computador (com os ids para o clique para agir);
 * - o arquivo de métricas gravado na pasta de rede (sem ids e sem conteúdo de e-mail);
 * - a visão do gestor: soma os arquivos da equipe sem duplicar contas compartilhadas
 *   (cada conta entra uma vez, pelo arquivo mais recente) e soma o que cada operador fez.
 */
import type { EmailItem, TaskItem } from '../types/email';
import type { AccountSettings } from '../types/settings';
import { getEmailTimestampMs } from './dateSortUtils';
import {
  AGING_MS,
  HEAT_BANDS,
  HEAT_DAYS,
  TOPICS,
  accountOf,
  buildThreads,
  businessMs,
  computeHeatmap,
  computePeriod,
  computeTopics,
  firstReplyOf,
  formatDuration,
  isReceived,
  noiseKind,
  overdueTasks,
  periodWindow,
  threadStatus,
  topSenders,
  type BusinessHours,
  type DashContext,
  type DashRange,
  type Thread,
  type TopicId,
} from './dashboardMetrics';
import {
  boxStats,
  buildLeads,
  computeCommercial,
  computeRadar,
  pickRadar,
  portalStats,
  sellerRanking,
  type Lead,
  type PortalName,
  type RadarEvent,
} from './commercialMetrics';
import { isSentHere } from './sentHere';

export type RangeKey = '7' | '30' | '0';
export const RANGE_KEYS: RangeKey[] = ['7', '30', '0'];
export const rangeKeyOf = (r: DashRange): RangeKey => String(r) as RangeKey;

/** Contagem, com os ids dos e-mails quando os dados são deste computador. */
export interface Cnt {
  n: number;
  ids?: string[];
}
const cnt = (ids: string[], withIds: boolean): Cnt => (withIds ? { n: ids.length, ids } : { n: ids.length });

export interface SenderEntry {
  name: string;
  email: string;
  addresses: string[];
  avatar?: string;
  count: number;
  ids?: string[];
}

export interface GeneralPeriod {
  received: number;
  sent: number;
  unreadReceived: number;
  slaSum: number;
  slaN: number;
  fcr: number;
  fcrEligible: number;
  replied: number;
  reopened: number;
  actionable: number;
  resolved: Cnt;
  waiting: Cnt;
  overdue: Cnt;
  backlog: number;
  pingPong: Cnt;
  triage: { priority: number; newsletters: number; notifications: number };
  topics: Record<TopicId, Cnt>;
  topicsTotal: number;
  urgent: Cnt;
  heat: number[][];
  senders: SenderEntry[];
}

export interface DayBucket {
  key: string; // AAAA-MM-DD
  received: number;
  sent: number;
}

export interface AccountNow {
  unreadInbox: number;
  inboxTotal: number;
  /** Não lidos na Caixa há mais de 48h. */
  aging: Cnt;
  /** Conversas sem resposta há mais de 48h ainda na Caixa (Saúde da Caixa). */
  overdueNow: number;
  days: DayBucket[];
}

export interface SellerAgg {
  key: string;
  name: string;
  email: string;
  proposals: number;
  closed: number;
  speedSum: number;
  speedN: number;
}

export interface CommercialPeriodM {
  leads: number;
  awaitingQuote: Cnt;
  speedSum: number;
  speedN: number;
  proposals: number;
  negotiation: number;
  closed: number;
  closedPortal: number;
  closedWithProposal: number;
  cooling: Cnt;
  vacuum: Cnt;
  unanswered: Cnt;
  aging: Cnt;
  portals: Array<{ portal: PortalName; quotes: number; orders: number }>;
  sellers: SellerAgg[];
}

type Ranges<T> = Partial<Record<RangeKey, { cur: T; prev: T | null }>>;

export interface AccountModel {
  /** E-mail da conta, em minúsculas (chave para não duplicar contas compartilhadas). */
  key: string;
  /** Id da conta neste computador (só nos dados locais). */
  accountId?: string;
  name: string;
  email: string;
  now: AccountNow;
  general: Ranges<GeneralPeriod>;
  commercial?: { ranges: Ranges<CommercialPeriodM>; radar: RadarEvent[] };
}

export interface OperatorPeriod {
  /** Mensagens enviadas deste computador. */
  sent: number;
  /** Conversas em que a 1ª resposta saiu deste computador. */
  replies: number;
  slaSum: number;
  slaN: number;
  proposals: number;
  closed: number;
  tasksDone: number;
}

export interface OperatorModel {
  name: string;
  email: string;
  slug: string;
  host: string;
  accounts: string[];
  tasksTotal: number;
  tasksDone: number;
  tasksOverdue: number;
  upcomingEvents: number;
  ranges: Ranges<OperatorPeriod>;
}

export interface MetricsSnapshot {
  format: 'allomail-metrics';
  version: 1;
  generatedAt: number;
  appVersion?: string;
  profile: 'colaborador' | 'gestor';
  operator: OperatorModel;
  accounts: AccountModel[];
}

// ---------------------------------------------------------------------------
// Cálculo local (dados deste computador)
// ---------------------------------------------------------------------------

const dayKey = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export interface LocalInput {
  emails: EmailItem[];
  tasks: TaskItem[];
  accounts: AccountSettings[];
  defaultAccountId: string;
  now: number;
  ranges: DashRange[];
  businessHours: BusinessHours;
  leftInboxAt: Record<string, number>;
  wonIds: Set<string>;
  /** Ids das contas marcadas como caixas comerciais neste computador. */
  commercialAccountIds: Set<string>;
  speedTargetMs: number;
  /** Ids enviados por este computador (utils/sentHere). */
  sentHereIds: Set<string>;
  upcomingEvents: number;
  operator: { name: string; email: string; slug: string; host: string };
  withIds: boolean;
}

function generalPeriod(
  emails: EmailItem[],
  threads: Thread[],
  win: { from: number; to: number },
  ctx: DashContext,
  input: LocalInput
): GeneralPeriod {
  const p = computePeriod(emails, threads, [], win, ctx, { businessHours: input.businessHours, leftInboxAt: input.leftInboxAt });
  const triage = { priority: 0, newsletters: 0, notifications: 0 };
  for (const e of emails) {
    if (!isReceived(e)) continue;
    const ts = getEmailTimestampMs(e);
    if (ts < win.from || ts > win.to) continue;
    const k = noiseKind(e);
    if (k === 'priority') triage.priority++;
    else if (k === 'newsletters') triage.newsletters++;
    else triage.notifications++;
  }
  const t = computeTopics(emails, win, ctx);
  const topics = {} as Record<TopicId, Cnt>;
  for (const x of t.topics) topics[x.id] = cnt(x.ids, input.withIds);
  const w = input.withIds;
  return {
    received: p.received,
    sent: p.sent,
    unreadReceived: p.unreadReceived,
    slaSum: (p.slaAvgMs || 0) * p.slaSamples,
    slaN: p.slaSamples,
    fcr: p.fcrThreads,
    fcrEligible: p.fcrEligible,
    replied: p.repliedThreads,
    reopened: p.reopenedThreads,
    actionable: p.actionable,
    resolved: cnt(p.resolvedIds, w),
    waiting: cnt(p.waitingIds, w),
    overdue: cnt(p.overdueIds, w),
    backlog: p.backlog,
    pingPong: cnt(p.pingPongIds, w),
    triage,
    topics,
    topicsTotal: t.total,
    urgent: cnt(t.urgentIds, w),
    heat: computeHeatmap(emails, win).grid,
    senders: topSenders(emails, win, 15).map((s) => ({ ...s, ids: w ? s.ids : undefined })),
  };
}

function commercialPeriod(leads: Lead[], accountId: string, win: { from: number; to: number }, input: LocalInput): CommercialPeriodM {
  const c = computeCommercial(leads, win, input.now, input.businessHours);
  const [box] = boxStats(leads, [accountId], win, input.now);
  const w = input.withIds;
  return {
    leads: c.leads,
    awaitingQuote: cnt(c.awaitingQuoteIds, w),
    speedSum: c.speedSum,
    speedN: c.speedN,
    proposals: c.proposals,
    negotiation: c.negotiation,
    closed: c.closed,
    closedPortal: c.closedPortal,
    closedWithProposal: c.closedWithProposal,
    cooling: cnt(c.coolingIds, w),
    vacuum: cnt(c.vacuumIds, w),
    unanswered: cnt(box?.unansweredIds || [], w),
    aging: cnt(box?.agingIds || [], w),
    portals: portalStats(leads, win),
    sellers: sellerRanking(leads, win, input.businessHours).map((s) => ({
      key: s.key,
      name: s.name,
      email: s.email,
      proposals: s.proposals,
      closed: s.closed,
      speedSum: s.speedSum,
      speedN: s.speedN,
    })),
  };
}

/** Modelos das contas deste computador e o modelo do operador da máquina. */
export function computeLocalModels(input: LocalInput): { accounts: AccountModel[]; operator: OperatorModel } {
  const { now } = input;
  const ctx: DashContext = {
    now,
    myAddresses: new Set(input.accounts.map((a) => (a.email || '').trim().toLowerCase()).filter(Boolean)),
  };
  const byAccount = new Map<string, EmailItem[]>();
  for (const e of input.emails) {
    const id = accountOf(e, input.defaultAccountId);
    const list = byAccount.get(id);
    if (list) list.push(e);
    else byAccount.set(id, [e]);
  }

  // Últimos 7 dias (fluxo diário)
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const dayKeys: string[] = [];
  for (let i = 6; i >= 0; i--) dayKeys.push(dayKey(today.getTime() - i * 86_400_000));

  const accounts: AccountModel[] = [];
  const allThreads: Thread[] = [];
  const allLeads: Lead[] = [];
  for (const acc of input.accounts) {
    const emails = byAccount.get(acc.id) || [];
    const threads = buildThreads(emails, ctx, input.defaultAccountId);
    allThreads.push(...threads);

    const inbox = emails.filter((e) => e.folder === 'inbox');
    const agingIds = inbox.filter((e) => !e.isRead && now - getEmailTimestampMs(e) > AGING_MS).map((e) => e.id);
    const days = new Map<string, DayBucket>(dayKeys.map((k) => [k, { key: k, received: 0, sent: 0 }]));
    for (const e of emails) {
      const ts = getEmailTimestampMs(e);
      if (!ts) continue;
      const b = days.get(dayKey(ts));
      if (!b) continue;
      if (e.folder === 'sent') b.sent++;
      else if (e.folder !== 'drafts' && e.folder !== 'trash' && e.folder !== 'outbox') b.received++;
    }

    const general: Ranges<GeneralPeriod> = {};
    for (const r of input.ranges) {
      const win = periodWindow(r, now);
      const prevWin = r === 0 ? null : periodWindow(r, now, 1);
      general[rangeKeyOf(r)] = {
        cur: generalPeriod(emails, threads, win, ctx, input),
        prev: prevWin ? generalPeriod(emails, threads, prevWin, ctx, input) : null,
      };
    }

    let commercial: AccountModel['commercial'];
    if (input.commercialAccountIds.has(acc.id)) {
      const leads = buildLeads(threads, new Set([acc.id]), input.wonIds);
      allLeads.push(...leads);
      const ranges: Ranges<CommercialPeriodM> = {};
      for (const r of input.ranges) {
        const win = periodWindow(r, now);
        const prevWin = r === 0 ? null : periodWindow(r, now, 1);
        ranges[rangeKeyOf(r)] = {
          cur: commercialPeriod(leads, acc.id, win, input),
          prev: prevWin ? commercialPeriod(leads, acc.id, prevWin, input) : null,
        };
      }
      const radar = computeRadar(leads, now, input.businessHours, input.speedTargetMs, formatDuration, 12).map((ev) =>
        input.withIds ? ev : { ...ev, emailId: '' }
      );
      commercial = { ranges, radar };
    }

    accounts.push({
      key: (acc.email || acc.id).trim().toLowerCase(),
      accountId: input.withIds ? acc.id : undefined,
      name: acc.displayName || acc.email,
      email: acc.email,
      now: {
        unreadInbox: inbox.filter((e) => !e.isRead).length,
        inboxTotal: inbox.length,
        aging: cnt(agingIds, input.withIds),
        overdueNow: threads.filter((t) => t.actionable && threadStatus(t, now) === 'overdue').length,
        days: [...days.values()],
      },
      general,
      commercial,
    });
  }

  // Operador: o que saiu deste computador
  const sentHere = input.emails.filter((e) => e.folder === 'sent' && isSentHere(e, input.sentHereIds));
  const opRanges: Ranges<OperatorPeriod> = {};
  for (const r of input.ranges) {
    const calc = (win: { from: number; to: number }): OperatorPeriod => {
      const inWin = (ts: number) => ts >= win.from && ts <= win.to;
      const out: OperatorPeriod = { sent: 0, replies: 0, slaSum: 0, slaN: 0, proposals: 0, closed: 0, tasksDone: 0 };
      for (const e of sentHere) if (inWin(getEmailTimestampMs(e))) out.sent++;
      for (const t of allThreads) {
        if (!t.actionable || !t.firstIn) continue;
        const reply = firstReplyOf(t);
        if (!reply || !inWin(reply.ts) || !isSentHere(reply.email, input.sentHereIds)) continue;
        out.replies++;
        out.slaSum += businessMs(t.firstIn.ts, reply.ts, input.businessHours);
        out.slaN++;
      }
      for (const l of allLeads) {
        if (!l.proposal || !inWin(l.proposal.ts) || !isSentHere(l.proposal.email, input.sentHereIds)) continue;
        out.proposals++;
        if (l.closed) out.closed++;
      }
      out.tasksDone = input.tasks.filter((t) => {
        if (t.status !== 'done') return false;
        const at = Date.parse(t.completedAt || '');
        return Number.isFinite(at) ? inWin(at) : win.from === 0;
      }).length;
      return out;
    };
    const win = periodWindow(r, now);
    const prevWin = r === 0 ? null : periodWindow(r, now, 1);
    opRanges[rangeKeyOf(r)] = { cur: calc(win), prev: prevWin ? calc(prevWin) : null };
  }

  return {
    accounts,
    operator: {
      ...input.operator,
      accounts: input.accounts.map((a) => (a.email || '').trim().toLowerCase()).filter(Boolean),
      tasksTotal: input.tasks.length,
      tasksDone: input.tasks.filter((t) => t.status === 'done').length,
      tasksOverdue: overdueTasks(input.tasks, now),
      upcomingEvents: input.upcomingEvents,
      ranges: opRanges,
    },
  };
}

// ---------------------------------------------------------------------------
// Soma (várias contas, vários computadores)
// ---------------------------------------------------------------------------

const sumCnt = (list: Cnt[]): Cnt => {
  const n = list.reduce((s, c) => s + c.n, 0);
  return list.every((c) => c.ids) ? { n, ids: list.flatMap((c) => c.ids || []) } : { n };
};

export function mergeSenders(lists: SenderEntry[][], limit = 8): SenderEntry[] {
  const byAddr = new Map<string, SenderEntry>();
  for (const s of lists.flat()) {
    const cur = byAddr.get(s.email);
    if (cur) {
      cur.count += s.count;
      if (cur.ids && s.ids) cur.ids.push(...s.ids);
      else cur.ids = undefined;
      for (const a of s.addresses) if (!cur.addresses.includes(a)) cur.addresses.push(a);
      if (!cur.avatar && s.avatar) cur.avatar = s.avatar;
    } else {
      byAddr.set(s.email, { ...s, addresses: [...s.addresses], ids: s.ids ? [...s.ids] : undefined });
    }
  }
  // Junta o mesmo contato (mesmo nome) escrevendo de endereços diferentes
  const byName = new Map<string, SenderEntry>();
  const nk = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  for (const s of byAddr.values()) {
    const key = s.name && !s.name.includes('@') && nk(s.name).length >= 3 ? `n:${nk(s.name)}` : `a:${s.email}`;
    const cur = byName.get(key);
    if (!cur) {
      byName.set(key, s);
      continue;
    }
    if (s.count > (byAddr.get(cur.email)?.count || 0)) cur.email = s.email;
    cur.count += s.count;
    for (const a of s.addresses) if (!cur.addresses.includes(a)) cur.addresses.push(a);
    if (cur.ids && s.ids) cur.ids.push(...s.ids);
    else cur.ids = undefined;
  }
  return [...byName.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

const emptyHeat = () => HEAT_DAYS.map(() => HEAT_BANDS.map(() => 0));

export function mergeGeneral(list: GeneralPeriod[]): GeneralPeriod {
  const sum = (f: (g: GeneralPeriod) => number) => list.reduce((s, g) => s + f(g), 0);
  const heat = emptyHeat();
  for (const g of list) g.heat.forEach((row, r) => row.forEach((v, c) => (heat[r][c] += v)));
  const topics = {} as Record<TopicId, Cnt>;
  for (const t of TOPICS) topics[t.id] = sumCnt(list.map((g) => g.topics[t.id] || { n: 0, ids: [] }));
  return {
    received: sum((g) => g.received),
    sent: sum((g) => g.sent),
    unreadReceived: sum((g) => g.unreadReceived),
    slaSum: sum((g) => g.slaSum),
    slaN: sum((g) => g.slaN),
    fcr: sum((g) => g.fcr),
    fcrEligible: sum((g) => g.fcrEligible),
    replied: sum((g) => g.replied),
    reopened: sum((g) => g.reopened),
    actionable: sum((g) => g.actionable),
    resolved: sumCnt(list.map((g) => g.resolved)),
    waiting: sumCnt(list.map((g) => g.waiting)),
    overdue: sumCnt(list.map((g) => g.overdue)),
    backlog: sum((g) => g.backlog),
    pingPong: sumCnt(list.map((g) => g.pingPong)),
    triage: {
      priority: sum((g) => g.triage.priority),
      newsletters: sum((g) => g.triage.newsletters),
      notifications: sum((g) => g.triage.notifications),
    },
    topics,
    topicsTotal: sum((g) => g.topicsTotal),
    urgent: sumCnt(list.map((g) => g.urgent)),
    heat,
    senders: mergeSenders(list.map((g) => g.senders)),
  };
}

export function mergeNow(list: AccountNow[]): AccountNow {
  const days = new Map<string, DayBucket>();
  for (const n of list)
    for (const d of n.days) {
      const cur = days.get(d.key);
      if (cur) {
        cur.received += d.received;
        cur.sent += d.sent;
      } else days.set(d.key, { ...d });
    }
  return {
    unreadInbox: list.reduce((s, n) => s + n.unreadInbox, 0),
    inboxTotal: list.reduce((s, n) => s + n.inboxTotal, 0),
    aging: sumCnt(list.map((n) => n.aging)),
    overdueNow: list.reduce((s, n) => s + n.overdueNow, 0),
    days: [...days.values()].sort((a, b) => a.key.localeCompare(b.key)),
  };
}

export function mergeCommercial(list: CommercialPeriodM[]): CommercialPeriodM {
  const sum = (f: (c: CommercialPeriodM) => number) => list.reduce((s, c) => s + f(c), 0);
  const portals = new Map<PortalName, { portal: PortalName; quotes: number; orders: number }>();
  for (const c of list)
    for (const p of c.portals) {
      const cur = portals.get(p.portal) || { portal: p.portal, quotes: 0, orders: 0 };
      cur.quotes += p.quotes;
      cur.orders += p.orders;
      portals.set(p.portal, cur);
    }
  const sellers = new Map<string, SellerAgg>();
  for (const c of list)
    for (const s of c.sellers) {
      const cur = sellers.get(s.key);
      if (!cur) sellers.set(s.key, { ...s });
      else {
        cur.proposals += s.proposals;
        cur.closed += s.closed;
        cur.speedSum += s.speedSum;
        cur.speedN += s.speedN;
        for (const e of s.email.split(' · ')) if (!cur.email.split(' · ').includes(e)) cur.email += ` · ${e}`;
      }
    }
  return {
    leads: sum((c) => c.leads),
    awaitingQuote: sumCnt(list.map((c) => c.awaitingQuote)),
    speedSum: sum((c) => c.speedSum),
    speedN: sum((c) => c.speedN),
    proposals: sum((c) => c.proposals),
    negotiation: sum((c) => c.negotiation),
    closed: sum((c) => c.closed),
    closedPortal: sum((c) => c.closedPortal),
    closedWithProposal: sum((c) => c.closedWithProposal),
    cooling: sumCnt(list.map((c) => c.cooling)),
    vacuum: sumCnt(list.map((c) => c.vacuum)),
    unanswered: sumCnt(list.map((c) => c.unanswered)),
    aging: sumCnt(list.map((c) => c.aging)),
    portals: [...portals.values()],
    sellers: [...sellers.values()].sort((a, b) => b.proposals - a.proposals),
  };
}

export const mergeRadar = (lists: RadarEvent[][], limit = 8) => pickRadar(lists.flat(), limit);

export function mergeOperatorPeriods(list: OperatorPeriod[]): OperatorPeriod {
  const sum = (f: (o: OperatorPeriod) => number) => list.reduce((s, o) => s + f(o), 0);
  return {
    sent: sum((o) => o.sent),
    replies: sum((o) => o.replies),
    slaSum: sum((o) => o.slaSum),
    slaN: sum((o) => o.slaN),
    proposals: sum((o) => o.proposals),
    closed: sum((o) => o.closed),
    tasksDone: sum((o) => o.tasksDone),
  };
}

// ---------------------------------------------------------------------------
// Arquivo da rede e consolidação da equipe
// ---------------------------------------------------------------------------

/** "Maria Souza" → "maria_souza". */
export function slugify(text: string): string {
  return (
    (text || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'operador'
  );
}

/** Tira os ids de e-mail (o arquivo da rede leva só números e nomes). */
export function stripIds<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (k, v) => {
      if (k === 'ids' || k === 'accountId') return undefined;
      if (k === 'emailId') return '';
      if (k === 'avatar' && typeof v === 'string' && v.startsWith('data:')) return undefined;
      return v;
    })
  );
}

export function buildSnapshot(
  local: { accounts: AccountModel[]; operator: OperatorModel },
  meta: { profile: 'colaborador' | 'gestor'; appVersion?: string; now: number }
): MetricsSnapshot {
  return {
    format: 'allomail-metrics',
    version: 1,
    generatedAt: meta.now,
    appVersion: meta.appVersion,
    profile: meta.profile,
    operator: stripIds(local.operator),
    accounts: stripIds(local.accounts),
  };
}

export function isSnapshot(v: unknown): v is MetricsSnapshot {
  const s = v as MetricsSnapshot;
  return Boolean(s && s.format === 'allomail-metrics' && s.version === 1 && s.operator && Array.isArray(s.accounts));
}

/**
 * Soma a equipe: cada conta entra uma vez (a do arquivo mais recente — caixas compartilhadas
 * configuradas em vários computadores não duplicam) e cada operador entra com o que fez.
 */
export function consolidate(snapshots: MetricsSnapshot[]): { accounts: AccountModel[]; operators: OperatorModel[] } {
  const latestByAccount = new Map<string, { at: number; model: AccountModel }>();
  for (const s of snapshots)
    for (const a of s.accounts) {
      const cur = latestByAccount.get(a.key);
      if (!cur || s.generatedAt > cur.at) latestByAccount.set(a.key, { at: s.generatedAt, model: a });
    }
  return {
    accounts: [...latestByAccount.values()].map((x) => x.model),
    operators: snapshots.map((s) => s.operator),
  };
}

export const snapshotId = (s: { operator: { slug: string; host: string } }) => `${s.operator.slug}__${s.operator.host}`;

/** Compromissos da agenda deste computador nos próximos 7 dias. */
export function upcomingEventsCount(now: number): number {
  try {
    const raw = localStorage.getItem('anectta_mail_calendar_events_v1');
    if (!raw) return 0;
    const parsed: Array<{ date?: string }> = JSON.parse(raw);
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const startIso = dayKey(today.getTime());
    const endIso = dayKey(today.getTime() + 7 * 86_400_000);
    return parsed.filter((ev) => ev?.date && ev.date >= startIso && ev.date <= endIso).length;
  } catch {
    return 0;
  }
}

/** Os 7 últimos dias (chaves AAAA-MM-DD e rótulo do dia da semana), do mais antigo ao de hoje. */
export function lastSevenDays(now: number): Array<{ key: string; label: string }> {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const out: Array<{ key: string; label: string }> = [];
  for (let i = 6; i >= 0; i--) {
    const ts = today.getTime() - i * 86_400_000;
    out.push({ key: dayKey(ts), label: new Date(ts).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') });
  }
  return out;
}
