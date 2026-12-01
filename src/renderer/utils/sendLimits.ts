/**
 * Limites de envio por conta (por dia e por hora), para não ser bloqueado pelo provedor.
 *
 * - Cada envio feito pelo app é anotado (conta, hora e número de destinatários).
 * - Nas contas IMAP também entram os e-mails da pasta Enviados sincronizada do servidor
 *   (o que saiu pelo webmail, pelo celular ou por outro computador), sem contar duas vezes
 *   o que o próprio app enviou. Nas contas POP3 só dá para contar o que saiu por este app.
 * - Os limites sugeridos vêm das páginas oficiais dos provedores (dez/2026) e podem ser
 *   ajustados por conta nas Configurações. As janelas são móveis (últimas 24 h e última hora),
 *   como fazem Google e Microsoft.
 */
import type { AccountSettings, SendingSettings } from '../types/settings';
import type { EmailItem } from '../types/email';
import { splitRecipientTokens, tokenAddress } from './contactGroups';

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

export type SendProviderId =
  | 'gmail'
  | 'workspace'
  | 'm365'
  | 'outlook'
  | 'icloud'
  | 'yahoo'
  | 'locaweb'
  | 'uol'
  | 'terra'
  | 'generic';

export interface ProviderLimitPreset {
  label: string;
  /** Destinatários nas últimas 24 h. */
  perDay: number;
  /** Destinatários na última hora (só para quem limita por hora). */
  perHour?: number;
  /** Máximo de destinatários numa mensagem (Para + Cc + CCO). */
  perMessage?: number;
  /** De onde vem a sugestão (mostrado nas Configurações). */
  note: string;
}

export const PROVIDER_LIMITS: Record<SendProviderId, ProviderLimitPreset> = {
  gmail: {
    label: 'Gmail',
    perDay: 500,
    perMessage: 100,
    note: 'Gmail pessoal: até 500 destinatários por dia (página oficial do Google).',
  },
  workspace: {
    label: 'Google Workspace',
    perDay: 2000,
    perMessage: 100,
    note: 'Google Workspace: 2.000 mensagens por dia e 100 destinatários por mensagem em programas de e-mail.',
  },
  m365: {
    label: 'Microsoft 365',
    perDay: 10000,
    perMessage: 500,
    note: 'Microsoft 365: 10.000 destinatários por dia e 500 por mensagem (Exchange Online).',
  },
  outlook: {
    label: 'Outlook.com / Hotmail',
    perDay: 300,
    perMessage: 500,
    note: 'Outlook.com: assinantes do Microsoft 365 têm até 5.000 por dia; contas sem assinatura têm limite menor.',
  },
  icloud: {
    label: 'iCloud',
    perDay: 1000,
    perMessage: 500,
    note: 'iCloud: 1.000 destinatários por dia e 500 por mensagem (página oficial da Apple).',
  },
  yahoo: {
    label: 'Yahoo',
    perDay: 500,
    perMessage: 100,
    note: 'Yahoo: sem número oficial publicado; sugestão conservadora.',
  },
  locaweb: {
    label: 'Locaweb',
    perDay: 1000,
    perHour: 100,
    perMessage: 100,
    note: 'Locaweb: 100 e-mails por hora por caixa e 2.400 por dia (1.000 em contas novas); 100 destinatários por mensagem.',
  },
  uol: {
    label: 'UOL / BOL',
    perDay: 500,
    note: 'UOL: sem número oficial publicado; sugestão conservadora.',
  },
  terra: {
    label: 'Terra',
    perDay: 500,
    note: 'Terra: sem número oficial publicado; sugestão conservadora.',
  },
  generic: {
    label: 'Outro provedor',
    perDay: 500,
    note: 'Sem limite conhecido para este provedor; sugestão conservadora. Confira com o seu provedor.',
  },
};

type AccountLike = Pick<AccountSettings, 'id' | 'email'> &
  Partial<Pick<AccountSettings, 'serverType' | 'oauthProvider' | 'incomingServer' | 'outgoingServer' | 'accountName'>>;

