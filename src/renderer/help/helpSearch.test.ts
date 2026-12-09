import { describe, expect, it } from 'vitest';
import { searchHelp } from './helpSearch';
import {
  HELP_ARTICLES,
  HELP_CATEGORIES,
  HELP_FAQS,
  HELP_START_HERE,
  getHelpArticle,
} from './helpContent';

describe('conteúdo da Central de Ajuda', () => {
  it('tem ids de artigo únicos', () => {
    const ids = HELP_ARTICLES.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('todo artigo pertence a uma categoria existente e toda categoria tem artigos', () => {
    const catIds = new Set(HELP_CATEGORIES.map((c) => c.id));
    for (const a of HELP_ARTICLES) expect(catIds.has(a.categoryId)).toBe(true);
    for (const c of HELP_CATEGORIES) {
      expect(HELP_ARTICLES.some((a) => a.categoryId === c.id)).toBe(true);
    }
  });

  it('artigos relacionados, destaques e FAQ apontam para artigos que existem', () => {
    for (const a of HELP_ARTICLES) {
      for (const r of a.related || []) expect(getHelpArticle(r), `${a.id} -> ${r}`).toBeDefined();
    }
    for (const id of HELP_START_HERE) expect(getHelpArticle(id)).toBeDefined();
    for (const f of HELP_FAQS) if (f.articleId) expect(getHelpArticle(f.articleId)).toBeDefined();
  });
});

describe('searchHelp', () => {
  it('retorna vazio para pesquisa vazia', () => {
    expect(searchHelp('   ')).toEqual([]);
  });

  it('encontra sem acento', () => {
    const ids = searchHelp('lixo eletronico').map((a) => a.id);
    expect(ids).toContain('sec-junk-why');
  });

  it('usa sinônimos populares', () => {
    expect(searchHelp('spam').map((a) => a.id)).toContain('sec-junk-why');
    expect(searchHelp('zap').map((a) => a.id)).toContain('apps-whatsapp');
  });

  it('tolera erro de digitação', () => {
    expect(searchHelp('asinatura').map((a) => a.id)).toContain('write-signature');
  });

  it('acha por começo de palavra', () => {
    expect(searchHelp('backu').map((a) => a.id)).toContain('bk-backup');
  });

  it('cai para "qualquer palavra" quando nenhuma combinação completa existe', () => {
    expect(searchHelp('zoom xyzabc').map((a) => a.id)).toContain('start-zoom');
  });
});
