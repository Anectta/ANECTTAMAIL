import { describe, expect, it } from 'vitest';
import { compileToInlineHtml } from './stationeryCompiler';

describe('HTML do e-mail enviado', () => {
  it('o texto começa na margem esquerda (a coluna não é centralizada)', () => {
    const html = compileToInlineHtml({ text: 'Olá,\n\nTudo certo.', signature: '' } as any);
    expect(html).not.toMatch(/margin:\s*0 auto/);
    expect(html).toContain('<div style="max-width: 620px;">');
    expect(html).toContain('Olá,');
  });
});
