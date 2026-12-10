import MiniSearch from 'minisearch';
import { HELP_ARTICLES, HELP_CATEGORIES, HelpArticle, HelpBlock } from './helpContent';

/** Remove acentos, marcações ([[tecla]], **negrito**) e deixa em minúsculas. */
export const normalizeHelpText = (text: string): string =>
  String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\[\[|\]\]|\*\*/g, ' ')
    .toLowerCase();

/** Termos populares -> termo usado nos artigos. */
const SYNONYMS: Record<string, string> = {
  spam: 'lixo',
  junk: 'lixo',
  apagado: 'excluido',
  apagar: 'excluir',
  deletado: 'excluido',
  deletar: 'excluir',
  lixeira: 'excluidos',
  zap: 'whatsapp',
  whats: 'whatsapp',
  copia: 'backup',
  snooze: 'adiar',
  template: 'resposta',
  modelo: 'resposta',
  phishing: 'golpe',
  fraude: 'golpe',
  hotmail: 'outlook',
  letra: 'zoom',
  fonte: 'zoom',
  dark: 'escuro',
};

/** Palavras de pergunta que não ajudam a achar o artigo ("como faço para..."). */
const STOPWORDS = new Set([
  'como', 'onde', 'que', 'por', 'porque', 'pq', 'qual', 'quais', 'quando', 'de', 'do', 'da', 'dos', 'das',
  'em', 'no', 'na', 'nos', 'nas', 'um', 'uma', 'para', 'pra', 'com', 'meu', 'minha', 'meus', 'minhas',
  'eu', 'faco', 'fazer', 'posso', 'consigo', 'ajuda', 'se', 'os', 'as', 'ao', 'esta', 'isso', 'e',
]);

const blockText =(block: HelpBlock): string =>
  block.type === 'steps' || block.type === 'list' ? block.items.join(' ') : block.text;

interface IndexedArticle {
  id: string;
  title: string;
  summary: string;
  keywords: string;
  category: string;
  body: string;
}

let index: MiniSearch<IndexedArticle> | null = null;

const getIndex = (): MiniSearch<IndexedArticle> => {
  if (index) return index;
  const categoryName = new Map(HELP_CATEGORIES.map((c) => [c.id, c.name]));
  index = new MiniSearch<IndexedArticle>({
    fields: ['title', 'summary', 'keywords', 'category', 'body'],
    storeFields: ['id'],
    processTerm: (term) => {
      const t = normalizeHelpText(term).trim();
      return t.length > 1 ? t : null;
    },
    searchOptions: {
      prefix: true,
      fuzzy: 0.2,
      combineWith: 'AND',
      boost: { title: 4, keywords: 3, summary: 2, category: 1.5, body: 1 },
      processTerm: (term) => {
        const t = normalizeHelpText(term).trim();
        return t.length > 1 ? t : null;
      },
    },
  });
  index.addAll(
    HELP_ARTICLES.map((a) => ({
      id: a.id,
      title: a.title,
      summary: a.summary,
      keywords: a.keywords || '',
      category: categoryName.get(a.categoryId) || '',
      body: a.blocks.map(blockText).join(' '),
    }))
  );
  return index;
};

/** Pesquisa os artigos da ajuda (sem acento, com erros de digitação e sinônimos). */
export const searchHelp = (
  query: string,
  options: { limit?: number; strict?: boolean } = {}
): HelpArticle[] => {
  const { limit = 30, strict = false } = options;
  const tokens = normalizeHelpText(query)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
  if (tokens.length === 0) return [];
  const idx = getIndex();
  // Cada palavra vale por ela mesma OU pelo seu sinônimo; todas as palavras precisam aparecer.
  const perToken = tokens.map((t) =>
    SYNONYMS[t] && SYNONYMS[t] !== t ? { combineWith: 'OR' as const, queries: [t, SYNONYMS[t]] } : t
  );
  // Modo estrito (sugestão na pesquisa de e-mails): todas as palavras, sem tolerância a erro,
  // para não sugerir ajuda quando a pessoa só procura um nome ou assunto.
  let hits = strict
    ? idx.search({ combineWith: 'AND', queries: perToken }, { fuzzy: false })
    : idx.search({ combineWith: 'AND', queries: perToken });
  // Se nenhum artigo tem todas as palavras, mostra os que têm alguma.
  if (hits.length === 0 && !strict) hits = idx.search({ combineWith: 'OR', queries: perToken });
  const byId = new Map(HELP_ARTICLES.map((a) => [a.id, a]));
  return hits
    .map((h) => byId.get(String(h.id)))
    .filter((a): a is HelpArticle => Boolean(a))
    .slice(0, limit);
};
