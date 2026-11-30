import { cleanInvisible } from './htmlText';

/**
 * Texto de e-mail sem códigos HTML (&nbsp;, &amp;, &aacute;...).
 *
 * Mensagens que só têm versão HTML viram texto tirando as tags; sem decodificar os códigos, o
 * resumo mostrava "Data: &nbsp; 28/10/2025 Horário: &nbsp; às 12h". TypeScript puro (sem
 * Electron/Node): usado no processo principal (importação e sincronização) e na tela.
 */

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  agrave: 'à', egrave: 'è', igrave: 'ì', ograve: 'ò', ugrave: 'ù',
  Agrave: 'À', Egrave: 'È', Igrave: 'Ì', Ograve: 'Ò', Ugrave: 'Ù',
  acirc: 'â', ecirc: 'ê', icirc: 'î', ocirc: 'ô', ucirc: 'û',
  Acirc: 'Â', Ecirc: 'Ê', Icirc: 'Î', Ocirc: 'Ô', Ucirc: 'Û',
  atilde: 'ã', otilde: 'õ', ntilde: 'ñ', Atilde: 'Ã', Otilde: 'Õ', Ntilde: 'Ñ',
  auml: 'ä', euml: 'ë', iuml: 'ï', ouml: 'ö', uuml: 'ü',
  Auml: 'Ä', Euml: 'Ë', Iuml: 'Ï', Ouml: 'Ö', Uuml: 'Ü',
  ccedil: 'ç', Ccedil: 'Ç', ordm: 'º', ordf: 'ª', deg: '°', sect: '§',
  copy: '©', reg: '®', trade: '™', euro: '€', pound: '£', cent: '¢',
  ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·',
  laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„',
  times: '×', divide: '÷', plusmn: '±', frac12: '½', frac14: '¼', frac34: '¾', iexcl: '¡', iquest: '¿',
};

/** Decodifica os códigos HTML do texto (mantém as quebras de linha). */
export function decodeHtmlEntities(text: string): string {
  if (!text || text.indexOf('&') < 0) return text || '';
  // Códigos numéricos, &nbsp; e invisíveis; depois os nomeados (o &amp; por último, para não decodificar duas vezes)
  return cleanInvisible(text)
    .replace(/&([a-zA-Z][a-zA-Z0-9]{1,8});/g, (m, name: string) => (name === 'amp' ? m : NAMED[name] ?? m))
    .replace(/&amp;/g, '&');
}

/** Resumo de uma linha: sem códigos HTML, espaços invisíveis nem espaços repetidos. */
export function cleanPreviewText(text?: string | null): string {
  if (!text) return '';
  return decodeHtmlEntities(text).replace(/\s+/g, ' ').trim();
}