/** Provedor da conta, pelo domínio do e-mail e pelos servidores. */
export function detectSendProvider(account: AccountLike): SendProviderId {
  const domain = (account.email || '').split('@')[1]?.toLowerCase().trim() || '';
  const hosts = [account.incomingServer?.host, account.outgoingServer?.host].filter(Boolean).join(' ').toLowerCase();
  if (/^(gmail|googlemail)\.com$/.test(domain)) return 'gmail';
  if (hosts.includes('gmail.com') || hosts.includes('googlemail.com') || account.oauthProvider === 'google' || account.serverType === 'google') {
    return 'workspace';
  }
  if (/^(outlook|hotmail|live|msn)\.[a-z.]+$/.test(domain)) return 'outlook';
  if (hosts.includes('office365.com') || account.oauthProvider === 'microsoft' || account.serverType === 'm365' || account.serverType === 'exchange') {
    return 'm365';
  }
  if (/^(icloud|me|mac)\.com$/.test(domain) || hosts.includes('mail.me.com')) return 'icloud';
  if (/^(yahoo|ymail|rocketmail)\.[a-z.]+$/.test(domain) || hosts.includes('yahoo.com')) return 'yahoo';
  if (hosts.includes('email-ssl.com.br') || hosts.includes('locaweb')) return 'locaweb';
  if (/^(uol|bol)\.com\.br$/.test(domain) || hosts.includes('uol.com.br') || hosts.includes('bol.com.br')) return 'uol';
  if (domain === 'terra.com.br' || hosts.includes('terra.com.br')) return 'terra';
  return 'generic';
}

export interface AccountLimits {
  provider: SendProviderId;
  providerLabel: string;
  note: string;
  perDay: number;
  perHour?: number;
  perMessage?: number;
  /** O usuário mudou o limite sugerido. */
  custom: boolean;
}

const clamp = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : undefined;
};

/** Limites em uso para a conta: os ajustados nas Configurações ou a sugestão do provedor. */
export function accountLimits(account: AccountLike, sending?: Partial<SendingSettings>): AccountLimits {
  const provider = detectSendProvider(account);
  const preset = PROVIDER_LIMITS[provider];
  const override = sending?.accountLimits?.[account.id];
  const perDay = clamp(override?.perDay, 1, 100_000);
  const perHour = override?.perHour === 0 ? 0 : clamp(override?.perHour, 1, 100_000);
  return {
    provider,
    providerLabel: preset.label,
    note: preset.note,
    perDay: perDay ?? preset.perDay,
    // 0 = sem limite por hora
    perHour: perHour === 0 ? undefined : perHour ?? preset.perHour,
    perMessage: preset.perMessage,
    custom: perDay !== undefined || perHour !== undefined,
  };
}

// ---- Registro dos envios feitos pelo app

export interface SendLogEntry {
  accountId: string;
  at: number;
  /** Destinatários da mensagem (Para + Cc + CCO, sem repetir). */
  count: number;
  /** Message-ID da mensagem (para não contar de novo a cópia em Enviados). */
  messageId?: string;
  /** Id da cópia local em Enviados. */
  localId?: string;
}

export const SEND_LOG_KEY = 'anectta_mail_send_log_v1';
const LOG_KEEP_MS = 2 * DAY_MS;
const LOG_MAX = 5000;

export function pruneSendLog(entries: SendLogEntry[], now = Date.now()): SendLogEntry[] {
  return entries.filter((e) => now - e.at < LOG_KEEP_MS).slice(-LOG_MAX);
}

export function loadSendLog(now = Date.now()): SendLogEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SEND_LOG_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return pruneSendLog(
      raw.filter((e) => e && typeof e.accountId === 'string' && Number.isFinite(e.at) && Number.isFinite(e.count)),
      now
    );
  } catch {
    return [];
  }
}

export function saveSendLog(entries: SendLogEntry[]): void {
  try {
    localStorage.setItem(SEND_LOG_KEY, JSON.stringify(entries));
  } catch {
    // sem armazenamento: a contagem vale só nesta sessão
  }
}

/** Destinatários de uma mensagem (Para + Cc + CCO, sem repetir). */
export function recipientsInMessage(m: { recipient?: string; cc?: string; bcc?: string }): number {
  const seen = new Set<string>();
  let other = 0;
  for (const t of [m.recipient, m.cc, m.bcc].flatMap((f) => splitRecipientTokens(f || ''))) {
    const a = tokenAddress(t);
    if (a) seen.add(a);
    else other += 1;
  }
  return seen.size + other;
}

const normId = (id?: string) => (id || '').trim().replace(/^<|>$/g, '').toLowerCase();

/**
 * Envios da conta nas últimas 48 h: os do app + (contas IMAP) os da pasta Enviados do servidor
 * que o app não enviou (webmail, celular, outro computador).
 */
