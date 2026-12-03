import { describe, it, expect } from 'vitest';
import { computeCenteredDialogPosition } from './useDraggableDialog';

describe('useDraggableDialog', () => {
  it('centraliza horizontalmente o diálogo na altura inicial informada', () => {
    const pos = computeCenteredDialogPosition(1440, 900, 672, 64);
    expect(pos).toEqual({ x: 384, y: 64 });
  });

  it('respeita margem lateral mínima de 16px quando a viewport é estreita', () => {
    const pos = computeCenteredDialogPosition(500, 700, 672, 64);
    expect(pos).toEqual({ x: 16, y: 64 });
  });

  it('limita a posição vertical dentro dos limites da viewport', () => {
    const clampedTop = computeCenteredDialogPosition(1280, 800, 576, 10);
    expect(clampedTop.y).toBe(32);

    const clampedSmallHeight = computeCenteredDialogPosition(1280, 100, 576, 80);
    expect(clampedSmallHeight.y).toBe(44);
  });
});
