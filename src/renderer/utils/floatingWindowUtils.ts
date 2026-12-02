export interface FloatingSize {
  width: number;
  height: number;
}

export interface FloatingPosition {
  x: number;
  y: number;
}

const MIN_TOP_Y = 36;
const MIN_MARGIN_X = 12;
const MIN_VISIBLE_X = 160;
const MIN_BOTTOM_CLEARANCE = 56;

/**
 * Calcula a posição inicial centralizada para uma janela flutuante,
 * aplicando um pequeno deslocamento em cascata quando há múltiplas janelas abertas.
 */
export function computeInitialFloatingPosition(
  viewportW: number,
  viewportH: number,
  winW: number,
  winH: number,
  offsetIndex = 0
): FloatingPosition {
  const cascade = Math.max(0, offsetIndex) * 28;
  const maxX = Math.max(MIN_MARGIN_X, viewportW - winW - MIN_MARGIN_X);
  const maxY = Math.max(MIN_TOP_Y, viewportH - winH - MIN_MARGIN_X);

  const centeredX = Math.round((viewportW - winW) / 2) + cascade;
  const centeredY = Math.round((viewportH - winH) / 2) + cascade;

  return {
    x: Math.min(maxX, Math.max(MIN_MARGIN_X, centeredX)),
    y: Math.min(maxY, Math.max(MIN_TOP_Y, centeredY)),
  };
}

/**
 * Garante que a barra superior da janela flutuante permaneça acessível
 * dentro da área visível da janela principal ao arrastar ou redimensionar.
 */
export function clampFloatingPosition(
  x: number,
  y: number,
  viewportW: number,
  viewportH: number,
  winW: number,
  _winH: number
): FloatingPosition {
  const minX = -(winW - Math.min(MIN_VISIBLE_X, winW));
  const maxX = Math.max(minX, viewportW - Math.min(MIN_VISIBLE_X, winW));
  const minY = 32;
  const maxY = Math.max(minY, viewportH - MIN_BOTTOM_CLEARANCE);

  return {
    x: Math.round(Math.min(maxX, Math.max(minX, x))),
    y: Math.round(Math.min(maxY, Math.max(minY, y))),
  };
}
