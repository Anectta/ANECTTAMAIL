import type { EmailItem, GtdBucket, TaskItem } from '../types/email';

const NON_INBOX_FOLDERS = new Set(['sent', 'drafts', 'outbox', 'trash', 'junk', 'archive']);

const AUTOMATED_SENDER_RE =
  /^(no-?reply|nao-?responda|notific(acao|ation|ations)|alerts?|newsletter|marketing|mkt|news|billing|system|automated|mailer-daemon)@/i;

const QUICK_DECISION_RE =
  /\?|pode\s+(confirmar|aprovar|validar|verificar|liberar|seguir|me\s+avisar)|confirma|confirme|aprovad[oa]|aprovar|autoriza|de\s+acordo|combinado|tudo\s+bem|presen[çc]a|hor[áa]rio|recebeu|consegue|ok\b|ciente|podemos\s+seguir/i;

function stripQuotedLines(text: string): string {
  const lines = text.split(/\r?\n/);
  const kept: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^(>|em\s+\d{1,2}\/\d{1,2}|on\s+.+wrote:|de:\s*.+|from:\s*.+---+\s*mensagem)/i.test(trimmed)) {
      break;
    }
    if (trimmed) kept.push(trimmed);
  }
  return kept.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Heurística 100% local da Regra dos 2 Minutos (GTD):
 * identifica mensagens humanas curtas com pedido/pergunta direta e sem anexos pesados,
 * que normalmente podem ser resolvidas em menos de 2 minutos.
 */
export function isTwoMinuteEmail(email: EmailItem): boolean {
  if (!email) return false;
  if (NON_INBOX_FOLDERS.has(String(email.folder || '').toLowerCase())) return false;

  const senderEmail = (email.senderEmail || '').trim().toLowerCase();
  if (!senderEmail || AUTOMATED_SENDER_RE.test(senderEmail)) return false;
  if (email.listUnsubscribe || email.listId) return false;
  if (email.autoSubmitted && email.autoSubmitted.toLowerCase() !== 'no') return false;

  const realAttachments = (email.attachments || []).filter((a) => !a.isInline && !a.isSignature);
  if (realAttachments.length > 0 || (email.hasAttachment && !email.attachments)) {
    return false;
  }

  const rawText = (email.body || email.snippet || '').trim();
  const cleanBody = stripQuotedLines(rawText);
  if (!cleanBody || cleanBody.length > 480) return false;

  const combined = `${email.subject || ''} ${cleanBody}`;
  return QUICK_DECISION_RE.test(combined);
}

/**
 * Retorna a raia GTD efetiva de uma tarefa (compatível com tarefas antigas sem `gtdBucket`).
 */
export function getTaskGtdBucket(task: TaskItem): GtdBucket | 'done' {
  if (task.status === 'done') return 'done';
  if (task.gtdBucket === 'waiting' || task.gtdBucket === 'someday' || task.gtdBucket === 'next_action') {
    return task.gtdBucket;
  }
  return 'next_action';
}

/**
 * Soma N dias úteis (segunda a sexta) à data base e retorna YYYY-MM-DD.
 */
export function computeFollowUpDueDate(businessDays: number, now: Date = new Date()): string {
  const days = Math.max(1, Math.min(30, Math.floor(businessDays || 3)));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  let added = 0;
  while (added < days) {
    cursor.setDate(cursor.getDate() + 1);
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) {
      added += 1;
    }
  }
  const yyyy = cursor.getFullYear();
  const mm = String(cursor.getMonth() + 1).padStart(2, '0');
  const dd = String(cursor.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Prepara assunto e texto educado de cobrança em 1 clique para itens delegados em "Aguardando".
 */
export function buildDelegateFollowUpDraft(task: TaskItem): {
  to: string;
  subject: string;
  body: string;
} {
  const to = (task.delegatedTo || '').trim();
  const cleanTitle = (task.sourceEmailSubject || task.title || 'Pendência').trim();
  const subject = /^re:/i.test(cleanTitle) ? cleanTitle : `Acompanhamento: ${cleanTitle}`;
  const body =
    `Olá,\n\n` +
    `Passando apenas para acompanhar o andamento de "${cleanTitle}".\n` +
    `Consegue me dar um retorno ou previsão de quando ficará pronto?\n\n` +
    `Obrigado!`;
  return { to, subject, body };
}
