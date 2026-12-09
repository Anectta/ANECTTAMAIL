import type { EmailItem } from '@/types/email';
import { getEmailTimestampMs } from './dateSortUtils';

export interface RagCitation {
  index: number;
  id: string;
  subject: string;
  sender: string;
  senderEmail: string;
  dateStr: string;
  folder: string;
}

const DAY_MS = 86_400_000;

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

const HTML_ENTITY_MAP: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  aacute: 'á',
  agrave: 'à',
  atilde: 'ã',
  acirc: 'â',
  eacute: 'é',
  ecirc: 'ê',
  iacute: 'í',
  oacute: 'ó',
  otilde: 'õ',
  ocirc: 'ô',
  uacute: 'ú',
  ccedil: 'ç',
  Aacute: 'Á',
  Agrave: 'À',
  Atilde: 'Ã',
  Acirc: 'Â',
  Eacute: 'É',
  Ecirc: 'Ê',
  Iacute: 'Í',
  Oacute: 'Ó',
  Otilde: 'Õ',
  Ocirc: 'Ô',
  Uacute: 'Ú',
  Ccedil: 'Ç',
};

function foldAccents(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function decodeHtmlEntities(text: string): string {
  return String(text || '')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : ' ';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => HTML_ENTITY_MAP[name] ?? full);
}

function cleanEmailTextForRag(text: string): string {
  const withoutTags = String(text || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<https?:\/\/[^\s>]{45,}>/gi, '[link]')
    .replace(/https?:\/\/[^\s<>()"]{45,}/gi, '[link]')
    .replace(/data:[^\s<>()"]{45,}/gi, '[dados]')
    .replace(/[A-Za-z0-9+/=_-]{80,}/g, '[codigo]')
    .replace(/<\/?[a-z][a-z0-9:-]*(?:\s+[^>]*)?\/?>/gi, ' ');

  return decodeHtmlEntities(withoutTags)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatCitationDate(email: EmailItem): string {
  const ts = getEmailTimestampMs(email);
  if (ts > 0) {
    const d = new Date(ts);
    const datePart = d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const timePart = d.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${datePart} ${timePart}`;
  }
  return (email.timestamp || email.dateStr || '').trim();
}

function recencyBonusForTimestamp(ts: number, nowMs: number): number {
  if (!ts || ts <= 0) return 0;
  const ageDays = Math.max(0, (nowMs - ts) / DAY_MS);
  if (ageDays <= 7) return 8;
  if (ageDays <= 30) return 6;
  if (ageDays <= 90) return 4;
  if (ageDays <= 365) return 2;
  return 0;
}

function extractFocusedExcerpt(text: string, keywords: string[], budget: number): string {
  if (text.length <= budget) return text;
  if (keywords.length > 0) {
    const folded = foldAccents(text);
    let bestIdx = -1;
    for (const kw of keywords) {
      const idx = folded.indexOf(kw);
      if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
        bestIdx = idx;
      }
    }
    if (bestIdx > Math.floor(budget * 0.45)) {
      const start = Math.max(0, bestIdx - Math.floor(budget * 0.25));
      const slice = text.slice(start, start + Math.max(80, budget - 20)).trim();
      return `${start > 0 ? '[...] ' : ''}${slice} [...]`;
    }
  }
  return `${text.slice(0, Math.max(80, budget - 15)).trim()} [...]`;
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
 * Combina o ranking do MiniSearch (`ftsIds`), correspondência de termos e bônus de recência para priorizar os e-mails mais relevantes e atuais.
 */
export function rankEmailsForQuestion(
  question: string,
  candidates: EmailItem[],
  ftsIds: string[] | null,
  maxResults = 8,
  nowMs = Date.now()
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

    let matchScore = 0;
    const ftsRank = ftsRankMap.get(email.id);
    if (ftsRank !== undefined) {
      matchScore += 16 + Math.max(0, 10 - Math.floor(ftsRank / 3));
    }

    if (keywords.length > 0) {
      const subjectFold = foldAccents(email.subject || '');
      const senderFold = foldAccents(`${email.sender || ''} ${email.senderEmail || ''} ${email.recipient || ''}`);
      const attachmentsFold = foldAccents(
        (email.attachments || []).map((a) => a.name || '').join(' ')
      );
      const bodyFold = foldAccents(`${email.snippet || ''} ${email.body || ''}`);

      for (const kw of keywords) {
        if (subjectFold.includes(kw)) matchScore += 8;
        if (senderFold.includes(kw)) matchScore += 5;
        if (attachmentsFold.includes(kw)) matchScore += 4;
        if (bodyFold.includes(kw)) {
          let count = 0;
          let pos = 0;
          while ((pos = bodyFold.indexOf(kw, pos)) !== -1 && count < 3) {
            count++;
            pos += kw.length;
          }
          matchScore += count * 2;
        }
      }
    }

    if (matchScore > 0) {
      const ts = getEmailTimestampMs(email);
      const totalScore = matchScore + recencyBonusForTimestamp(ts, nowMs);
      scored.push({
        email,
        score: totalScore,
        ts,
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
  maxChars = 3200,
  question?: string
): { contextText: string; citations: RagCitation[] } {
  if (!sources || sources.length === 0) {
    return { contextText: '', citations: [] };
  }

  const keywords = question ? extractRagKeywords(question) : [];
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

    const cleanSnippet = cleanEmailTextForRag(email.snippet || '');
    const cleanBody = cleanEmailTextForRag(rawContent);
    const bodyExcerpt = extractFocusedExcerpt(cleanBody, keywords, perEmailBudget);

    let combinedContent = bodyExcerpt;
    if (
      cleanSnippet &&
      cleanSnippet.length >= 12 &&
      !foldAccents(bodyExcerpt).includes(foldAccents(cleanSnippet.slice(0, 40)))
    ) {
      const prefix = `Prévia: ${cleanSnippet.slice(0, 140).trim()}`;
      if (prefix.length + 2 + combinedContent.length <= perEmailBudget) {
        combinedContent = `${prefix}\n${combinedContent}`;
      } else {
        const remainingBudget = Math.max(80, perEmailBudget - prefix.length - 1);
        combinedContent = `${prefix}\n${extractFocusedExcerpt(cleanBody, keywords, remainingBudget)}`;
      }
    }

    const attNames = (email.attachments || [])
      .map((a) => (a.name || '').trim())
      .filter(Boolean)
      .slice(0, 5)
      .join(', ');

    const formattedDate = formatCitationDate(email);
    const header =
      `[${num}] De: ${email.sender || email.senderEmail || 'Desconhecido'}` +
      (email.senderEmail ? ` <${email.senderEmail}>` : '') +
      ` | Data: ${formattedDate || '-'}` +
      `\nAssunto: ${email.subject || '(Sem assunto)'}` +
      (attNames ? `\nAnexos: ${attNames}` : '');

    blocks.push(`${header}\n${combinedContent || '(Sem texto)'}`);

    citations.push({
      index: num,
      id: email.id,
      subject: email.subject || '(Sem assunto)',
      sender: email.sender || email.senderEmail || 'Remetente',
      senderEmail: email.senderEmail || '',
      dateStr: formattedDate,
      folder: String(email.folder || 'inbox'),
    });
  });

  let contextText = blocks.join('\n\n---\n\n');
  if (contextText.length > safeLimit) {
    contextText = contextText.slice(0, safeLimit).trim();
  }

  return { contextText, citations };
}
