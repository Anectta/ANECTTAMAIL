/**
 * Dashboard — aba Comercial (Vendas & Cotações). Tudo no computador, sem servidor e sem IA.
 *
 * Máquina de estados por conversa (anexo técnico, item 3):
 * 1. LEAD_RECEBIDO — conversa iniciada por cliente externo (ou portal Ariba/REDESC) numa caixa comercial.
 * 2. PROPOSTA_ENVIADA — a equipe respondeu com anexo .pdf/.xlsx/.docx ou com os termos de proposta.
 * 3. EM_NEGOCIACAO — o cliente respondeu depois da proposta.
 * 4. PEDIDO_FECHADO — chegou pedido de compra (regex de PO) ou o usuário marcou como pedido fechado.
 *
 * Sem pixel de rastreamento (o app não usa servidor): o Radar usa confirmações de leitura,
 * respostas, pedidos detectados e prazos.
 */
import type { AccountSettings } from '../types/settings';
import {
  AGING_MS,
  businessMs,
  firstReplyOf,
  isPortalSender,
  stillInInbox,
  type BusinessHours,
  type Thread,
  type ThreadMsg,
} from './dashboardMetrics';

const HOUR = 3_600_000;
/** Proposta sem retorno: esfriando entre 48h e 72h; vácuo comercial acima de 72h. */
export const COOLING_MS = 48 * HOUR;
export const VACUUM_MS = 72 * HOUR;
const RADAR_WINDOW_MS = 7 * 24 * HOUR;

