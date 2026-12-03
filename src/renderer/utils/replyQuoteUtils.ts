import DOMPurify from 'dompurify';
import type { EmailItem } from '@/types/email';
import { formatReceivedLabel } from './dateSortUtils';
import { adaptHtmlForLight, isSimpleEmailHtml } from './smartDarkEmail';

export type ComposeReplyMode = 'reply' | 'replyAll' | 'forward';

export interface ReplyQuoteContext {
  id?: string;
  sender: string;
  senderEmail: string;
  replyTo?: string;
  recipient?: string;
  cc?: string;
  folder?: EmailItem['folder'];
  dateLabel: string;
  subject: string;
  body: string;
  bodyHtml?: string;
  inReplyTo?: string;
  references?: string[];
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

const escapeHtml = (value: string): string =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const htmlToPlainFallback = (html?: string): string =>
  String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const formatReplyDateLabel = (email: EmailItem): string => {
  for (const raw of [email.receivedDateStr, email.dateStr]) {
    if (!raw) continue;
    const d = new Date(raw);
    if (!isNaN(d.getTime()) && d.getTime() > 0) {
      return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} às ${pad2(
        d.getHours()
      )}:${pad2(d.getMinutes())}`;
    }
  }
  return formatReceivedLabel(email) || email.timestamp || '';
};

/**
 * Monta o contexto da mensagem recebida para exibição na janela de resposta
 * e citação opcional no envio.
 */
export function buildReplyQuoteContext(
  email: EmailItem,
  threading?: { inReplyTo?: string; references?: string[] }
): ReplyQuoteContext {
  return {
    id: email.id,
    sender: email.sender || email.senderEmail || 'Remetente',
    senderEmail: email.senderEmail || '',
    replyTo: (email.replyTo || '').trim() || undefined,
    recipient: email.recipient || '',
    cc: email.cc || undefined,
    folder: email.folder,
    dateLabel: formatReplyDateLabel(email),
    subject: email.subject || '(Sem assunto)',
    body: email.body || '',
    bodyHtml: email.bodyHtml || undefined,
    inReplyTo: threading?.inReplyTo,
    references: threading?.references,
  };
}

const stripSubjectPrefixes = (subject: string): string => {
  const cleaned = String(subject || '').trim().replace(/^(?:(?:re|res|enc|fwd|fw)\s*:\s*)+/i, '').trim();
  return cleaned || String(subject || '').trim();
};

const extractEmailAddress = (token: string): string => {
  const match = token.match(/<([^>]+)>/);
  return (match ? match[1] : token).trim().toLowerCase();
};

/**
 * Calcula destinatários, Cc, assunto e cabeçalhos de thread ao alternar entre
 * Responder, Responder a todos e Encaminhar dentro da janela de composição.
 */
export function computeComposeFieldsForMode(
  ctx: ReplyQuoteContext,
  mode: ComposeReplyMode,
  myEmail?: string
): {
  recipient: string;
  cc: string;
  subject: string;
  inReplyTo?: string;
  references?: string[];
} {
  const cleanSubject = stripSubjectPrefixes(ctx.subject);

  if (mode === 'forward') {
    return {
      recipient: '',
      cc: '',
      subject: cleanSubject ? `Enc: ${cleanSubject}` : 'Enc:',
      inReplyTo: undefined,
      references: undefined,
    };
  }

  const myEmailNorm = (myEmail || '').trim().toLowerCase();
  const senderLower = (ctx.senderEmail || '').trim().toLowerCase();
  const isMeSender = ctx.folder === 'sent' || Boolean(myEmailNorm && senderLower === myEmailNorm);
  const replyAddress = (ctx.replyTo || '').trim() || ctx.senderEmail || '';
  const replySubject = cleanSubject ? `Re: ${cleanSubject}` : 'Re:';

  if (mode === 'reply') {
    return {
      recipient: isMeSender ? (ctx.recipient || '').trim() || replyAddress : replyAddress,
      cc: '',
      subject: replySubject,
      inReplyTo: ctx.inReplyTo,
      references: ctx.references,
    };
  }

  const toCandidates = isMeSender
    ? (ctx.recipient || '').split(/[;,]+/)
    : [replyAddress];
  const ccCandidates = [
    ...(isMeSender ? [] : (ctx.recipient || '').split(/[;,]+/)),
    ...(ctx.cc || '').split(/[;,]+/),
  ];

  const seen = new Set<string>();
  const primaryTo: string[] = [];
  for (const raw of toCandidates) {
    const token = raw.trim();
    const addr = extractEmailAddress(token);
    if (!addr || (!isMeSender && addr === myEmailNorm) || seen.has(addr)) continue;
    seen.add(addr);
    primaryTo.push(token);
  }

  const ccList: string[] = [];
  for (const raw of ccCandidates) {
    const token = raw.trim();
    const addr = extractEmailAddress(token);
    if (!addr || (myEmailNorm && addr === myEmailNorm) || seen.has(addr)) continue;
    seen.add(addr);
    ccList.push(token);
  }

  return {
    recipient: primaryTo.length > 0 ? primaryTo.join(', ') : replyAddress,
    cc: ccList.join(', '),
    subject: replySubject,
    inReplyTo: ctx.inReplyTo,
    references: ctx.references,
  };
}

/**
 * Sanitiza HTML de e-mail recebido para exibição e citação segura,
 * removendo scripts, estilos globais e tags ativas sem quebrar a formatação básica.
 */
export function sanitizeQuotedEmailHtml(html: string): string {
  if (!html) return '';
  const stripped = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form|link|meta|base|head|title)\b[\s\S]*?(?:<\/\1>|\/?>)/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\b(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');

  if (typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function') {
    return DOMPurify.sanitize(stripped, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: [
        'script',
        'style',
        'iframe',
        'object',
        'embed',
        'form',
        'input',
        'button',
        'link',
        'meta',
        'head',
        'title',
        'base',
      ],
      FORBID_ATTR: ['srcdoc', 'formaction'],
      ALLOW_DATA_ATTR: false,
    });
  }

  return stripped.trim();
}

const formatSenderCitation = (ctx: ReplyQuoteContext): string => {
  const name = (ctx.sender || '').trim();
  const addr = (ctx.senderEmail || '').trim();
  if (name && addr && name.toLowerCase() !== addr.toLowerCase()) {
    return `${name} <${addr}>`;
  }
  return name || addr || 'Remetente';
};

/**
 * Gera o bloco HTML citado padrão para inclusão no rodapé da resposta ou encaminhamento.
 */
export function buildQuotedHtmlForSend(ctx: ReplyQuoteContext, mode: ComposeReplyMode = 'reply'): string {
  const senderLabel = formatSenderCitation(ctx);
  const rawSanitized = ctx.bodyHtml ? sanitizeQuotedEmailHtml(ctx.bodyHtml) : '';
  const sanitized =
    rawSanitized && isSimpleEmailHtml(rawSanitized) ? adaptHtmlForLight(rawSanitized) : rawSanitized;
  const innerHtml = sanitized.trim()
    ? sanitized
    : `<div style="white-space: pre-wrap;">${escapeHtml(ctx.body || '').replace(/\n/g, '<br/>')}</div>`;

  if (mode === 'forward') {
    const metaLines = [
      `<div style="font-weight: 600; margin-bottom: 6px; color: #334155;">---------- Mensagem encaminhada ----------</div>`,
      `<div><span style="color: #475569;">De:</span> ${escapeHtml(senderLabel)}</div>`,
      ctx.dateLabel ? `<div><span style="color: #475569;">Data:</span> ${escapeHtml(ctx.dateLabel)}</div>` : '',
      `<div><span style="color: #475569;">Assunto:</span> ${escapeHtml(ctx.subject)}</div>`,
      ctx.recipient ? `<div><span style="color: #475569;">Para:</span> ${escapeHtml(ctx.recipient)}</div>` : '',
    ]
      .filter(Boolean)
      .join('');
    return `<div style="margin-bottom: 10px; font-size: 12px; color: #334155; line-height: 1.5;">${metaLines}</div><blockquote style="margin: 0; padding: 8px 0 8px 14px; border-left: 3px solid #cbd5e1; color: #000000; font-size: 13px; line-height: 1.5;">${innerHtml}</blockquote>`;
  }

  const headerHtml = `<div style="margin-bottom: 8px; font-size: 12px; color: #475569;">Em ${escapeHtml(
    ctx.dateLabel
  )}, ${escapeHtml(senderLabel)} escreveu:</div>`;

  return `${headerHtml}<blockquote style="margin: 0; padding: 8px 0 8px 14px; border-left: 3px solid #cbd5e1; color: #000000; font-size: 13px; line-height: 1.5;">${innerHtml}</blockquote>`;
}

/**
 * Gera o bloco em texto puro citado para o corpo text/plain da resposta ou encaminhamento.
 */
export function buildQuotedPlainTextForSend(ctx: ReplyQuoteContext, mode: ComposeReplyMode = 'reply'): string {
  const senderLabel = formatSenderCitation(ctx);
  const rawText = (ctx.body || '').trim() || htmlToPlainFallback(ctx.bodyHtml);

  if (mode === 'forward') {
    const headerLines = [
      '---------- Mensagem encaminhada ----------',
      `De: ${senderLabel}`,
      ctx.dateLabel ? `Data: ${ctx.dateLabel}` : '',
      `Assunto: ${ctx.subject}`,
      ctx.recipient ? `Para: ${ctx.recipient}` : '',
    ].filter(Boolean);
    return `\n\n${headerLines.join('\n')}\n\n${rawText || ''}`;
  }

  const quotedLines = (rawText || '')
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join('\n');

  return `\n\nEm ${ctx.dateLabel}, ${senderLabel} escreveu:\n${quotedLines}`;
}
