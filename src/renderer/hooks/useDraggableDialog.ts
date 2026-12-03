import { useCallback, useEffect, useRef, useState } from 'react';
import { clampFloatingPosition, type FloatingPosition } from '../utils/floatingWindowUtils';

function getViewportSize() {
  if (typeof window === 'undefined') {
    return { w: 1280, h: 800 };
  }
  return { w: window.innerWidth, h: window.innerHeight };
}

/**
 * Calcula a posição inicial horizontalmente centralizada para um diálogo flutuante,
 * respeitando margem lateral mínima e os limites da área visível.
 */
export function computeCenteredDialogPosition(
  viewportW: number,
  viewportH: number,
  dialogW: number,
  top: number
): FloatingPosition {
  const effectiveW = Math.min(dialogW, Math.max(280, viewportW - 32));
  const x = Math.max(16, Math.round((viewportW - effectiveW) / 2));
  return clampFloatingPosition(x, top, viewportW, viewportH, effectiveW, 400);
}

interface UseDraggableDialogOptions {
  defaultWidth: number;
  initialTop: number;
}

const INTERACTIVE_TARGET_SELECTOR = 'button, input, select, textarea, a, [role="button"]';

/**
 * Gerencia arraste livre pelo cabeçalho, recuo aos limites da janela e
 * fechamento seguro pelo backdrop (sem disparar ao soltar um arraste fora do diálogo).
 */
export function useDraggableDialog({ defaultWidth, initialTop }: UseDraggableDialogOptions) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const backdropMouseDownRef = useRef(false);

  const [position, setPosition] = useState<FloatingPosition>(() => {
    const vp = getViewportSize();
    return computeCenteredDialogPosition(vp.w, vp.h, defaultWidth, initialTop);
  });
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      const vp = getViewportSize();
      const w = dialogRef.current?.offsetWidth || defaultWidth;
      const h = dialogRef.current?.offsetHeight || 400;
      setPosition((prev) => clampFloatingPosition(prev.x, prev.y, vp.w, vp.h, w, h));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [defaultWidth]);

  useEffect(() => {
    if (!isDragging) return;
    const handleMouseMove = (e: MouseEvent) => {
      const origin = dragOriginRef.current;
      if (!origin) return;
      const vp = getViewportSize();
      const w = dialogRef.current?.offsetWidth || defaultWidth;
      const h = dialogRef.current?.offsetHeight || 400;
      const nextX = origin.originX + (e.clientX - origin.startX);
      const nextY = origin.originY + (e.clientY - origin.startY);
      setPosition(clampFloatingPosition(nextX, nextY, vp.w, vp.h, w, h));
    };
    const handleMouseUp = () => {
      dragOriginRef.current = null;
      setIsDragging(false);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, defaultWidth]);

  const recenter = useCallback(() => {
    const vp = getViewportSize();
    const w = dialogRef.current?.offsetWidth || defaultWidth;
    setPosition(computeCenteredDialogPosition(vp.w, vp.h, w, initialTop));
  }, [defaultWidth, initialTop]);

  const handleHeaderMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_TARGET_SELECTOR)) return;
    e.preventDefault();
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: position.x,
      originY: position.y,
    };
    setIsDragging(true);
  };

  const handleHeaderDoubleClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_TARGET_SELECTOR)) return;
    recenter();
  };

  const getBackdropProps = (onClose: () => void) => ({
    onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => {
      backdropMouseDownRef.current = e.target === e.currentTarget;
    },
    onClick: (e: React.MouseEvent<HTMLDivElement>) => {
      const startedHere = backdropMouseDownRef.current;
      backdropMouseDownRef.current = false;
      if (startedHere && e.target === e.currentTarget) {
        onClose();
      }
    },
  });

  return {
    dialogRef,
    position,
    isDragging,
    headerProps: {
      onMouseDown: handleHeaderMouseDown,
      onDoubleClick: handleHeaderDoubleClick,
    },
    getBackdropProps,
    recenter,
  };
}
