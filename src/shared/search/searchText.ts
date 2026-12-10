/**
 * Regras da pesquisa de e-mails, iguais no índice (processo principal) e na lista (renderer).
 * TypeScript puro: sem Electron, sem Node, sem React.
 *
 * - Só conta o texto que a pessoa VÊ: sem links (endereços http/www), sem estilos e sem
 *   blocos escondidos (pré-cabeçalho com display:none etc.).
 * - Cada palavra pesquisada precisa aparecer no INÍCIO de uma palavra do e-mail
 *   ("proposta" acha "propostas", mas "make" não acha "remake"), sem ligar para acentos.
 * - Todas as palavras pesquisadas precisam aparecer.
 */
import { cleanInvisible, htmlToText, stripCss } from '../text/htmlText';

/** Minúsculas e sem acentos. */
export const normalizeSearch = (text: string): string =>
  String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Palavras da pesquisa, já normalizadas (no máximo 12). */
export function parseSearchTerms(query: string): string[] {
  return normalizeSearch(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 12);
}

// Estilo que esconde o conteúdo (pré-cabeçalhos de newsletter, textos de rastreio).
const HIDDEN_STYLE =
  String.raw`(?:display\s*:\s*none|visibility\s*:\s*hidden|(?:max-height|font-size|opacity)\s*:\s*0(?![.\d]))`;
const HIDDEN_ELEMENT_RE = new RegExp(
  String.raw`<(div|span|p|td|table|font|center)\b(?=[^>]*style\s*=\s*["'][^"']*${HIDDEN_STYLE})[^>]*>[\s\S]*?<\/\1\s*>`,
  'gi'
);
const URL_RE = /<?\b(?:https?:\/\/|www\.)[^\s<>"')\]]+>?/gi;

/** Texto visível do corpo do e-mail (sem links, estilos e blocos escondidos). */
export function visibleBodyText(email: { body?: string; bodyHtml?: string }): string {
  const html = email.bodyHtml && email.bodyHtml.trim() ? email.bodyHtml : '';
  const raw = html ? htmlToText(html.replace(HIDDEN_ELEMENT_RE, ' ')) : String(email.body || '');
  return stripCss(cleanInvisible(raw))
    .replace(URL_RE, ' ')
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/** Tira só os links (para prévias/resumos que já são texto). */
export const stripLinks = (text: string): string => String(text || '').replace(URL_RE, ' ');

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termRe = (term: string) => new RegExp(String.raw`(?:^|[^\p{L}\p{N}])${escapeRe(term)}`, 'u');

/** Todas as palavras aparecem no início de alguma palavra do texto (já normalizado)? */
export function matchesAllTerms(normalizedText: string, terms: string[]): boolean {
  if (terms.length === 0) return false;
  return terms.every((t) => termRe(t).test(normalizedText));
}

/**
 * Trechos do texto ORIGINAL onde as palavras pesquisadas aparecem (início de palavra),
 * para destacar na tela. Retorna [início, fim) já sem sobreposição, em ordem.
 */
export function findTermRanges(text: string, terms: string[]): Array<[number, number]> {
  if (!text || terms.length === 0) return [];
  // Normaliza letra a letra guardando a posição original de cada caractere.
  let norm = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const n = normalizeSearch(text[i]);
    for (let k = 0; k < n.length; k++) {
      norm += n[k];
      map.push(i);
    }
  }
  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    const re = new RegExp(String.raw`(^|[^\p{L}\p{N}])(${escapeRe(term)})`, 'gu');
    let m: RegExpExecArray | null;
    while ((m = re.exec(norm))) {
      const startNorm = m.index + m[1].length;
      const endNorm = startNorm + m[2].length;
      ranges.push([map[startNorm], map[endNorm - 1] + 1]);
      if (re.lastIndex === m.index) re.lastIndex++;
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  return merged;
}

/** Trecho curto do texto em volta da 1ª palavra encontrada (para mostrar por que o e-mail apareceu). */
export function buildSearchExcerpt(text: string, terms: string[], radius = 70): string | null {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  const ranges = findTermRanges(flat, terms);
  if (ranges.length === 0) return null;
  const [s, e] = ranges[0];
  let from = Math.max(0, s - radius);
  let to = Math.min(flat.length, e + radius);
  if (from > 0) {
    const sp = flat.indexOf(' ', from);
    if (sp >= 0 && sp < s) from = sp + 1;
  }
  if (to < flat.length) {
    const sp = flat.lastIndexOf(' ', to);
    if (sp > e) to = sp;
  }
  return `${from > 0 ? '… ' : ''}${flat.slice(from, to)}${to < flat.length ? ' …' : ''}`;
}
