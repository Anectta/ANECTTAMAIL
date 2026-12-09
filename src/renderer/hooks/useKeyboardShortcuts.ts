import { useEffect } from 'react';

interface ShortcutHandlers {
  disabled?: boolean;
  onOpenCommandPalette?: () => void;
  onOpenSkins?: () => void;
  onCompose?: () => void;
  onArchive?: () => void;
  onSnooze?: () => void;
  onDelete?: () => void;
  onFocusSearch?: () => void;
  onNextEmail?: () => void;
  onPrevEmail?: () => void;
  /** Shift + seta para baixo: estende a seleção por caixinha (marcar) até o próximo e-mail. */
  onExtendSelectionDown?: () => void;
  /** Shift + seta para cima: estende/encolhe a seleção por caixinha até o e-mail anterior. */
  onExtendSelectionUp?: () => void;
  onEscape?: () => void;
  onToggleStar?: () => void;
  onToggleMinimalLayout?: () => void;
  /** F1: abre/fecha a Central de Ajuda (funciona em qualquer tela, inclusive digitando). */
  onToggleHelp?: () => void;
}

export const useKeyboardShortcuts = (handlers: ShortcutHandlers) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      // Global shortcut: Ctrl+K or Cmd+K always available
      if ((event.ctrlKey || event.metaKey) && (event.key === 'k' || event.key === 'K')) {
        event.preventDefault();
        handlers.onOpenCommandPalette?.();
        return;
      }

      // Alt+S: Skins & Sons
      if (event.altKey && (event.key === 's' || event.key === 'S')) {
        event.preventDefault();
        handlers.onOpenSkins?.();
        return;
      }

      // Ctrl+Shift+F: Layout mínimo
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && (event.key === 'f' || event.key === 'F')) {
        event.preventDefault();
        handlers.onToggleMinimalLayout?.();
        return;
      }

      // F1: Central de Ajuda
      if (event.key === 'F1' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        handlers.onToggleHelp?.();
        return;
      }

      // Escape always available
      if (event.key === 'Escape') {
        handlers.onEscape?.();
        return;
      }

      // Do not trigger single-key productivity navigation when typing inside input/textarea, when modal/settings is active, or when modifier keys (Ctrl+C, Ctrl+V, etc.) are held
      if (handlers.disabled || isInput || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      // Shift + seta: estende a seleção por caixinha (marca/desmarca em sequência), em vez de
      // abrir o próximo/anterior e-mail como a seta sozinha faz.
      if (event.shiftKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        if (event.key === 'ArrowDown') handlers.onExtendSelectionDown?.();
        else handlers.onExtendSelectionUp?.();
        return;
      }

      switch (event.key.toLowerCase()) {
        case 'c':
          event.preventDefault();
          handlers.onCompose?.();
          break;
        case 'e':
          event.preventDefault();
          handlers.onArchive?.();
          break;
        case 's':
          event.preventDefault();
          handlers.onSnooze?.();
          break;
        case '#':
        case 'delete':
          event.preventDefault();
          handlers.onDelete?.();
          break;
        case '/':
          event.preventDefault();
          handlers.onFocusSearch?.();
          break;
        case 'j':
        case 'arrowdown':
          event.preventDefault();
          handlers.onNextEmail?.();
          break;
        case 'k':
        case 'arrowup':
          event.preventDefault();
          handlers.onPrevEmail?.();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlers]);
};
