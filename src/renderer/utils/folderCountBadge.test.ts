import { describe, expect, it } from 'vitest';
import { DEFAULT_FOLDER_COUNT_MODE, folderCountBadge } from './folderCountBadge';

describe('números nas pastas', () => {
  it('o padrão é só a Caixa de Entrada', () => {
    expect(DEFAULT_FOLDER_COUNT_MODE).toBe('inbox-only');
    expect(folderCountBadge(undefined, 'sent', 5, 4885)).toBeNull();
  });

  it('Caixa de Entrada: não lidos em destaque; tudo lido = total esmaecido (todos os modos)', () => {
    for (const mode of ['inbox-only', 'unread-all', 'totals'] as const) {
      expect(folderCountBadge(mode, 'inbox', 4, 5958)).toEqual({ value: 4, dim: false });
      expect(folderCountBadge(mode, 'inbox', 0, 5958)).toEqual({ value: 5958, dim: true });
      expect(folderCountBadge(mode, 'inbox', 0, 0)).toBeNull();
    }
  });

  it('só Caixa de Entrada: outras pastas sem número', () => {
    for (const f of ['sent', 'trash', 'junk', 'drafts', 'outbox', 'favorites', 'meu-cliente']) {
      expect(folderCountBadge('inbox-only', f, 3, 30)).toBeNull();
    }
  });

  it('não lidos em todas as pastas', () => {
    expect(folderCountBadge('unread-all', 'junk', 13, 20)).toEqual({ value: 13, dim: false });
    expect(folderCountBadge('unread-all', 'sent', 0, 4885)).toBeNull();
  });

  it('totais: esmaecidos', () => {
    expect(folderCountBadge('totals', 'sent', 0, 4885)).toEqual({ value: 4885, dim: true });
    expect(folderCountBadge('totals', 'drafts', 0, 0)).toBeNull();
  });
});
