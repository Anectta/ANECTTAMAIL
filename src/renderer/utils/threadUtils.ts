import { EmailItem } from '@/types/email';
import { getEmailTimestampMs } from './dateSortUtils';
import { filterRealAttachments } from './attachmentUtils';

export type ThreadScope = 'all' | 'folder';

export interface EmailThread {
  threadId: string;
  messages: EmailItem[];
  latestEmail: EmailItem;
  count: number;
  unreadCount: number;
  hasUnread: boolean;
  isStarred: boolean;
  hasAttachment: boolean;
  participants: string[];
  latestTimestampMs: number;
}

const REPLY_FORWARD_PREFIX_RE = /^(?:(?:re|res|resp|fwd|fw|enc|aw|sv|rv)(?:\[\d+\])?:\s*)+/i;

/**
 * Normaliza o assunto removendo prefixos repetidos de resposta/encaminhamento (Re:, Enc:, Fwd:, etc.).
 */
export function normalizeSubjectForThread(subject?: string): string {
  if (!subject) return '';
  const cleaned = subject
    .trim()
    .replace(REPLY_FORWARD_PREFIX_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (
    cleaned.length < 3 ||
    cleaned === '(sem assunto)' ||
    cleaned === '(no subject)' ||
    cleaned === 'sem assunto'
  ) {
    return '';
  }
  return cleaned;
}

export function hasReplyOrForwardPrefix(subject?: string): boolean {
  if (!subject) return false;
  return REPLY_FORWARD_PREFIX_RE.test(subject.trim());
}

/**
 * Normaliza um Message-ID removendo colchetes angulares e espaços.
 */
export function normalizeMessageId(raw?: string): string {
  if (!raw) return '';
  return String(raw)
    .replace(/[<>]/g, '')
    .trim()
    .toLowerCase();
}

function extractEmailAddresses(raw?: string): string[] {
  if (!raw) return [];
  const matches = raw.match(/[^\s,;<>'"]+@[^\s,;<>'"]+\.[^\s,;<>'"]+/g) || [];
  return matches.map((m) => m.trim().toLowerCase());
}

function getParticipantSet(email: EmailItem): Set<string> {
  const set = new Set<string>();
  for (const addr of extractEmailAddresses(email.senderEmail)) set.add(addr);
  for (const addr of extractEmailAddresses(email.recipient)) set.add(addr);
  for (const addr of extractEmailAddresses(email.cc)) set.add(addr);
  return set;
}

function sharesParticipant(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false;
  for (const item of a) {
    if (b.has(item)) return true;
  }
  return false;
}

/**
 * Agrupa uma lista de e-mails em conversas (threads) usando RFC 5322
 * (Message-ID, In-Reply-To, References) com fallback inteligente por assunto normalizado.
 */
export function groupEmailsIntoThreads(
  emails: EmailItem[],
  sortOrder: 'desc' | 'asc' = 'desc'
): EmailThread[] {
  const n = emails.length;
  if (n === 0) return [];

  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    let cur = x;
    while (parent[cur] !== root) {
      const next = parent[cur];
      parent[cur] = root;
      cur = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  // 1. União por cabeçalhos RFC 5322 (Message-ID / In-Reply-To / References) dentro da mesma conta
  const msgIdOwner = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    const email = emails[i];
    const accScope = email.accountId || '';
    const msgId = normalizeMessageId(email.messageIdHeader);
    if (msgId) {
      const key = `${accScope}::${msgId}`;
      const existing = msgIdOwner.get(key);
      if (existing !== undefined) {
        union(existing, i);
      } else {
        msgIdOwner.set(key, i);
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const email = emails[i];
    const accScope = email.accountId || '';
    const refIds: string[] = [];
    const inReply = normalizeMessageId(email.inReplyToHeader);
    if (inReply) refIds.push(inReply);
    if (Array.isArray(email.referencesHeader)) {
      for (const r of email.referencesHeader) {
        const norm = normalizeMessageId(r);
        if (norm) refIds.push(norm);
      }
    }

    for (const refId of refIds) {
      const key = `${accScope}::${refId}`;
      const existing = msgIdOwner.get(key);
      if (existing !== undefined) {
        union(existing, i);
      } else {
        // Registra o ID referenciado apontando para este e-mail para conectar irmãos mesmo se a raiz não estiver na lista
        msgIdOwner.set(key, i);
      }
    }
  }

  // 2. Fallback pelo assunto SÓ para resposta/encaminhamento (Re:/Enc:...) sem vínculo nos
  //    cabeçalhos (ex.: cópia enviada sem In-Reply-To): entra na mensagem ANTERIOR mais próxima
  //    com o mesmo assunto (de preferência com alguém em comum), não em todas.
  //    E-mails independentes com o mesmo assunto (ex.: um agendamento por e-mail, todos com o
  //    assunto "Dr Celso Dantas") ficam separados.
  const subjectBuckets = new Map<string, number[]>();
  const participantSets = emails.map(getParticipantSet);
  const times = emails.map(getEmailTimestampMs);
  const subjectKey = (email: EmailItem) => {
    const normSubj = normalizeSubjectForThread(email.subject);
    return normSubj ? `${email.accountId || ''}::${normSubj}` : '';
  };

  for (let i = 0; i < n; i++) {
    const key = subjectKey(emails[i]);
    if (!key) continue;
    const bucket = subjectBuckets.get(key);
    if (bucket) {
      bucket.push(i);
    } else {
      subjectBuckets.set(key, [i]);
    }
  }

  for (let i = 0; i < n; i++) {
    const email = emails[i];
    if (!hasReplyOrForwardPrefix(email.subject)) continue;
    const hasHeaderLink =
      Boolean(normalizeMessageId(email.inReplyToHeader)) ||
      (Array.isArray(email.referencesHeader) && email.referencesHeader.some((r) => normalizeMessageId(r)));
    if (hasHeaderLink) continue;
    const bucket = subjectBuckets.get(subjectKey(email));
    if (!bucket || bucket.length < 2) continue;
    let best = -1;
    let bestShares = false;
    for (const j of bucket) {
      if (j === i || times[j] > times[i]) continue;
      const shares = sharesParticipant(participantSets[i], participantSets[j]);
      const better =
        best === -1 || (shares && !bestShares) || (shares === bestShares && times[j] > times[best]);
      if (better) {
        best = j;
        bestShares = shares;
      }
    }
    if (best >= 0) union(best, i);
  }

  // 3. Monta os grupos de conversas
  const groups = new Map<number, EmailItem[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const list = groups.get(root);
    if (list) list.push(emails[i]);
    else groups.set(root, [emails[i]]);
  }

  const threads: EmailThread[] = [];
  for (const list of groups.values()) {
    // Ordena mensagens da thread cronologicamente (antiga -> mais recente) para leitura natural
    const sortedChrono = [...list].sort(
      (a, b) => getEmailTimestampMs(a) - getEmailTimestampMs(b)
    );
    const latestEmail = sortedChrono[sortedChrono.length - 1];
    const latestTimestampMs = getEmailTimestampMs(latestEmail);

    const unreadCount = sortedChrono.filter((m) => !m.isRead).length;
    const isStarred = sortedChrono.some((m) => Boolean(m.isStarred));
    const hasAttachment = sortedChrono.some((m) =>
      m.attachments && m.attachments.length > 0
        ? filterRealAttachments(m.attachments, m.bodyHtml).length > 0
        : Boolean(m.hasAttachment)
    );

    // Participantes únicos (ordem de aparição, com o remetente mais recente garantido)
    const seenParticipants = new Set<string>();
    const participants: string[] = [];
    for (const m of sortedChrono) {
      const label = (m.sender || m.senderEmail || 'Desconhecido').trim();
      const key = label.toLowerCase();
      if (!seenParticipants.has(key)) {
        seenParticipants.add(key);
        participants.push(label);
      }
    }

    threads.push({
      threadId: latestEmail.id,
      messages: sortedChrono,
      latestEmail,
      count: sortedChrono.length,
      unreadCount,
      hasUnread: unreadCount > 0,
      isStarred,
      hasAttachment,
      participants,
      latestTimestampMs,
    });
  }

  threads.sort((a, b) =>
    sortOrder === 'desc'
      ? b.latestTimestampMs - a.latestTimestampMs
      : a.latestTimestampMs - b.latestTimestampMs
  );

  return threads;
}

/**
 * Calcula o nível hierárquico (profundidade 0..maxDepth) de cada mensagem dentro de uma conversa,
 * usando In-Reply-To / References e fallback por assunto para destacar respostas diretas.
 */
export function computeThreadDepths(
  messages: EmailItem[],
  maxDepth: number = 4
): Map<string, number> {
  const depths = new Map<string, number>();
  if (!messages || messages.length === 0) return depths;

  const sorted = [...messages].sort(
    (a, b) => getEmailTimestampMs(a) - getEmailTimestampMs(b)
  );
  const n = sorted.length;
  const parentIndex = new Array<number | null>(n).fill(null);

  const msgIdIndex = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const mid = normalizeMessageId(sorted[i].messageIdHeader);
    if (mid && !msgIdIndex.has(mid)) {
      msgIdIndex.set(mid, i);
    }
  }

  const participantSets = sorted.map(getParticipantSet);
  const times = sorted.map(getEmailTimestampMs);

  for (let i = 0; i < n; i++) {
    const m = sorted[i];
    const inReply = normalizeMessageId(m.inReplyToHeader);
    if (inReply) {
      const p = msgIdIndex.get(inReply);
      if (p !== undefined && p !== i) {
        parentIndex[i] = p;
        continue;
      }
    }

    if (Array.isArray(m.referencesHeader) && m.referencesHeader.length > 0) {
      let foundRef: number | null = null;
      for (let r = m.referencesHeader.length - 1; r >= 0; r--) {
        const refNorm = normalizeMessageId(m.referencesHeader[r]);
        if (!refNorm) continue;
        const p = msgIdIndex.get(refNorm);
        if (p !== undefined && p !== i) {
          foundRef = p;
          break;
        }
      }
      if (foundRef !== null) {
        parentIndex[i] = foundRef;
        continue;
      }
    }

    if (hasReplyOrForwardPrefix(m.subject)) {
      const normSubj = normalizeSubjectForThread(m.subject);
      let best = -1;
      let bestShares = false;
      for (let j = 0; j < i; j++) {
        if (times[j] > times[i]) continue;
        if (normSubj && normalizeSubjectForThread(sorted[j].subject) !== normSubj) continue;
        const shares = sharesParticipant(participantSets[i], participantSets[j]);
        const better =
          best === -1 || (shares && !bestShares) || (shares === bestShares && j > best);
        if (better) {
          best = j;
          bestShares = shares;
        }
      }
      if (best >= 0) {
        parentIndex[i] = best;
      }
    }
  }

  const resolveDepth = (idx: number): number => {
    let d = 0;
    let cur = parentIndex[idx];
    const visited = new Set<number>([idx]);
    while (cur !== null && !visited.has(cur) && d < maxDepth) {
      visited.add(cur);
      d++;
      cur = parentIndex[cur];
    }
    return d;
  };

  for (let i = 0; i < n; i++) {
    depths.set(sorted[i].id, resolveDepth(i));
  }

  return depths;
}

/**
 * Agrupa os e-mails da pasta visível respeitando o escopo escolhido:
 * - 'folder': agrupa somente mensagens da pasta atual.
 * - 'all': inclui mensagens relacionadas de outras pastas da conta (ex.: Itens Enviados).
 */
export function groupEmailsIntoThreadsWithScope(
  folderEmails: EmailItem[],
  allAccountEmails: EmailItem[] | undefined,
  sortOrder: 'desc' | 'asc' = 'desc',
  scope: ThreadScope = 'all'
): EmailThread[] {
  if (folderEmails.length === 0) return [];
  if (scope === 'folder' || !allAccountEmails || allAccountEmails.length === 0) {
    return groupEmailsIntoThreads(folderEmails, sortOrder);
  }

  const folderIds = new Set(folderEmails.map((e) => e.id));
  const msgIdKeys = new Set<string>();
  const subjectKeys = new Set<string>();
  const includeTrashOrJunk = folderEmails.some(
    (e) => e.folder === 'trash' || e.folder === 'junk'
  );

  for (const e of folderEmails) {
    const accScope = e.accountId || '';
    const mid = normalizeMessageId(e.messageIdHeader);
    if (mid) msgIdKeys.add(`${accScope}::${mid}`);
    const inRep = normalizeMessageId(e.inReplyToHeader);
    if (inRep) msgIdKeys.add(`${accScope}::${inRep}`);
    if (Array.isArray(e.referencesHeader)) {
      for (const r of e.referencesHeader) {
        const norm = normalizeMessageId(r);
        if (norm) msgIdKeys.add(`${accScope}::${norm}`);
      }
    }
    const normSubj = normalizeSubjectForThread(e.subject);
    if (normSubj) subjectKeys.add(`${accScope}::${normSubj}`);
  }

  const related: EmailItem[] = [];
  for (const e of allAccountEmails) {
    if (folderIds.has(e.id)) continue;
    if (!includeTrashOrJunk && (e.folder === 'trash' || e.folder === 'junk')) {
      continue;
    }
    const accScope = e.accountId || '';
    let matches = false;

    const mid = normalizeMessageId(e.messageIdHeader);
    if (mid && msgIdKeys.has(`${accScope}::${mid}`)) matches = true;

    if (!matches) {
      const inRep = normalizeMessageId(e.inReplyToHeader);
      if (inRep && msgIdKeys.has(`${accScope}::${inRep}`)) matches = true;
    }

    if (!matches && Array.isArray(e.referencesHeader)) {
      for (const r of e.referencesHeader) {
        const norm = normalizeMessageId(r);
        if (norm && msgIdKeys.has(`${accScope}::${norm}`)) {
          matches = true;
          break;
        }
      }
    }

    if (!matches) {
      const normSubj = normalizeSubjectForThread(e.subject);
      if (normSubj && subjectKeys.has(`${accScope}::${normSubj}`)) {
        matches = true;
      }
    }

    if (matches) related.push(e);
  }

  if (related.length === 0) {
    return groupEmailsIntoThreads(folderEmails, sortOrder);
  }

  const threads = groupEmailsIntoThreads([...folderEmails, ...related], sortOrder);
  return threads.filter((t) => t.messages.some((m) => folderIds.has(m.id)));
}

/**
 * Retorna todas as mensagens da mesma conversa (respeitando o escopo de pastas)
 * ordenadas cronologicamente da mais antiga para a mais recente.
 */
export function getThreadMessagesForEmail(
  targetEmail: EmailItem,
  allEmails: EmailItem[],
  scope: ThreadScope = 'all'
): EmailItem[] {
  const inTrashOrJunk = targetEmail.folder === 'trash' || targetEmail.folder === 'junk';
  const candidates = allEmails.filter((e) => {
    if (targetEmail.accountId && e.accountId && e.accountId !== targetEmail.accountId) {
      return false;
    }
    if (scope === 'folder' && e.folder !== targetEmail.folder) {
      return false;
    }
    if (!inTrashOrJunk && (e.folder === 'trash' || e.folder === 'junk')) {
      return false;
    }
    return true;
  });

  if (!candidates.some((e) => e.id === targetEmail.id)) {
    candidates.push(targetEmail);
  }

  const threads = groupEmailsIntoThreads(candidates, 'desc');
  const match = threads.find((t) => t.messages.some((m) => m.id === targetEmail.id));
  return match ? match.messages : [targetEmail];
}
