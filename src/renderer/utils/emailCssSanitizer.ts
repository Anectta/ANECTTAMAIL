/**
 * Neutraliza URLs externas, `@import` e `expression(...)` dentro de atributos `style="..."`
 * em HTML de e-mails já sanitizado pelo DOMPurify, impedindo CSS Exfiltration e
 * tracking silencioso via `background-image: url(...)`.
 */
export function stripExternalCssUrls(html: string): {
  html: string;
  blockedCssUrlsCount: number;
} {
  if (!html) return { html: '', blockedCssUrlsCount: 0 };

  let blockedCssUrlsCount = 0;

  const cleanStyleValue = (styleValue: string): string => {
    let next = styleValue;

    // Bloqueia url(...) externos/relativos/protocolos dentro de style inline
    // (mantém apenas data:image/ inline sem requisição de rede).
    next = next.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (_m, _q, rawTarget: string) => {
      const target = String(rawTarget || '')
        .replace(/[\u0000-\u001f\u007f\s]/g, '')
        .toLowerCase();
      if (target.startsWith('data:image/')) {
        return _m;
      }
      blockedCssUrlsCount += 1;
      return 'none';
    });

    // Bloqueia image-set(...) externo, expression(...) legado e @import embutido
    next = next.replace(/image-set\s*\([^)]*\)/gi, () => {
      blockedCssUrlsCount += 1;
      return 'none';
    });
    next = next.replace(/expression\s*\([^)]*\)/gi, () => {
      blockedCssUrlsCount += 1;
      return 'none';
    });
    next = next.replace(/@import\b[^;"]*;?/gi, () => {
      blockedCssUrlsCount += 1;
      return '';
    });

    return next;
  };

  const sanitized = html.replace(
    /(\bstyle\s*=\s*)(["'])([\s\S]*?)\2/gi,
    (_full, prefix: string, quote: string, value: string) =>
      `${prefix}${quote}${cleanStyleValue(value)}${quote}`
  );

  return { html: sanitized, blockedCssUrlsCount };
}
