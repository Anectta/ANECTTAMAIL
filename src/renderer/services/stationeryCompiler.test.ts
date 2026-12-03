import { describe, expect, it } from 'vitest';
import { compileToInlineHtml } from './stationeryCompiler';

describe('HTML do e-mail enviado', () => {
  it('o texto começa na margem esquerda (a coluna não é centralizada)', () => {
    const html = compileToInlineHtml({ text: 'Olá,\n\nTudo certo.', signature: '' } as any);
    expect(html).not.toMatch(/margin:\s*0 auto/);
    expect(html).toContain('<div style="max-width: 620px;">');
    expect(html).toContain('Olá,');
  });

  it('normaliza texto cinza claro sobre fundo branco mantendo azul legível intacto', () => {
    const html = compileToInlineHtml({
      text: 'Prezada Lena',
      bodyHtml:
        '<p><span style="color: rgb(229, 231, 235)">Prezada Lena</span> <span style="color: #0284c7">PAGAMENTO ANUAL</span></p>',
      stationeryId: 'clean',
      senderName: 'Teste',
      senderEmail: 'teste@anectta.com.br',
    });
    expect(html).toContain('color: #1e293b');
    expect(html).not.toContain('rgb(229, 231, 235)');
    expect(html).toMatch(/#0284c7|rgb\(2,\s*132,\s*199\)/i);
  });
});
