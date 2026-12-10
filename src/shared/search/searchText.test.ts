import { describe, expect, it } from 'vitest';
import {
  buildSearchExcerpt,
  findTermRanges,
  matchesAllTerms,
  normalizeSearch,
  parseSearchTerms,
  visibleBodyText,
} from './searchText';

const hit = (text: string, q: string) => matchesAllTerms(normalizeSearch(text), parseSearchTerms(q));

describe('regra de correspondência', () => {
  it('acha pelo começo da palavra, sem acento e sem maiúsculas', () => {
    expect(hit('Sua Superagent can now MAKE phone calls', 'make')).toBe(true);
    expect(hit('Segue a proposta revisada', 'propostas')).toBe(false);
    expect(hit('Segue as propostas revisadas', 'proposta')).toBe(true);
    expect(hit('Reunião amanhã', 'reuniao')).toBe(true);
  });

  it('não acha no meio de palavras', () => {
    expect(hit('O remake do filme', 'make')).toBe(false);
    expect(hit('Ótimo homemaker', 'make')).toBe(false);
  });

  it('exige todas as palavras', () => {
    expect(hit('Fatura de dezembro disponível', 'fatura dezembro')).toBe(true);
    expect(hit('Fatura de novembro disponível', 'fatura dezembro')).toBe(false);
  });

  it('pesquisa vazia não acha nada', () => {
    expect(hit('qualquer coisa', '   ')).toBe(false);
  });
});

describe('texto visível do corpo', () => {
  it('ignora links do texto simples', () => {
    const t = visibleBodyText({ body: 'Conheça o plano: https://click.exemplo.com/make/abc?utm=make www.make.com.br' });
    expect(hit(t, 'make')).toBe(false);
    expect(hit(t, 'plano')).toBe(true);
  });

  it('ignora o endereço dos links no HTML, mas mantém o texto do link', () => {
    const t = visibleBodyText({
      bodyHtml: '<p>Veja <a href="https://site.com/make-it">nosso catálogo</a></p>',
    });
    expect(hit(t, 'make')).toBe(false);
    expect(hit(t, 'catalogo')).toBe(true);
  });

  it('ignora pré-cabeçalho escondido e estilos', () => {
    const t = visibleBodyText({
      bodyHtml:
        '<style>.make{color:red}</style><div style="display:none;max-height:0">make money fast</div><p>Olá Carlos</p>',
    });
    expect(hit(t, 'make')).toBe(false);
    expect(hit(t, 'carlos')).toBe(true);
  });

  it('não esconde texto com fonte pequena mas visível (0.9em)', () => {
    const t = visibleBodyText({ bodyHtml: '<span style="font-size:0.9em">make it happen</span>' });
    expect(hit(t, 'make')).toBe(true);
  });

  it('mantém endereços de e-mail visíveis', () => {
    const t = visibleBodyText({ body: 'Fale com contato@empresa.com.br' });
    expect(hit(t, 'contato')).toBe(true);
  });
});

describe('destaque e trecho', () => {
  it('marca a posição no texto original, com acento', () => {
    const text = 'Reunião de amanhã';
    const ranges = findTermRanges(text, parseSearchTerms('reuniao'));
    expect(ranges).toEqual([[0, 7]]);
    expect(text.slice(0, 7)).toBe('Reunião');
  });

  it('não marca no meio da palavra', () => {
    expect(findTermRanges('remake make', ['make'])).toEqual([[7, 11]]);
  });

  it('monta um trecho em volta da palavra', () => {
    const long = `${'a '.repeat(100)}Vamos make it happen agora ${'b '.repeat(100)}`;
    const ex = buildSearchExcerpt(long, ['make'], 20)!;
    expect(ex).toContain('make');
    expect(ex.startsWith('… ')).toBe(true);
    expect(ex.endsWith(' …')).toBe(true);
    expect(ex.length).toBeLessThan(70);
  });

  it('sem a palavra, não há trecho', () => {
    expect(buildSearchExcerpt('nada aqui', ['make'])).toBeNull();
  });
});
