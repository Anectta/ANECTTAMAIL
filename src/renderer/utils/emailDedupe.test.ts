import { describe, it, expect } from 'vitest';
import type { EmailItem } from '@/types/email';
import { backfillMissingSentAttachments, removeServerDuplicates } from './emailDedupe';

const mk = (id: string, extra: Partial<EmailItem> = {}): EmailItem =>
  ({ id, accountId: 'acc', subject: 's', folder: 'inbox', sender: '', senderEmail: '', recipient: '', snippet: '', body: '', timestamp: '', period: 'today', priority: 'medium', isRead: true, ...extra }) as EmailItem;

describe('removeServerDuplicates', () => {
  it('cópia baixada de um e-mail movido pelo app sai; o do app fica', () => {
    const moved = mk('acc-imap-inbox-5', { folder: 'junk', imapLocation: { folderKey: 'junk', uid: 9 } });
    const copy = mk('acc-imap-junk-9', { folder: 'junk' });
    const r = removeServerDuplicates([moved, copy, mk('acc-imap-inbox-6')]);
    expect(r.removedIds).toEqual(['acc-imap-junk-9']);
    expect(r.emails.map((e) => e.id)).toEqual(['acc-imap-inbox-5', 'acc-imap-inbox-6']);
  });

  it('enviado: cópia local com localização + cópia do servidor → fica a local', () => {
    const local = mk('acc-msg-1', { folder: 'sent', messageIdHeader: '<a@x>', imapLocation: { folderKey: 'sent', uid: 1 } });
    const server = mk('acc-imap-sent-1', { folder: 'sent', messageIdHeader: '<a@x>' });
    const r = removeServerDuplicates([local, server]);
    expect(r.emails.map((e) => e.id)).toEqual(['acc-msg-1']);
    expect(r.removedIds).toEqual(['acc-imap-sent-1']);
  });

  it('enviado: cópia local sem localização é vinculada à do servidor', () => {
    const local = mk('acc-msg-2', { folder: 'sent', messageIdHeader: '<b@x>' });
    const server = mk('acc-imap-sent-7', { folder: 'sent', messageIdHeader: ' <b@x> ' });
    const r = removeServerDuplicates([local, server]);
    expect(r.emails).toHaveLength(1);
    expect(r.emails[0].imapLocation).toEqual({ folderKey: 'sent', uid: 7 });
    expect(r.linked.map((e) => e.id)).toEqual(['acc-msg-2']);
  });

  it('não mexe quando não há duplicados (mesmo array)', () => {
    const list = [mk('acc-imap-inbox-1'), mk('acc-msg-3', { folder: 'sent', messageIdHeader: '<c@x>' })];
    expect(removeServerDuplicates(list).emails).toBe(list);
  });

  it('duas cópias no servidor sem a local: mantém as duas (evita baixar de novo)', () => {
    const a = mk('acc-imap-sent-1', { folder: 'sent', messageIdHeader: '<d@x>' });
    const b = mk('acc-imap-sent-2', { folder: 'sent', messageIdHeader: '<d@x>' });
    expect(removeServerDuplicates([a, b]).removedIds).toEqual([]);
  });

  it('contas diferentes com o mesmo Message-ID não são duplicados', () => {
    const a = mk('acc-msg-1', { folder: 'sent', messageIdHeader: '<e@x>' });
    const b = mk('outra-imap-sent-1', { accountId: 'outra', folder: 'sent', messageIdHeader: '<e@x>' });
    expect(removeServerDuplicates([a, b]).removedIds).toEqual([]);
  });

  it('mescla anexos da cópia do servidor quando a cópia local está sem attachments (por localização e por Message-ID)', () => {
    const serverAtts = [{ id: 's-1', name: 'boleto.pdf', size: 12000, path: 'C:\\att\\boleto.pdf' }];
    const localByLoc = mk('acc-msg-loc', {
      folder: 'sent',
      hasAttachment: true,
      imapLocation: { folderKey: 'sent', uid: 10 },
    });
    const serverByLoc = mk('acc-imap-sent-10', {
      folder: 'sent',
      hasAttachment: true,
      attachments: serverAtts,
    });
    const localByMsgId = mk('acc-msg-mid', {
      folder: 'sent',
      hasAttachment: true,
      messageIdHeader: '<mid@x>',
    });
    const serverByMsgId = mk('acc-imap-sent-22', {
      folder: 'sent',
      messageIdHeader: '<mid@x>',
      hasAttachment: true,
      attachments: serverAtts,
    });

    const r = removeServerDuplicates([localByLoc, serverByLoc, localByMsgId, serverByMsgId]);
    expect(r.removedIds.sort()).toEqual(['acc-imap-sent-10', 'acc-imap-sent-22']);
    expect(r.emails.find((e) => e.id === 'acc-msg-loc')?.attachments).toEqual(serverAtts);
    const mergedMid = r.emails.find((e) => e.id === 'acc-msg-mid');
    expect(mergedMid?.attachments).toEqual(serverAtts);
    expect(mergedMid?.imapLocation).toEqual({ folderKey: 'sent', uid: 22 });
    expect(r.linked.map((e) => e.id).sort()).toEqual(['acc-msg-loc', 'acc-msg-mid']);
  });
});

