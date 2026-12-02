import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  clampFloatingPosition,
  computeInitialFloatingPosition,
  FloatingPosition,
} from '../utils/floatingWindowUtils';
import { soundService } from '../services/soundService';

export interface FloatingWindowShellProps {
  isOpen: boolean;
  isMinimized: boolean;
  onMinimizedChange: (minimized: boolean) => void;
  onClose: () => void;
  onFocus?: () => void;
  zIndex?: number;
  minimizedOffsetRight?: number;
  title: React.ReactNode;
  minimizedTitle?: string;
  icon?: React.ReactNode;
  headerActions?: React.ReactNode;
  defaultWidth?: number;
  defaultHeight?: number;
  cascadeIndex?: number;
  overlay?: React.ReactNode;
  children: React.ReactNode;
}

const getViewportSize = () => ({
  w: typeof window !== 'undefined' ? window.innerWidth : 1280,
  h: typeof window !== 'undefined' ? window.innerHeight : 800,
});

export const FloatingWindowShell: React.FC<FloatingWindowShellProps> = ({
  isOpen,
  isMinimized,
  onMinimizedChange,
  onClose,
  onFocus,
  zIndex = 52,
  minimizedOffsetRight = 16,
  title,
  minimizedTitle,
  icon,
  headerActions,
  defaultWidth = 940,
  defaultHeight = 680,
  cascadeIndex = 0,
  overlay,
  children,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [viewport, setViewport] = useState(getViewportSize);
  const [pos, setPos] = useState<FloatingPosition>(() => {
    const vp = getViewportSize();
    const w = Math.min(defaultWidth, Math.max(320, vp.w - 24));
    const h = Math.min(defaultHeight, Math.max(240, vp.h - 48));
    return computeInitialFloatingPosition(vp.w, vp.h, w, h, cascadeIndex);
  });

  const wasOpenRef = useRef(false);
  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const winWidth = Math.min(defaultWidth, Math.max(320, viewport.w - 24));
  const winHeight = Math.min(defaultHeight, Math.max(240, viewport.h - 48));

  // Recalcula posição inicial e reseta maximizado sempre que a janela abre
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const vp = getViewportSize();
      const w = Math.min(defaultWidth, Math.max(320, vp.w - 24));
      const h = Math.min(defaultHeight, Math.max(240, vp.h - 48));
      setViewport(vp);
      setIsMaximized(false);
      setPos(computeInitialFloatingPosition(vp.w, vp.h, w, h, cascadeIndex));
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, defaultWidth, defaultHeight, cascadeIndex]);

  // Mantém a janela alcançável se a janela principal for redimensionada
  useEffect(() => {
    if (!isOpen) return;
    const handleResize = () => {
      const vp = getViewportSize();
      setViewport(vp);
      const w = Math.min(defaultWidth, Math.max(320, vp.w - 24));
      const h = Math.min(defaultHeight, Math.max(240, vp.h - 48));
      setPos((prev) => clampFloatingPosition(prev.x, prev.y, vp.w, vp.h, w, h));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isOpen, defaultWidth, defaultHeight]);

  // Arraste pela barra de título
  useEffect(() => {
    if (!isDragging) return;
    const handleMouseMove = (e: MouseEvent) => {
      const origin = dragOriginRef.current;
      if (!origin) return;
      const vp = getViewportSize();
      const w = Math.min(defaultWidth, Math.max(320, vp.w - 24));
      const h = Math.min(defaultHeight, Math.max(240, vp.h - 48));
      const nextX = origin.originX + (e.clientX - origin.startX);
      const nextY = origin.originY + (e.clientY - origin.startY);
      setPos(clampFloatingPosition(nextX, nextY, vp.w, vp.h, w, h));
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
  }, [isDragging, defaultWidth, defaultHeight]);

  if (!isOpen) return null;

  const handleHeaderMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    onFocus?.();
    if (e.button !== 0 || isMaximized || isMinimized) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select, a')) return;
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y,
    };
    setIsDragging(true);
  };

  const handleHeaderDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select, a')) return;
    soundService.play('click');
    setIsMaximized((prev) => !prev);
  };

  const dockText =
    minimizedTitle || (typeof title === 'string' ? title : 'Janela');

  return (
    <>
      {isDragging && (
        <div
          className="fixed inset-0 z-[9999] cursor-grabbing select-none"
          aria-hidden="true"
        />
      )}

      {/* Barra minimizada no canto inferior direito */}
      {isMinimized && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            soundService.play('click');
            onFocus?.();
            onMinimizedChange(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              soundService.play('click');
              onFocus?.();
              onMinimizedChange(false);
            }
          }}
          style={{ right: minimizedOffsetRight, zIndex }}
          className="floating-window-dock fixed bottom-3 w-[270px] h-10 border rounded-xl shadow-2xl flex items-center justify-between px-3 cursor-pointer select-none transition-colors"
          title="Clique para restaurar"
        >
          <div className="floating-win-title flex items-center space-x-2 min-w-0 pr-2">
            {icon}
            <span className="floating-win-title text-xs font-semibold truncate">
              {dockText}
            </span>
          </div>
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                soundService.play('click');
                onFocus?.();
                onMinimizedChange(false);
              }}
              className="floating-win-btn w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer"
              title="Restaurar"
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <rect x="2" y="2" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.25" />
              </svg>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                soundService.play('click');
                onClose();
              }}
              className="floating-win-btn floating-win-close w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer"
              title="Fechar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Janela flutuante principal (mantida montada mesmo quando minimizada para preservar estado) */}
      <div
        onMouseDown={() => onFocus?.()}
        style={
          isMaximized
            ? { zIndex }
            : {
                zIndex,
                left: pos.x,
                top: pos.y,
                width: winWidth,
                height: winHeight,
              }
        }
        className={`${
          isMinimized ? 'hidden' : 'flex'
        } fixed ${
          isMaximized
            ? 'top-10 left-3 right-3 bottom-3 rounded-xl'
            : 'rounded-2xl'
        } bg-slate-900 border border-slate-700/90 shadow-2xl overflow-hidden flex-col text-slate-200 ${
          isDragging ? 'select-none' : ''
        }`}
      >
        {overlay}

        {/* Barra de título arrastável + controles padrão Windows */}
        <div
          onMouseDown={handleHeaderMouseDown}
          onDoubleClick={handleHeaderDoubleClick}
          className={`floating-window-header h-10 pl-4 pr-1.5 border-b flex items-center justify-between shrink-0 select-none ${
            isMaximized ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
          }`}
        >
          <div className="floating-win-title flex items-center space-x-2.5 min-w-0 pr-3">
            {icon}
            <div className="min-w-0 truncate">{title}</div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {headerActions}

            <div className="flex items-center shrink-0">
              {/* Minimizar */}
              <button
                type="button"
                onClick={() => {
                  soundService.play('click');
                  onMinimizedChange(true);
                }}
                className="floating-win-btn w-8 h-8 rounded-md flex items-center justify-center transition-colors cursor-pointer"
                title="Minimizar"
                aria-label="Minimizar"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <line x1="1.5" y1="6" x2="10.5" y2="6" stroke="currentColor" strokeWidth="1.25" />
                </svg>
              </button>

              {/* Maximizar / Restaurar */}
              <button
                type="button"
                onClick={() => {
                  soundService.play('click');
                  setIsMaximized((prev) => !prev);
                }}
                className="floating-win-btn w-8 h-8 rounded-md flex items-center justify-center transition-colors cursor-pointer"
                title={isMaximized ? 'Restaurar tamanho' : 'Maximizar'}
                aria-label={isMaximized ? 'Restaurar tamanho' : 'Maximizar'}
              >
                {isMaximized ? (
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path
                      d="M4 3.5V2.25C4 1.83579 4.33579 1.5 4.75 1.5H9.75C10.1642 1.5 10.5 1.83579 10.5 2.25V7.25C10.5 7.66421 10.1642 8 9.75 8H8.5"
                      stroke="currentColor"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                    <rect
                      x="1.5"
                      y="3.5"
                      width="7"
                      height="7"
                      rx="1"
                      stroke="currentColor"
                      strokeWidth="1.2"
                    />
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <rect
                      x="1.75"
                      y="1.75"
                      width="8.5"
                      height="8.5"
                      rx="1"
                      stroke="currentColor"
                      strokeWidth="1.25"
                    />
                  </svg>
                )}
              </button>

              {/* Fechar */}
              <button
                type="button"
                onClick={() => {
                  soundService.play('click');
                  onClose();
                }}
                className="floating-win-btn floating-win-close w-8 h-8 rounded-md flex items-center justify-center transition-colors cursor-pointer"
                title="Fechar"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Corpo da janela */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </div>
      </div>
    </>
  );
};
