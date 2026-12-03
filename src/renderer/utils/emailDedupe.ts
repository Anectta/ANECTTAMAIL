import type { EmailItem } from '@/types/email';
import { filterRealAttachments } from './attachmentUtils';
import { normalizeMessageId } from './importReconcile';
import { imapServerKey, parseImapLocationFromId } from './imapLocation';

type EmailAttachmentItem = NonNullable<EmailItem['attachments']>[number];

function mergeAttachmentsFromServer(local: EmailItem, server: EmailItem): EmailItem | null {
  const localReal = filterRealAttachments(local.attachments, local.bodyHtml);
  if (localReal.length > 0) return null;
  const serverReal = filterRealAttachments(server.attachments, server.bodyHtml);
  if (serverReal.length === 0) return null;
  return {
    ...local,
    attachments: server.attachments,
    hasAttachment: true,
  };
}

function extractEmails(field?: string): Set<string> {
  const result = new Set<string>();
  if (!field) return result;
  const matches = field.match(/[^\s<>",;]+@[^\s<>",;]+/g);
  if (!matches) return result;
  for (const m of matches) {
    result.add(m.trim().toLowerCase());
  }
  return result;
}

function setsOverlap(a: Set<string>, b: Set<string>): boolean {
  for (const addr of a) {
    if (b.has(addr)) return true;
  }
  return false;
}