describe('backfillMissingSentAttachments', () => {
  it('recupera anexos de e-mail enviado POP3 usando cópia em Cc em outra conta pelo Message-ID', () => {
    const pop3Sent = mk('pop-acc-msg-1', {
      accountId: 'pop-acc',
      folder: 'sent',
      senderEmail: 'carlosamoroso@anectta.com.br',
      recipient: 'facility@facilityfomento.com.br',
      cc: 'anectta@anectta.com.br',
      subject: 'Boleto Mensal',
      dateStr: '2026-12-03T18:02:00.000Z',
      messageIdHeader: '<abc-1502@anectta.com.br>',
      hasAttachment: true,
      attachments: undefined,
    });
    const imapCcCopy = mk('imap-acc-imap-inbox-500', {
      accountId: 'imap-acc',
      folder: 'inbox',
      senderEmail: 'carlosamoroso@anectta.com.br',
      recipient: 'facility@facilityfomento.com.br',
      cc: 'anectta@anectta.com.br',
      subject: 'Boleto Mensal',
      dateStr: '2026-12-03T18:02:05.000Z',
      messageIdHeader: ' <abc-1502@anectta.com.br> ',
      hasAttachment: true,
      attachments: [
        { id: 'att-1', name: 'Boleto.pdf', size: 38912, path: 'C:\\Anexos\\Boleto.pdf', contentType: 'application/pdf' },
        { id: 'sig-1', name: 'image001.png', size: 5000, path: 'C:\\Anexos\\image001.png', isSignature: true },
      ],
    });

    const res = backfillMissingSentAttachments([pop3Sent, imapCcCopy]);
    expect(res.updated).toHaveLength(1);
    expect(res.updated[0].id).toBe('pop-acc-msg-1');
    expect(res.updated[0].attachments).toHaveLength(1);
    expect(res.updated[0].attachments![0].name).toBe('Boleto.pdf');
    expect(res.updated[0].attachments![0].path).toBe('C:\\Anexos\\Boleto.pdf');
    expect(res.updated[0].attachments![0].isSignature).toBe(false);
    expect(res.updated[0].attachments![0].isInline).toBe(false);
  });

  it('recupera por remetente + assunto + destinatário em até 5 min quando falta Message-ID, sem misturar clientes distintos', () => {
    const sentClientA = mk('sent-a', {
      accountId: 'pop-acc',
      folder: 'sent',
      senderEmail: 'carlosamoroso@anectta.com.br',
      recipient: 'Financeiro <facility@facilityfomento.com.br>',
      subject: 'Boleto Mensal',
      dateStr: '2026-12-03T15:02:00.000Z',
      hasAttachment: true,
      attachments: [],
    });
    const sourceClientB = mk('inbox-b', {
      accountId: 'imap-acc',
      folder: 'inbox',
      senderEmail: 'carlosamoroso@anectta.com.br',
      recipient: 'outrocliente@empresa.com.br',
      subject: 'Boleto Mensal',
      dateStr: '2026-12-03T15:03:00.000Z',
      hasAttachment: true,
      attachments: [{ id: 'b-1', name: 'Boleto_Outro.pdf', size: 1024, path: 'C:\\b.pdf' }],
    });
    const sourceClientA = mk('inbox-a', {
      accountId: 'imap-acc',
      folder: 'inbox',
      senderEmail: 'carlosamoroso@anectta.com.br',
      recipient: 'facility@facilityfomento.com.br',
      subject: 'Boleto Mensal',
      dateStr: '2026-12-03T15:04:00.000Z',
      hasAttachment: true,
      attachments: [{ id: 'a-1', name: 'Boleto_Facility.pdf', size: 2048, path: 'C:\\a.pdf' }],
    });

    const onlyWrongClient = backfillMissingSentAttachments([sentClientA, sourceClientB]);
    expect(onlyWrongClient.updated).toHaveLength(0);
    expect(onlyWrongClient.emails).toEqual([sentClientA, sourceClientB]);

    const withMatchingClient = backfillMissingSentAttachments([sentClientA, sourceClientB, sourceClientA]);
    expect(withMatchingClient.updated).toHaveLength(1);
    expect(withMatchingClient.updated[0].attachments?.map((a) => a.name)).toEqual(['Boleto_Facility.pdf']);
  });

  it('não sobrescreve e-mail enviado que já possui anexos reais nem aceita fonte só com assinatura/inline', () => {
    const existingAtts = [
      { id: 'own-1', name: 'Contrato.pdf', size: 5000, path: 'C:\\sent\\Contrato.pdf', isSignature: false, isInline: false },
    ];
    const alreadyHas = mk('sent-ok', {
      folder: 'sent',
      messageIdHeader: '<ok@x>',
      hasAttachment: true,
      attachments: existingAtts,
    });
    const otherCopy = mk('inbox-other', {
      folder: 'inbox',
      messageIdHeader: '<ok@x>',
      hasAttachment: true,
      attachments: [{ id: 'other-1', name: 'Outro.pdf', size: 6000, path: 'C:\\inbox\\Outro.pdf' }],
    });
    const missingSent = mk('sent-missing-sig', {
      folder: 'sent',
      messageIdHeader: '<sig@x>',
      hasAttachment: true,
    });
    const sigOnlySource = mk('inbox-sig-only', {
      folder: 'inbox',
      messageIdHeader: '<sig@x>',
      bodyHtml: '<img src="logo.png">',
      attachments: [
        { id: 's-1', name: 'logo.png', size: 4000, path: 'C:\\sig\\logo.png', isInline: true },
      ],
    });

    const list = [alreadyHas, otherCopy, missingSent, sigOnlySource];
    const res = backfillMissingSentAttachments(list);
    expect(res.updated).toHaveLength(0);
    expect(res.emails).toBe(list);
  });
});
