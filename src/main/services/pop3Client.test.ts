import { describe, expect, it } from 'vitest';
import { unstuffPop3Lines } from './pop3Client';

describe('POP3: ponto extra no começo da linha (RFC 1939)', () => {
  it('tira o ponto que o servidor acrescentou', () => {
    // Linha "quebrada" do HTML (quoted-printable) que começa com ".ohub.com.br"
    const wire = '<a href=3D"https://www.=\r\n..ohub.com.br/gerenciador">\r\nfim';
    expect(unstuffPop3Lines(wire)).toBe('<a href=3D"https://www.=\r\n.ohub.com.br/gerenciador">\r\nfim');
  });

  it('linha que era ".." no e-mail original continua ".."', () => {
    expect(unstuffPop3Lines('a\r\n...\r\nb')).toBe('a\r\n..\r\nb');
  });

  it('primeira linha também é tratada', () => {
    expect(unstuffPop3Lines('..x\r\ny')).toBe('.x\r\ny');
  });

  it('pontos no meio da linha não mudam', () => {
    const s = 'Visite www.site.com.br... ok\r\nfim.';
    expect(unstuffPop3Lines(s)).toBe(s);
  });
});
