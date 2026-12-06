import { describe, expect, it } from 'vitest';
import { stripExternalCssUrls } from './emailCssSanitizer';

describe('emailCssSanitizer — bloqueio de CSS Exfiltration inline', () => {
  it('remove background-image com URL externa preservando o restante do estilo', () => {
    const input =
      '<div style="color:#111; background-image: url(\'https://tracker.evil.com/px.gif\'); padding:8px;">Olá</div>';
    const res = stripExternalCssUrls(input);
    expect(res.blockedCssUrlsCount).toBe(1);
    expect(res.html).not.toContain('tracker.evil.com');
    expect(res.html).toContain('color:#111');
    expect(res.html).toContain('padding:8px');
    expect(res.html).toContain('background-image: none');
  });

  it('bloqueia URLs protocol-relative, file:// e expression()', () => {
    const input =
      '<td style="background: url(//evil.net/a.png); width: expression(alert(1)); font-size:14px;">ok</td>';
    const res = stripExternalCssUrls(input);
    expect(res.blockedCssUrlsCount).toBe(2);
    expect(res.html).not.toContain('evil.net');
    expect(res.html).not.toContain('alert(1)');
    expect(res.html).toContain('font-size:14px');
  });

  it('mantém imagens inline data:image/ sem requisições de rede', () => {
    const input =
      '<div style="background-image: url(data:image/png;base64,AAAA); color:#000;">logo</div>';
    const res = stripExternalCssUrls(input);
    expect(res.blockedCssUrlsCount).toBe(0);
    expect(res.html).toContain('data:image/png;base64,AAAA');
  });
});
