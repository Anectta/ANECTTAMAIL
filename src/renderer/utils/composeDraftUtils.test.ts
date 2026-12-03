import { describe, expect, it } from 'vitest';
import {
  generateDraftId,
  shouldPersistComposeDraft,
  type AutoFilledBaseline,
  type DraftSnapshot,
} from './composeDraftUtils';

const baseSnapshot: DraftSnapshot = {
  recipient: '',
  cc: '',
  bcc: '',
  subject: '',
  bodyText: '',
  bodyHtml: '',
  hasRichBody: false,
  attachmentsCount: 0,
};

const replyBaseline: AutoFilledBaseline = {
  recipient: 'remetente@empresa.com',
  cc: '',
  bcc: '',
  subject: 'Re: Proposta comercial',
  bodyText: '',
  bodyHtml: '',
};

describe('composeDraftUtils', () => {
  it('não salva rascunho quando todos os campos estão vazios (auto ou manual)', () => {
    expect(shouldPersistComposeDraft({ snapshot: baseSnapshot, auto: true })).toBe(false);
    expect(shouldPersistComposeDraft({ snapshot: baseSnapshot, auto: false })).toBe(false);
  });

  it('não cria rascunho fantasma automático ao fechar resposta preenchida sem edição', () => {
    const snapshot: DraftSnapshot = {
      ...baseSnapshot,
      recipient: 'remetente@empresa.com',
      subject: 'Re: Proposta comercial',
    };
    expect(
      shouldPersistComposeDraft({
        snapshot,
        baseline: replyBaseline,
        auto: true,
      })
    ).toBe(false);
  });

  it('salva manualmente uma resposta mesmo sem texto novo no corpo', () => {
    const snapshot: DraftSnapshot = {
      ...baseSnapshot,
      recipient: 'remetente@empresa.com',
      subject: 'Re: Proposta comercial',
    };
    expect(
      shouldPersistComposeDraft({
        snapshot,
        baseline: replyBaseline,
        auto: false,
      })
    ).toBe(true);
  });

  it('salva resposta automaticamente quando o usuário digita, anexa arquivo ou altera cabeçalhos', () => {
    expect(
      shouldPersistComposeDraft({
        snapshot: {
          ...baseSnapshot,
          recipient: 'remetente@empresa.com',
          subject: 'Re: Proposta comercial',
          bodyText: 'Combinado!',
          hasRichBody: true,
        },
        baseline: replyBaseline,
        auto: true,
      })
    ).toBe(true);

    expect(
      shouldPersistComposeDraft({
        snapshot: {
          ...baseSnapshot,
          recipient: 'remetente@empresa.com',
          subject: 'Re: Proposta comercial',
          attachmentsCount: 1,
        },
        baseline: replyBaseline,
        auto: true,
      })
    ).toBe(true);

    expect(
      shouldPersistComposeDraft({
        snapshot: {
          ...baseSnapshot,
          recipient: 'remetente@empresa.com',
          cc: 'copia@empresa.com',
          subject: 'Re: Proposta comercial',
        },
        baseline: replyBaseline,
        auto: true,
      })
    ).toBe(true);
  });

  it('sempre salva automaticamente quando já existe um draftId associado', () => {
    const snapshot: DraftSnapshot = {
      ...baseSnapshot,
      recipient: 'remetente@empresa.com',
      subject: 'Re: Proposta comercial',
    };
    expect(
      shouldPersistComposeDraft({
        snapshot,
        existingDraftId: 'draft-123',
        baseline: replyBaseline,
        auto: true,
      })
    ).toBe(true);
  });

  it('salva automaticamente nova mensagem sem baseline quando há destinatário ou assunto', () => {
    expect(
      shouldPersistComposeDraft({
        snapshot: { ...baseSnapshot, recipient: 'alguem@empresa.com' },
        auto: true,
      })
    ).toBe(true);
    expect(
      shouldPersistComposeDraft({
        snapshot: { ...baseSnapshot, subject: 'Orçamento' },
        auto: true,
      })
    ).toBe(true);
  });

  it('gera IDs distintos iniciados com draft- em chamadas consecutivas', () => {
    const a = generateDraftId();
    const b = generateDraftId();
    expect(a.startsWith('draft-')).toBe(true);
    expect(b.startsWith('draft-')).toBe(true);
    expect(a).not.toBe(b);
  });
});
