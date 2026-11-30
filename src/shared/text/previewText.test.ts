import { describe, expect, it } from 'vitest';
import { cleanPreviewText, decodeHtmlEntities } from './previewText';

describe('resumo do e-mail sem códigos HTML', () => {
  it('o caso do print: &nbsp; vira espaço', () => {
    expect(cleanPreviewText('Data: &nbsp; 28/10/2025 Horário: &nbsp; às 12h Hospital: &nbsp; Badim Médico: &nbsp;Dr. X')).toBe(
      'Data: 28/10/2025 Horário: às 12h Hospital: Badim Médico: Dr. X'
    );
    expect(cleanPreviewText('Dia 21/10/2025 às 12h&nbsp; Mudar data&nbsp;')).toBe('Dia 21/10/2025 às 12h Mudar data');
  });

  it('acentos, aspas e números', () => {
    expect(cleanPreviewText('Cirurgi&atilde;o &amp; equipe &ndash; &quot;OK&quot; &#233; &#x2713; n&ordm; 5')).toBe(
      'Cirurgião & equipe – "OK" é ✓ nº 5'
    );
  });

  it('não decodifica duas vezes e mantém o que não é código', () => {
    expect(decodeHtmlEntities('&amp;nbsp; literal')).toBe('&nbsp; literal');
    expect(decodeHtmlEntities('R&D e &naoexiste; ficam')).toBe('R&D e &naoexiste; ficam');
  });

  it('mantém as quebras de linha no corpo', () => {
    expect(decodeHtmlEntities('linha 1&nbsp;\nlinha 2')).toBe('linha 1 \nlinha 2');
  });

  it('vazio', () => {
    expect(cleanPreviewText(undefined)).toBe('');
    expect(cleanPreviewText('')).toBe('');
  });
});
