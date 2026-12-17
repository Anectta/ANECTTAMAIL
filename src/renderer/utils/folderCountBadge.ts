/**
 * Número ao lado das pastas na barra lateral (Configurações → Aparência → "Números nas pastas").
 *
 *  - inbox-only (padrão): só a Caixa de Entrada tem número
 *  - unread-all: não lidos em todas as pastas
 *  - totals: total de e-mails em todas as pastas
 *
 * Em qualquer modo, a Caixa de Entrada mostra os não lidos em destaque e, quando tudo está lido,
 * o total esmaecido. Número "dim" = só informativo, nada a ler.
 */
export type FolderCountMode = 'inbox-only' | 'unread-all' | 'totals';

/** Escolha por pasta (menu de contexto da pasta): só não lidos ou total de itens. */
export type FolderCountChoice = 'unread' | 'total';

export const DEFAULT_FOLDER_COUNT_MODE: FolderCountMode = 'inbox-only';

export interface FolderCountBadge {
  value: number;
  /** true: esmaecido (tudo lido / total informativo). */
  dim: boolean;
}

export function folderCountBadge(
  mode: FolderCountMode | undefined,
  folderId: string,
  unread: number,
  total: number,
  override?: FolderCountChoice
): FolderCountBadge | null {
  if (override === 'unread') return unread > 0 ? { value: unread, dim: false } : null;
  if (override === 'total') return total > 0 ? { value: total, dim: true } : null;
  const m = mode ?? DEFAULT_FOLDER_COUNT_MODE;
  if (folderId === 'inbox') {
    if (unread > 0) return { value: unread, dim: false };
    return total > 0 ? { value: total, dim: true } : null;
  }
  if (m === 'unread-all') return unread > 0 ? { value: unread, dim: false } : null;
  if (m === 'totals') return total > 0 ? { value: total, dim: true } : null;
  return null;
}

/** O que a pasta mostra hoje (marca o botão certo no menu): a escolha dela ou, sem escolha, a regra geral. */
export function effectiveFolderCountChoice(
  mode: FolderCountMode | undefined,
  folderId: string,
  override?: FolderCountChoice
): FolderCountChoice | null {
  if (override) return override;
  if (folderId === 'inbox') return 'unread';
  const m = mode ?? DEFAULT_FOLDER_COUNT_MODE;
  if (m === 'unread-all') return 'unread';
  if (m === 'totals') return 'total';
  return null;
}
