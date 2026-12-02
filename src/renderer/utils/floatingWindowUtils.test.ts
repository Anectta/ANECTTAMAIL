import { describe, it, expect } from 'vitest';
import {
  computeInitialFloatingPosition,
  clampFloatingPosition,
} from './floatingWindowUtils';

describe('floatingWindowUtils', () => {
  it('centraliza a janela flutuante respeitando a margem superior da barra de título', () => {
    const pos = computeInitialFloatingPosition(1440, 900, 960, 680, 0);
    expect(pos).toEqual({ x: 240, y: 110 });
  });

  it('aplica deslocamento em cascata quando offsetIndex > 0', () => {
    const pos0 = computeInitialFloatingPosition(1440, 900, 960, 680, 0);
    const pos1 = computeInitialFloatingPosition(1440, 900, 960, 680, 1);
    expect(pos1.x).toBe(pos0.x + 28);
    expect(pos1.y).toBe(pos0.y + 28);
  });

  it('mantém a janela dentro dos limites quando a viewport é pequena', () => {
    const pos = computeInitialFloatingPosition(800, 600, 960, 680, 2);
    expect(pos.x).toBe(12);
    expect(pos.y).toBe(36);
  });

  it('limita o arraste mantendo parte da barra superior sempre alcançável', () => {
    const clampedTopLeft = clampFloatingPosition(-950, -50, 1280, 800, 960, 680);
    expect(clampedTopLeft.x).toBe(-800); // mantém 160px visíveis à esquerda
    expect(clampedTopLeft.y).toBe(32); // nunca sobe por baixo da TitleBar

    const clampedBottomRight = clampFloatingPosition(1250, 790, 1280, 800, 960, 680);
    expect(clampedBottomRight.x).toBe(1120); // mantém 160px visíveis à direita
    expect(clampedBottomRight.y).toBe(744); // mantém pelo menos 56px do rodapé
  });
});
