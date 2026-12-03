import type { EmailItem } from '@/types/email';

/** Pastas locais de saída que pertencem estritamente à própria conta remetente. */
export function isOutgoingMailFolder(folder?: string): boolean {
  return folder === 'sent' || folder === 'drafts' || folder === 'outbox';
}

/**
 * Impede que filtros automáticos de Spam movam mensagens de saída (Enviados, Rascunhos,
 * Caixa de Saída) ou que já estejam na Lixeira/Spam.
 */
export function shouldAutoMoveToSpam(
  email: EmailItem,
  spamSet: Set<string>,
  isTrusted: (sender?: string) => boolean
): boolean {
  if (!email) return false;
  if (email.folder === 'junk' || email.folder === 'trash' || isOutgoingMailFolder(email.folder)) {
    return false;
  }
  const sender = (email.senderEmail || '').trim().toLowerCase();
  return Boolean(sender) && spamSet.has(sender) && !isTrusted(email.senderEmail);
}

export interface FailedSendDraftParams {
  id: string;
  accountId?: string;
  sender: string;
  senderEmail: string;
  avatar?: string;
  recipient: string;
  cc?: string;
  bcc?: string;
  subject: string;
  body: string;
  bodyHtml?: string;
  priority: EmailItem['priority'];
  attachments?: EmailItem['attachments'];
  rawAttachments?: Array<{ name: string; path: string; size: number }>;
  errorMessage?: string;
  now?: Date;
}

/**
 * Monta um rascunho de recuperação caso o envio SMTP falhe após a janela de composição
 * já ter sido fechada pela contagem regressiva de "Desfazer envio".
 */
export function buildFailedSendDraft(params: FailedSendDraftParams): EmailItem {
  const now = params.now ?? new Date();
  const hasAtt = Boolean(params.attachments && params.attachments.length > 0);
  const errorSuffix = params.errorMessage ? ` — ${params.errorMessage.slice(0, 120)}` : '';
  return {
    id: params.id,
    accountId: params.accountId,
    sender: params.sender,
    senderEmail: params.senderEmail,
    avatar: params.avatar || '',
    recipient: params.recipient,
    cc: params.cc || undefined,
    bcc: params.bcc || undefined,
    subject: params.subject,
    snippet: `[Não enviado${errorSuffix}] ${(params.body || '').slice(0, 70)}`.trim(),
    body: params.body,
    bodyHtml: params.bodyHtml,
    timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    dateStr: now.toISOString(),
    period: 'today',
    folder: 'drafts',
    priority: params.priority,
    isRead: true,
    hasAttachment: hasAtt,
    attachments: hasAtt ? params.attachments : undefined,
    draftAttachments: params.rawAttachments ? [...params.rawAttachments] : [],
    tags: ['Falha no envio'],
  };
}