function parseEmailTimeMs(e: EmailItem): number | null {
  if (!e.dateStr) return null;
  const ms = Date.parse(e.dateStr);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Duplicados de uma mesma mensagem do servidor IMAP no app.
 *
 *  1. Por localização: um e-mail do app que aponta para "<conta>-imap-<pasta>-<uid>" (porque foi
 *     movido pelo app ou é a cópia local de um enviado) e, ao mesmo tempo, uma cópia baixada com
 *     exatamente esse id. Fica o e-mail do app (tem o histórico local); a cópia baixada sai.
 *  2. Enviados pelo Message-ID: a cópia local de um e-mail enviado e a cópia baixada do servidor.
 *     Fica a local, que passa a apontar para a do servidor.
 *
 * Remover do app NÃO apaga nada no servidor (é a mesma mensagem lá).
 */
export function removeServerDuplicates(list: EmailItem[]): {
  emails: EmailItem[];
  removedIds: string[];
  /** E-mails locais que passaram a apontar para a cópia do servidor (gravar no banco). */
  linked: EmailItem[];
} {
  const byId = new Map(list.map((e) => [e.id, e]));
  const remove = new Set<string>();
  const linkedMap = new Map<string, EmailItem>();

  // 1. Por localização
  for (const e of list) {
    const loc = e.imapLocation;
    if (!loc || !e.accountId) continue;
    const sid = imapServerKey(e.accountId, loc);
    if (sid !== e.id && byId.has(sid) && !remove.has(e.id)) {
      const server = byId.get(sid);
      if (server) {
        const merged = mergeAttachmentsFromServer(linkedMap.get(e.id) || e, server);
        if (merged) linkedMap.set(e.id, merged);
      }
      remove.add(sid);
    }
  }

  // 2. Enviados com o mesmo Message-ID (cópia local + cópia do servidor)
  const groups = new Map<string, EmailItem[]>();
  for (const e of list) {
    if (e.folder !== 'sent' || !e.messageIdHeader || !e.accountId || remove.has(e.id)) continue;
    const key = `${e.accountId}|${e.messageIdHeader.trim()}`;
    const g = groups.get(key) || [];
    g.push(e);
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const local = g.find((e) => !parseImapLocationFromId(e.id, e.accountId));
    const servers = g.filter((e) => parseImapLocationFromId(e.id, e.accountId));
    // Só quando há exatamente uma cópia do servidor: a local passa a apontar para ela, e nada
    // fica "desconhecido" (senão o download automático baixaria de novo a cópia removida)
    if (local && servers.length === 1) {
      const serverLoc = parseImapLocationFromId(servers[0].id, servers[0].accountId)!;
      const sameAsLocal =
        local.imapLocation &&
        local.imapLocation.folderKey === serverLoc.folderKey &&
        local.imapLocation.uid === serverLoc.uid;
      let nextLocal = linkedMap.get(local.id) || local;
      let changed = false;
      if (!nextLocal.imapLocation) {
        nextLocal = { ...nextLocal, imapLocation: serverLoc };
        changed = true;
      }
      const merged = mergeAttachmentsFromServer(nextLocal, servers[0]);
      if (merged) {
        nextLocal = merged;
        changed = true;
      }
      if (changed) linkedMap.set(local.id, nextLocal);
      if (!local.imapLocation || sameAsLocal) remove.add(servers[0].id);
    }
  }

  if (remove.size === 0 && linkedMap.size === 0) return { emails: list, removedIds: [], linked: [] };
  const emails = list.filter((e) => !remove.has(e.id)).map((e) => linkedMap.get(e.id) || e);
  return { emails, removedIds: Array.from(remove), linked: Array.from(linkedMap.values()) };
}

/**
 * Recupera anexos de e-mails na pasta 'sent' que possuem `hasAttachment: true` mas ficaram sem a lista
 * de anexos locais (ex.: enviados antes do arquivamento local em conta POP3), copiando a lista real
 * de outra cópia da mesma mensagem presente no aplicativo (como uma cópia recebida em Cc em outra conta).
 */
export function backfillMissingSentAttachments(list: EmailItem[]): {
  emails: EmailItem[];
  updated: EmailItem[];
} {
  const byMessageId = new Map<string, { email: EmailItem; realAtts: EmailAttachmentItem[] }>();
  const bySenderAndSubject = new Map<string, Array<{ email: EmailItem; realAtts: EmailAttachmentItem[] }>>();

  for (const e of list) {
    const realAtts = filterRealAttachments(e.attachments, e.bodyHtml);
    if (realAtts.length === 0 || !realAtts.some((a) => Boolean(a.path))) continue;

    const msgId = normalizeMessageId(e.messageIdHeader);
    if (msgId && !byMessageId.has(msgId)) {
      byMessageId.set(msgId, { email: e, realAtts });
    }

    const sender = (e.senderEmail || '').trim().toLowerCase();
    const subject = (e.subject || '').trim().toLowerCase();
    if (sender && subject) {
      const key = `${sender}|${subject}`;
      const bucket = bySenderAndSubject.get(key) || [];
      bucket.push({ email: e, realAtts });
      bySenderAndSubject.set(key, bucket);
    }
  }

  if (byMessageId.size === 0 && bySenderAndSubject.size === 0) {
    return { emails: list, updated: [] };
  }

  const updated: EmailItem[] = [];
  const nextList = list.map((e) => {
    if (e.folder !== 'sent' || !e.hasAttachment) return e;
    if (filterRealAttachments(e.attachments, e.bodyHtml).length > 0) return e;

    let match: { email: EmailItem; realAtts: EmailAttachmentItem[] } | undefined;

    const msgId = normalizeMessageId(e.messageIdHeader);
    if (msgId) {
      const candidate = byMessageId.get(msgId);
      if (candidate && candidate.email.id !== e.id) {
        match = candidate;
      }
    }

    if (!match) {
      const sender = (e.senderEmail || '').trim().toLowerCase();
      const subject = (e.subject || '').trim().toLowerCase();
      const tE = parseEmailTimeMs(e);
      if (sender && subject && tE !== null) {
        const candidates = bySenderAndSubject.get(`${sender}|${subject}`) || [];
        const eRecipients = extractEmails(e.recipient);
        const eCc = extractEmails(e.cc);
        for (const candidate of candidates) {
          if (candidate.email.id === e.id) continue;
          const tS = parseEmailTimeMs(candidate.email);
          if (tS === null || Math.abs(tE - tS) > 5 * 60_000) continue;
          const sRecipients = extractEmails(candidate.email.recipient);
          const recipientMatches =
            sRecipients.size > 0
              ? setsOverlap(eRecipients, sRecipients)
              : setsOverlap(eCc, extractEmails(candidate.email.cc));
          if (recipientMatches) {
            match = candidate;
            break;
          }
        }
      }
    }

    if (!match) return e;

    const recoveredAttachments: EmailAttachmentItem[] = match.realAtts.map((att, idx) => ({
      ...att,
      id: att.id || `recovered-${e.id}-${idx + 1}`,
      isSignature: false,
      isInline: false,
    }));

    const updatedEmail: EmailItem = {
      ...e,
      attachments: recoveredAttachments,
      hasAttachment: true,
    };
    updated.push(updatedEmail);
    return updatedEmail;
  });

  if (updated.length === 0) return { emails: list, updated: [] };
  return { emails: nextList, updated };
}