// Regex do anexo técnico
export const RFQ_RE = /(request for quotation|rfq|cotac[aã]o|cota[cç][aã]o|sourcing event|convite para cotar|bid invitation)/i;
export const PROPOSAL_RE = /(segue proposta|or[cç]amento anexo|tabela de pre[cç]os|cota[cç][aã]o segue)/i;
/** Itens 1 e 3 do anexo juntos (as duas listas de PO). */
export const PO_RE = /(purchase order|pedido de compra|order confirmation|ordem de compra|ordem de fornecimento|po\s?#?\d+)/i;
/** "aprovado" e "faturar" só contam depois de uma proposta (sozinhos dão falso positivo). */
export const APPROVAL_RE = /(aprovad[oa]|faturar)/i;
const PROPOSAL_FILE_RE = /\.(pdf|xlsx|docx)$/i;
/** Caixas comerciais detectadas pelo nome do endereço. */
const COMMERCIAL_BOX_RE = /^(comercial|cota[cç][aã]o|cotacao|cotacoes|vendas|venda|or[cç]amento|orcamentos)[._-]?/i;

const textOf = (m: ThreadMsg) => `${m.email.subject || ''} ${m.email.snippet || ''}`;

export function detectCommercialAccounts(accounts: AccountSettings[]): string[] {
  return accounts.filter((a) => COMMERCIAL_BOX_RE.test((a.email || '').split('@')[0] || '')).map((a) => a.id);
}

export function isProposalMsg(m: ThreadMsg): boolean {
  if (m.dir !== 'out') return false;
  const files = (m.email.attachments || []).filter((a) => !a.isInline && !a.isSignature);
  if (files.some((a) => PROPOSAL_FILE_RE.test(a.name || ''))) return true;
  // Enviado pelo app sem a lista de anexos: vale o indicador de anexo
  if (files.length === 0 && m.email.hasAttachment) return true;
  return PROPOSAL_RE.test(textOf(m));
}

export type PortalName = 'SAP Ariba' | 'REDESC';
export const portalOf = (from: string): PortalName | null =>
  /@ansmtp\.ariba\.com/i.test(from) ? 'SAP Ariba' : /redesc/i.test(from) ? 'REDESC' : null;

export interface Lead {
  thread: Thread;
  accountId: string;
  /** 1º e-mail do cliente (entrada do pedido de cotação). */
  start: ThreadMsg;
  clientName: string;
  clientEmail: string;
  portal: PortalName | null;
  firstReply?: ThreadMsg;
  proposal?: ThreadMsg;
  negotiation?: ThreadMsg;
  closed?: { msg: ThreadMsg; manual: boolean };
  stage: 1 | 2 | 3 | 4;
  /** Ainda na Caixa de Entrada sem resposta. */
  unanswered: boolean;
  /** Última palavra é da equipe (proposta enviada, aguardando o cliente). */
  awaitingClientSince?: number;
}

/** Monta os leads (conversas comerciais) e o estágio de cada um. */
export function buildLeads(threads: Thread[], commercialAccounts: Set<string>, wonIds: Set<string>): Lead[] {
  const leads: Lead[] = [];
  for (const t of threads) {
    if (!t.firstIn || !t.startedByClient || !t.actionable || !commercialAccounts.has(t.accountId)) continue;
    const start = t.firstIn;
    const from = (start.email.senderEmail || '').trim().toLowerCase();
    const portal = isPortalSender(from) ? portalOf(from) : null;
    // Portal: só conta como lead quando é cotação (RFQ) ou pedido (PO)
    if (portal && !RFQ_RE.test(start.email.subject || '') && !PO_RE.test(start.email.subject || '')) continue;

    const firstReply = firstReplyOf(t);
    const proposal = t.msgs.find((m) => m.ts >= start.ts && isProposalMsg(m));
    const negotiation = proposal ? t.msgs.find((m) => m.dir === 'in' && m.ts > proposal.ts) : undefined;
    let closed: Lead['closed'];
    const manual = t.msgs.find((m) => wonIds.has(m.id));
    if (manual) closed = { msg: manual, manual: true };
    else {
      const po = t.msgs.find(
        (m) =>
          m.dir === 'in' &&
          (PO_RE.test(m.email.subject || '') ||
            PO_RE.test(m.email.snippet || '') ||
            (proposal && m.ts > proposal.ts && APPROVAL_RE.test(textOf(m))))
      );
      if (po) closed = { msg: po, manual: false };
    }
    const last = t.msgs[t.msgs.length - 1];
    leads.push({
      thread: t,
      accountId: t.accountId,
      start,
      clientName: (start.email.sender || '').trim() || from,
      clientEmail: from,
      portal,
      firstReply,
      proposal,
      negotiation,
      closed,
      stage: closed ? 4 : negotiation ? 3 : proposal ? 2 : 1,
      // Cotação de portal (Ariba/REDESC) é respondida dentro do portal, não por e-mail
      unanswered: !portal && !firstReply && stillInInbox(t),
      awaitingClientSince: proposal && !closed && last.dir === 'out' ? last.ts : undefined,
    });
  }
  return leads;
}

export interface CommercialPeriod {
  leads: number;
  awaitingQuote: number;
  awaitingQuoteIds: string[];
  /** Speed-to-lead médio (horário comercial). */
  speedAvgMs: number | null;
  proposals: number;
  servedPct: number | null;
  negotiation: number;
  closed: number;
  closedPortal: number;
  closedDirect: number;
  /** Fechados que tiveram proposta (base da conversão). */
  closedWithProposal: number;
  /** Speed-to-lead: soma e quantidade (para somar caixas e computadores). */
  speedSum: number;
  speedN: number;
  /** Pedidos fechados ÷ propostas enviadas. */
  conversionPct: number | null;
  coolingIds: string[];
  vacuumIds: string[];
}

export function computeCommercial(
  leads: Lead[],
  win: { from: number; to: number },
  now: number,
  bh: BusinessHours
): CommercialPeriod {
  const inWin = leads.filter((l) => l.start.ts >= win.from && l.start.ts <= win.to);
  let speedTotal = 0;
  let speedN = 0;
  const awaitingQuoteIds: string[] = [];
  const coolingIds: string[] = [];
  const vacuumIds: string[] = [];
  let proposals = 0;
  let negotiation = 0;
  let closed = 0;
  let closedPortal = 0;
  let closedWithProposal = 0;
  for (const l of inWin) {
    if (l.firstReply) {
      speedTotal += businessMs(l.start.ts, l.firstReply.ts, bh);
      speedN++;
    }
    if (l.proposal) proposals++;
    if (l.negotiation) negotiation++;
    if (l.closed) {
      closed++;
      if (l.portal) closedPortal++;
      if (l.proposal) closedWithProposal++;
    }
    if (!l.portal && !l.proposal && !l.closed && stillInInbox(l.thread)) awaitingQuoteIds.push(l.start.id);
    if (l.awaitingClientSince !== undefined) {
      const age = now - l.awaitingClientSince;
      const id = l.proposal!.id;
      if (age > VACUUM_MS) vacuumIds.push(id);
      else if (age > COOLING_MS) coolingIds.push(id);
    }
  }
  const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
  return {
    leads: inWin.length,
    awaitingQuote: awaitingQuoteIds.length,
    awaitingQuoteIds,
    speedAvgMs: speedN > 0 ? speedTotal / speedN : null,
    proposals,
    servedPct: pct(proposals, inWin.length),
    negotiation,
    closed,
    closedPortal,
    closedDirect: closed - closedPortal,
    closedWithProposal,
    speedSum: speedTotal,
    speedN,
    conversionPct: pct(closedWithProposal, proposals),
    coolingIds,
    vacuumIds,
  };
}

// ---------------------------------------------------------------------------
// Radar de oportunidades (sem pixel)
// ---------------------------------------------------------------------------

export type RadarKind = 'closed' | 'followup' | 'late';
export interface RadarEvent {
  kind: RadarKind;
  ts: number;
  name: string;
  detail: string;
  emailId: string;
}

const fmtShortDate = (ts: number) =>
  new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function computeRadar(
  leads: Lead[],
  now: number,
  bh: BusinessHours,
  speedTargetMs: number,
  formatDuration: (ms: number) => string,
  limit = 8
): RadarEvent[] {
  const out: RadarEvent[] = [];
  for (const l of leads) {
    // Fechado: pedido de compra detectado (ou marcado) nos últimos 7 dias
    if (l.closed && now - l.closed.msg.ts <= RADAR_WINDOW_MS) {
      out.push({
        kind: 'closed',
        ts: l.closed.msg.ts,
        name: l.clientName,
        detail: l.closed.manual ? 'Marcado como pedido fechado' : `Pedido de compra (PO) detectado${l.portal ? ` · ${l.portal}` : ''}`,
        emailId: l.closed.msg.id,
      });
      continue;
    }
    // Follow-up: proposta lida (confirmação de leitura) ou sem retorno há mais de 48h
    if (l.proposal && l.awaitingClientSince !== undefined) {
      const opened = (l.proposal.email.recipientTracking || []).find((r) => r.status === 'opened');
      const openedAt = opened ? Date.parse(opened.openedDateStr || opened.openedAt || '') : NaN;
      const age = now - l.awaitingClientSince;
      if (opened || age > COOLING_MS) {
        out.push({
          kind: 'followup',
          ts: Number.isFinite(openedAt) ? openedAt : l.awaitingClientSince,
          name: l.clientName,
          detail: opened
            ? `Leu a proposta${Number.isFinite(openedAt) ? ` em ${fmtShortDate(openedAt)}` : ''} e não respondeu`
            : `Proposta sem retorno há ${formatDuration(age)}`,
          emailId: l.proposal.id,
        });
      }
      continue;
    }
    // Atrasado: cotação sem resposta acima da meta de speed-to-lead (horário comercial)
    if (l.unanswered && now - l.start.ts <= RADAR_WINDOW_MS) {
      const waited = businessMs(l.start.ts, now, bh);
      if (waited > speedTargetMs) {
        out.push({
          kind: 'late',
          ts: l.start.ts,
          name: l.clientName,
          detail: `Cotação sem resposta há ${formatDuration(waited)} (horário comercial)`,
          emailId: l.start.id,
        });
      }
    }
  }
  return pickRadar(out, limit);
}

/** Alterna os tipos (atrasado, fechado, follow-up) para nenhum ocupar o radar inteiro. */
export function pickRadar(events: RadarEvent[], limit = 8): RadarEvent[] {
  const byKind: Record<RadarKind, RadarEvent[]> = { late: [], closed: [], followup: [] };
  for (const ev of [...events].sort((a, b) => b.ts - a.ts)) byKind[ev.kind].push(ev);
  const picked: RadarEvent[] = [];
  while (picked.length < limit && (byKind.late.length || byKind.closed.length || byKind.followup.length)) {
    for (const k of ['late', 'closed', 'followup'] as RadarKind[]) {
      const ev = byKind[k].shift();
      if (ev && picked.length < limit) picked.push(ev);
    }
  }
  return picked;
}

// ---------------------------------------------------------------------------
// Ranking por vendedor e caixas comerciais
// ---------------------------------------------------------------------------

export interface SellerStats {
  key: string;
  name: string;
  email: string;
  proposals: number;
  closed: number;
  speedSum: number;
  speedN: number;
  speedAvgMs: number | null;
  conversionPct: number | null;
}

/**
 * Vendedor = nome de quem enviou a proposta (o mesmo vendedor enviando por mais de uma caixa
 * conta junto); sem nome, vale o endereço.
 */
export function sellerRanking(leads: Lead[], win: { from: number; to: number }, bh: BusinessHours): SellerStats[] {
  const map = new Map<string, { name: string; emails: Set<string>; proposals: number; closed: number; speed: number; speedN: number }>();
  const keyOf = (name: string, email: string) => (name && !name.includes('@') ? `n:${name.toLowerCase()}` : `a:${email}`);
  for (const l of leads) {
    if (!l.proposal || l.proposal.ts < win.from || l.proposal.ts > win.to) continue;
    const e = l.proposal.email;
    const email = (e.senderEmail || '').trim().toLowerCase();
    const name = (e.sender || '').trim() || email;
    const key = keyOf(name, email);
    let s = map.get(key);
    if (!s) {
      s = { name, emails: new Set(), proposals: 0, closed: 0, speed: 0, speedN: 0 };
      map.set(key, s);
    }
    s.emails.add(email);
    s.proposals++;
    if (l.closed) s.closed++;
    const fr = l.firstReply?.email;
    if (l.firstReply && fr && keyOf((fr.sender || '').trim(), (fr.senderEmail || '').trim().toLowerCase()) === key) {
      s.speed += businessMs(l.start.ts, l.firstReply.ts, bh);
      s.speedN++;
    }
  }
  return [...map.entries()]
    .map(([key, s]) => ({
      key,
      name: s.name,
      email: [...s.emails].join(' · '),
      proposals: s.proposals,
      closed: s.closed,
      speedSum: s.speed,
      speedN: s.speedN,
      speedAvgMs: s.speedN > 0 ? s.speed / s.speedN : null,
      conversionPct: s.proposals > 0 ? (s.closed / s.proposals) * 100 : null,
    }))
    .sort((a, b) => b.proposals - a.proposals);
}

export interface BoxStats {
  accountId: string;
  leads: number;
  unansweredIds: string[];
  agingIds: string[];
}

export function boxStats(leads: Lead[], accountIds: string[], win: { from: number; to: number }, now: number): BoxStats[] {
  return accountIds.map((accountId) => {
    const own = leads.filter((l) => l.accountId === accountId && l.start.ts >= win.from && l.start.ts <= win.to);
    const unanswered = own.filter((l) => l.unanswered);
    return {
      accountId,
      leads: own.length,
      unansweredIds: unanswered.map((l) => l.start.id),
      agingIds: unanswered.filter((l) => now - l.start.ts > AGING_MS).map((l) => l.start.id),
    };
  });
}

export function portalStats(leads: Lead[], win: { from: number; to: number }): Array<{ portal: PortalName; quotes: number; orders: number }> {
  const out = new Map<PortalName, { quotes: number; orders: number }>();
  for (const l of leads) {
    if (!l.portal || l.start.ts < win.from || l.start.ts > win.to) continue;
    const s = out.get(l.portal) || { quotes: 0, orders: 0 };
    if (l.closed) s.orders++;
    else s.quotes++;
    out.set(l.portal, s);
  }
  return [...out.entries()].map(([portal, s]) => ({ portal, ...s }));
}

// ---------------------------------------------------------------------------
// Configurações locais
// ---------------------------------------------------------------------------

const BOXES_KEY = 'anectta_dashboard_commercial_accounts_v1';
export function loadCommercialAccounts(): string[] | null {
  try {
    const raw = JSON.parse(localStorage.getItem(BOXES_KEY) || 'null');
    return Array.isArray(raw) ? raw.map(String) : null;
  } catch {
    return null;
  }
}
export function saveCommercialAccounts(ids: string[]): void {
  try {
    localStorage.setItem(BOXES_KEY, JSON.stringify(ids));
  } catch {
    /* só não lembra */
  }
}

/** Pedidos marcados à mão como fechados (ids de e-mail). */
const WON_KEY = 'anectta_commercial_won_v1';
export function loadWonIds(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(WON_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch {
    return new Set();
  }
}
export function saveWonIds(ids: Set<string>): void {
  try {
    localStorage.setItem(WON_KEY, JSON.stringify([...ids].slice(-5000)));
  } catch {
    /* sem armazenamento */
  }
}
