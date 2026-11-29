import { describe, expect, it } from 'vitest';
import { isShrinkableDataUrl, shrinkSize } from './imageShrink';

describe('redução de imagens das configurações', () => {
  it('reduz mantendo a proporção e nunca aumenta', () => {
    expect(shrinkSize(1536, 1024, 300)).toEqual({ width: 300, height: 200 });
    expect(shrinkSize(4000, 3000, 256)).toEqual({ width: 256, height: 192 });
    expect(shrinkSize(200, 100, 600)).toEqual({ width: 200, height: 100 });
  });

  it('só redesenha formatos de imagem comuns (SVG e GIF animado ficam como estão)', () => {
    expect(isShrinkableDataUrl('data:image/png;base64,AAA')).toBe(true);
    expect(isShrinkableDataUrl('data:image/jpeg;base64,AAA')).toBe(true);
    expect(isShrinkableDataUrl('data:image/svg+xml;base64,AAA')).toBe(false);
    expect(isShrinkableDataUrl('data:image/gif;base64,AAA')).toBe(false);
  });
});
