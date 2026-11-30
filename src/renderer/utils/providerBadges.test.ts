import { describe, expect, it } from 'vitest';
import { MAIN_PROVIDER_BADGES, isMainProviderId } from './providerBadges';

/** Contraste do texto branco sobre a cor (fórmula da WCAG). */
const contrastWithWhite = (hex: string) => {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
  return 1.05 / (lum + 0.05);
};

describe('selos dos provedores principais', () => {
  const entries = Object.entries(MAIN_PROVIDER_BADGES);

  it('cada selo tem 2–3 caracteres e uma cor própria', () => {
    expect(entries).toHaveLength(9);
    for (const [, b] of entries) {
      expect(b.badge.length).toBeGreaterThanOrEqual(2);
      expect(b.badge.length).toBeLessThanOrEqual(3);
      expect(b.color).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(new Set(entries.map(([, b]) => b.color)).size).toBe(entries.length);
    expect(new Set(entries.map(([, b]) => b.badge)).size).toBe(entries.length);
  });

  it('texto branco legível em todos os selos (contraste mínimo 4,5:1)', () => {
    for (const [id, b] of entries) {
      expect(contrastWithWhite(b.color), id).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('isMainProviderId reconhece só os provedores principais', () => {
    expect(isMainProviderId('gmail')).toBe(true);
    expect(isMainProviderId('aol')).toBe(true);
    expect(isMainProviderId('manual')).toBe(false);
    expect(isMainProviderId('zoho')).toBe(false);
    expect(isMainProviderId('toString')).toBe(false);
    expect(isMainProviderId(null)).toBe(false);
    expect(isMainProviderId('')).toBe(false);
  });
});
