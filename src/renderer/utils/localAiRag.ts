import type { EmailItem } from '@/types/email';

export interface RagCitation {
  index: number;
  id: string;
  subject: string;
  sender: string;
  senderEmail: string;
  dateStr: string;
  folder: string;
}

const STOPWORDS = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'da', 'do', 'das', 'dos',
  'em', 'na', 'no', 'nas', 'nos', 'por', 'para', 'pra', 'pro', 'com', 'sem', 'sob', 'sobre',
  'e', 'ou', 'que', 'qual', 'quais', 'quando', 'onde', 'como', 'quem', 'porque', 'porquê',
  'este', 'esta', 'estes', 'estas', 'esse', 'essa', 'esses', 'essas', 'isso', 'isto', 'aquilo',
  'meu', 'minha', 'meus', 'minhas', 'seu', 'sua', 'seus', 'suas', 'nosso', 'nossa',
  'foi', 'foram', 'era', 'sao', 'ser', 'esta', 'estao', 'tem', 'tenho', 'teve', 'tinha',
  'há', 'ha', 'houve', 'faz', 'fazer', 'fez', 'mais', 'menos', 'muito', 'muita', 'algum',
  'alguma', 'alguns', 'algumas', 'todo', 'toda', 'todos', 'todas', 'ja', 'já', 'ainda',
  'aqui', 'ali', 'la', 'entre', 'apos', 'antes', 'depois', 'ate', 'durante',
  'email', 'emails', 'e-mail', 'e-mails', 'mensagem', 'mensagens', 'caixa', 'entrada',
  'what', 'when', 'where', 'which', 'who', 'how', 'the', 'and', 'for', 'with', 'from', 'about',
]);

function foldAccents(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function cleanEmailTextForRag(text: string): string {
  return String(text || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<https?:\/\/[^\s>]{45,}>/gi, '[link]')
    .replace(/https?:\/\/[^\s<>()"]{45,}/gi, '[link]')
    .replace(/data:[^\s<>()"]{45,}/gi, '[dados]')
    .replace(/[A-Za-z0-9+/=_-]{80,}/g, '[codigo]')
    .replace(/<\/?[a-z][a-z0-9:-]*(?:\s+[^>]*)?\/?>/gi, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extrai até 8 palavras-chave relevantes de uma pergunta em português/inglês para consultar o MiniSearch.
 */
export function extractRagKeywords(question: string): string[] {
  const folded = foldAccents(question);
  const rawTokens = folded
    .replace(/[^\p{L}\p{N}@._-]+/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const unique: string[] = [];
  for (const tok of rawTokens) {
    if (STOPWORDS.has(tok)) continue;
    if (!unique.includes(tok)) {
      unique.push(tok);
      if (unique.length >= 8) break;
    }
  }

  if (unique.length > 0) return unique;

  const fallback: string[] = [];
  for (const tok of rawTokens) {
    if (!fallback.includes(tok)) {
      fallback.push(tok);
      if (fallback.length >= 8) break;
    }
  }
  return fallback;
}

/**
 * Combina o ranking do MiniSearch (`ftsIds`) com correspondência local para selecionar os melhores e-mails de contexto.
 */
export function rankEmailsForQuestion(
  question: string,
  candidates: EmailItem[],
  ftsIds: string[] | null,
  maxResults = 5
): EmailItem[] {
  const keywords = extractRagKeywords(question);
  const ftsRankMap = new Map<string, number>();
  if (Array.isArray(ftsIds)) {
    ftsIds.forEach((id, idx) => {
      if (id && !ftsRankMap.has(id)) {
        ftsRankMap.set(id, idx);
      }
    });
  }

  const scored: Array<{ email: EmailItem; score: number; ts: number }> = [];

  for (const email of candidates) {
    if (!email || email.folder === 'trash' || email.folder === 'junk') continue;

    let score = 0;
    const ftsRank = ftsRankMap.get(email.id);
    if (ftsRank !== undefined) {
      score += Math.max(10, (25 - Math.min(ftsRank, 24)) * 3);
    }

    if (keywords.length > 0) {
      const subjectFold = foldAccents(email.subject || '');
      const senderFold = foldAccents(`${email.sender || ''} ${email.senderEmail || ''} ${email.recipient || ''}`);
      const attachmentsFold = foldAccents(
        (email.attachments || []).map((a) => a.name || '').join(' ')
      );
      const bodyFold = foldAccents(`${email.snippet || ''} ${email.body || ''}`);

      for (const kw of keywords) {
        if (subjectFold.includes(kw)) score += 6;
        if (senderFold.includes(kw)) score += 5;
        if (attachmentsFold.includes(kw)) score += 4;
        if (bodyFold.includes(kw)) score += 2;
      }
    }

    if (score > 0) {
      const parsedTs = email.timestamp ? Date.parse(email.timestamp) : 0;
      scored.push({
        email,
        score,
        ts: Number.isFinite(parsedTs) ? parsedTs : 0,
      });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.ts - a.ts;
  });

  return scored.slice(0, Math.max(1, maxResults)).map((s) => s.email);
}

/**
 * Monta o bloco textual numerado `[1]..[N]` e a lista de citações clicáveis dentro do teto `maxChars`.
 */
export function buildRagContextBlock(
  sources: EmailItem[],
  bodiesById?: Record<string, { body?: string; bodyHtml?: string }>,
  maxChars = 3200
): { contextText: string; citations: RagCitation[] } {
  if (!sources || sources.length === 0) {
    return { contextText: '', citations: [] };
  }

  const safeLimit = Math.max(300, maxChars);
  const perEmailBudget = Math.max(180, Math.floor((safeLimit - sources.length * 90) / sources.length));
  const blocks: string[] = [];
  const citations: RagCitation[] = [];

  sources.forEach((email, idx) => {
    const num = idx + 1;
    const loaded = bodiesById?.[email.id];
    const rawContent =
      (loaded?.body || '').trim() ||
      (email.body || '').trim() ||
      (loaded?.bodyHtml ? cleanEmailTextForRag(loaded.bodyHtml) : '') ||
      (email.bodyHtml ? cleanEmailTextForRag(email.bodyHtml) : '') ||
      (email.snippet || '').trim();

    let cleanContent = cleanEmailTextForRag(rawContent);
    if (cleanContent.length > perEmailBudget) {
      cleanContent = `${cleanContent.slice(0, Math.max(80, perEmailBudget - 15)).trim()} [...]`;
    }

    const attNames = (email.attachments || [])
      .map((a) => (a.name || '').trim())
      .filter(Boolean)
      .slice(0, 5)
      .join(', ');

    const header =
      `[${num}] De: ${email.sender || email.senderEmail || 'Desconhecido'}` +
      (email.senderEmail ? ` <${email.senderEmail}>` : '') +
      ` | Data: ${email.dateStr || email.timestamp || '-'}` +
      `\nAssunto: ${email.subject || '(Sem assunto)'}` +
      (attNames ? `\nAnexos: ${attNames}` : '');

    blocks.push(`${header}\n${cleanContent || '(Sem texto)'}`);

    citations.push({
      index: num,
      id: email.id,
      subject: email.subject || '(Sem assunto)',
      sender: email.sender || email.senderEmail || 'Remetente',
      senderEmail: email.senderEmail || '',
      dateStr: email.dateStr || '',
      folder: String(email.folder || 'inbox'),
    });
  });

  let contextText = blocks.join('\n\n---\n\n');
  if (contextText.length > safeLimit) {
    contextText = contextText.slice(0, safeLimit).trim();
  }

  return { contextText, citations };
}
