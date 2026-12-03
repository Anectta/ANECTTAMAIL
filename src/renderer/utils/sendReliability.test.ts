import { describe, expect, it } from 'vitest';
import type { EmailItem } from '@/types/email';
import {
  buildFailedSendDraft,
  isOutgoingMailFolder,
  shouldAutoMoveToSpam,
} from './sendReliability';

const mk = (id: string, extra: Partial<EmailItem> = {}): EmailItem =>
  ({
    id,
    accountId: 'acc-pop3',
    sender: 'Carlos Amoroso',
    senderEmail: 'carlosamoroso@anectta.com.br',
    recipient: 'cliente@empresa.com.br',
    subject: 'Assunto teste',
    snippet: 'Corpo teste',
    body: 'Corpo teste',
    timestamp: '17:00',
    period: 'today',
    folder: 'sent',
    priority: 'medium',
    isRead: true,
    ...extra,
  }) as EmailItem;

describe('sendReliability', () => {
  it('isOutgoingMailFolder reconhece apenas sent, drafts e outbox', () => {
    expect(isOutgoingMailFolder('sent')).toBe(true);
    expect(isOutgoingMailFolder('drafts')).toBe(true);
    expect(isOutgoingMailFolder('outbox')).toBe(true);
    expect(isOutgoingMailFolder('inbox')).toBe(false);
    expect(isOutgoingMailFolder('junk')).toBe(false);
    expect(isOutgoingMailFolder(undefined)).toBe(false);
  });

  it('shouldAutoMoveToSpam nunca move sent, drafts ou outbox para Lixo eletrônico, mas sinaliza inbox', () => {
    const spamSet = new Set(['carlosamoroso@anectta.com.br', 'spamer@x.com']);
    const notTrusted = () => false;

    expect(shouldAutoMoveToSpam(mk('s1', { folder: 'sent' }), spamSet, notTrusted)).toBe(false);
    expect(shouldAutoMoveToSpam(mk('d1', { folder: 'drafts' }), spamSet, notTrusted)).toBe(false);
    expect(shouldAutoMoveToSpam(mk('o1', { folder: 'outbox' }), spamSet, notTrusted)).toBe(false);
    expect(shouldAutoMoveToSpam(mk('j1', { folder: 'junk', senderEmail: 'spamer@x.com' }), spamSet, notTrusted)).toBe(false);
    expect(shouldAutoMoveToSpam(mk('t1', { folder: 'trash', senderEmail: 'spamer@x.com' }), spamSet, notTrusted)).toBe(false);

    expect(shouldAutoMoveToSpam(mk('i1', { folder: 'inbox', senderEmail: 'spamer@x.com' }), spamSet, notTrusted)).toBe(true);
    expect(
      shouldAutoMoveToSpam(
        mk('i2', { folder: 'inbox', senderEmail: 'spamer@x.com' }),
        spamSet,
        (s) => s === 'spamer@x.com'
      )
    ).toBe(false);
  });

  it('buildFailedSendDraft preserva destinatários, conteúdo, anexos e marca tag de falha', () => {
    const now = new Date('2026-12-03T17:10:00.000Z');
    const rawAttachments = [{ name: 'boleto.pdf', path: 'C:\\docs\\boleto.pdf', size: 2048 }];
    const emailAttachments = [
      { id: 'att-1', name: 'boleto.pdf', path: 'C:\\docs\\boleto.pdf', size: 2048, isSignature: false, isInline: false },
    ];

    const draft = buildFailedSendDraft({
      id: 'failed-123',
      accountId: 'acc-pop3',
      sender: 'Carlos Amoroso',
      senderEmail: 'carlosamoroso@anectta.com.br',
      recipient: 'cliente@empresa.com.br',
      cc: 'copia@anectta.com.br',
      bcc: 'oculto@anectta.com.br',
      subject: 'Proposta Comercial',
      body: 'Segue proposta em anexo.',
      bodyHtml: '<p>Segue proposta em anexo.</p>',
      priority: 'high',
      attachments: emailAttachments,
      rawAttachments,
      errorMessage: '550 Authentication failed',
      now,
    });

    expect(draft.id).toBe('failed-123');
    expect(draft.folder).toBe('drafts');
    expect(draft.accountId).toBe('acc-pop3');
    expect(draft.recipient).toBe('cliente@empresa.com.br');
    expect(draft.cc).toBe('copia@anectta.com.br');
    expect(draft.bcc).toBe('oculto@anectta.com.br');
    expect(draft.subject).toBe('Proposta Comercial');
    expect(draft.body).toBe('Segue proposta em anexo.');
    expect(draft.bodyHtml).toBe('<p>Segue proposta em anexo.</p>');
    expect(draft.hasAttachment).toBe(true);
    expect(draft.attachments).toEqual(emailAttachments);
    expect(draft.draftAttachments).toEqual(rawAttachments);
    expect(draft.tags).toEqual(['Falha no envio']);
    expect(draft.snippet).toContain('550 Authentication failed');
    expect(draft.dateStr).toBe('2026-12-03T17:10:00.000Z');
  });
});