export function accountSendEntries(
  account: AccountLike,
  log: SendLogEntry[],
  emails: EmailItem[],
  now = Date.now()
): { entries: Array<{ at: number; count: number }>; includesServer: boolean } {
  const own = log.filter((e) => e.accountId === account.id && now - e.at < LOG_KEEP_MS);
  const entries = own.map((e) => ({ at: e.at, count: e.count }));
  const isImap = (account.incomingServer?.protocol || 'imap').toLowerCase() === 'imap' && Boolean(account.incomingServer?.host);
  if (!isImap) return { entries, includesServer: false };

  const ownIds = new Set(own.map((e) => normId(e.messageId)).filter(Boolean));
  const ownLocal = new Set(own.map((e) => e.localId).filter(Boolean) as string[]);
  for (const m of emails) {
    if (m.folder !== 'sent' || m.accountId !== account.id) continue;
    const at = m.dateStr ? new Date(m.dateStr).getTime() : NaN;
    if (!Number.isFinite(at) || at > now || now - at >= DAY_MS) continue;
    if (ownLocal.has(m.id) || (m.messageIdHeader && ownIds.has(normId(m.messageIdHeader)))) continue;
    entries.push({ at, count: recipientsInMessage(m) });
  }
  return { entries, includesServer: true };
}

export const usageIn = (entries: Array<{ at: number; count: number }>, windowMs: number, now = Date.now()) =>
  entries.reduce((sum, e) => (e.at <= now && now - e.at < windowMs ? sum + e.count : sum), 0);

// ---- Quando um envio cabe nos limites

export interface WindowLimit {
  windowMs: number;
  max: number;
}

export const limitWindows = (l: Pick<AccountLimits, 'perDay' | 'perHour'>): WindowLimit[] => [
  { windowMs: DAY_MS, max: l.perDay },
  ...(l.perHour ? [{ windowMs: HOUR_MS, max: l.perHour }] : []),
];

const fitsAt = (entries: Array<{ at: number; count: number }>, count: number, t: number, limits: WindowLimit[]) =>
  limits.every((w) => {
    const used = entries.reduce((s, e) => (e.at <= t && t - e.at < w.windowMs ? s + e.count : s), 0);
    return used + count <= w.max || used === 0; // uma mensagem maior que o limite sai quando a janela estiver vazia
  });

/** Primeiro momento (a partir de `from`) em que `count` destinatários cabem em todos os limites. */
export function earliestFit(entries: Array<{ at: number; count: number }>, count: number, from: number, limits: WindowLimit[]): number {
  if (fitsAt(entries, count, from, limits)) return from;
  // Os limites só "abrem" quando um envio antigo sai da janela
  const candidates = Array.from(
    new Set(entries.flatMap((e) => limits.map((w) => e.at + w.windowMs + 1000)).filter((t) => t > from))
  ).sort((a, b) => a - b);
  for (const t of candidates) if (fitsAt(entries, count, t, limits)) return t;
  return candidates.length ? candidates[candidates.length - 1] : from;
}

/**
 * Horários dos lotes: um a cada `intervalMs`, mas nenhum antes de caber nos limites
 * (os lotes anteriores contam para os seguintes).
 */
export function planBatchTimes(
  counts: number[],
  startAt: number,
  intervalMs: number,
  entries: Array<{ at: number; count: number }>,
  limits: WindowLimit[]
): number[] {
  const sim = [...entries];
  const times: number[] = [];
  let t = startAt;
  for (const count of counts) {
    const at = limits.length ? earliestFit(sim, count, t, limits) : t;
    times.push(at);
    sim.push({ at, count });
    t = at + intervalMs;
  }
  return times;
}

/** Uso e limites de uma conta, para o aviso de envio e as Configurações. */
export interface SendUsageInfo extends AccountLimits {
  accountId: string;
  accountLabel: string;
  /** Destinatários nas últimas 24 h e na última hora. */
  lastDay: number;
  lastHour: number;
  /** IMAP: inclui a pasta Enviados do servidor (o que saiu por outros aparelhos). */
  includesServer: boolean;
  /** "Respeitar o limite de cada conta" ligado nas Configurações. */
  limitsEnabled: boolean;
  /** Envios considerados (para planejar os lotes). */
  entries: Array<{ at: number; count: number }>;
}

export function sendUsageFor(
  account: AccountLike,
  sending: Partial<SendingSettings> | undefined,
  log: SendLogEntry[],
  emails: EmailItem[],
  now = Date.now()
): SendUsageInfo {
  const limits = accountLimits(account, sending);
  const { entries, includesServer } = accountSendEntries(account, log, emails, now);
  return {
    ...limits,
    accountId: account.id,
    accountLabel: (account.accountName || '').trim() || account.email,
    lastDay: usageIn(entries, DAY_MS, now),
    lastHour: usageIn(entries, HOUR_MS, now),
    includesServer,
    limitsEnabled: sending?.limitsEnabled ?? true,
    entries,
  };
}
