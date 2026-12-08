import { describe, expect, it } from 'vitest';
import type { EmailItem } from '@/types/email';
import {
  computeThreadDepths,
  groupEmailsIntoThreads,
  groupEmailsIntoThreadsWithScope,
  getThreadMessagesForEmail,
} from './threadUtils';

const mail = (id: string, subject: string, date: string, extra: Partial<EmailItem> = {}): EmailItem =>
  ({
    id,
    accountId: 'acc',
    folder: 'inbox',
    subject,
    dateStr: `${date}T10:00:00.000Z`,
    senderEmail: 'eduardo@prestymedick.com.br',
    recipient: 'mapa@prestymedick.com.br',
    messageIdHeader: `<${id}@x>`,
    ...extra,
  }) as EmailItem;

const groupIds = (list: EmailItem[]) =>
  groupEmailsIntoThreads(list, 'asc').map((t) => t.messages.map((m) => m.id));

describe('conversas', () => {
  it('e-mails independentes com o mesmo assunto ficam separados', () => {
    const list = [
      mail('a', 'Dr Celso Dantas', '2025-10-15'),
      mail('b', 'Dr Celso Dantas', '2025-11-13'),
      mail('c', 'Dr Celso Dantas', '2026-01-08'),
    ];
    expect(groupIds(list)).toEqual([['a'], ['b'], ['c']]);
  });

  it('resposta com vínculo nos cabeçalhos entra na conversa', () => {
    const list = [
      mail('a', 'Orçamento', '2025-10-15'),
      mail('r', 'RE: Orçamento', '2025-10-16', { inReplyToHeader: '<a@x>', senderEmail: 'mapa@prestymedick.com.br' }),
      mail('r2', 'Orçamento', '2025-10-17', { referencesHeader: ['<a@x>', '<r@x>'] }),
    ];
    expect(groupIds(list)).toEqual([['a', 'r', 'r2']]);
  });

  it('RE: sem vínculo entra só na mensagem anterior mais próxima, não em todas', () => {
    const list = [
      mail('a', 'Dr Celso Dantas', '2025-10-15'),
      mail('b', 'Dr Celso Dantas', '2025-11-13'),
      mail('r', 'RE: Dr Celso Dantas', '2025-11-14', { senderEmail: 'mapa@prestymedick.com.br', recipient: 'eduardo@prestymedick.com.br' }),
      mail('c', 'Dr Celso Dantas', '2026-01-08'),
    ];
    expect(groupIds(list)).toEqual([['a'], ['b', 'r'], ['c']]);
  });

  it('prefere a mensagem com alguém em comum', () => {
    const list = [
      mail('a', 'Relatório', '2025-10-10', { senderEmail: 'ana@x.com', recipient: 'eu@x.com' }),
      mail('b', 'Relatório', '2025-10-12', { senderEmail: 'outro@y.com', recipient: 'time@y.com' }),
      mail('r', 'Enc: Relatório', '2025-10-13', { senderEmail: 'eu@x.com', recipient: 'ana@x.com' }),
    ];
    // (conversas em ordem da mensagem mais recente: "b" é de 12/10, a conversa "a + r" vai até 13/10)
    expect(groupIds(list)).toEqual([['b'], ['a', 'r']]);
  });

  it('contas diferentes nunca se juntam', () => {
    const list = [mail('a', 'Teste', '2025-10-10'), mail('r', 'RE: Teste', '2025-10-11', { accountId: 'outra' })];
    expect(groupIds(list)).toEqual([['a'], ['r']]);
  });

  it('a tela de leitura mostra só a conversa daquele e-mail', () => {
    const list = [mail('a', 'Dr Celso Dantas', '2025-10-15'), mail('b', 'Dr Celso Dantas', '2025-11-13')];
    expect(getThreadMessagesForEmail(list[1], list).map((m) => m.id)).toEqual(['b']);
  });

  it('groupEmailsIntoThreadsWithScope une recebidas e enviadas no escopo all e separa no escopo folder', () => {
    const inboxOnly = [
      mail('m1', 'Proposta Q4', '2025-11-01', { folder: 'inbox' }),
      mail('m3', 'Re: Proposta Q4', '2025-11-03', {
        folder: 'inbox',
        inReplyToHeader: '<m2@x>',
        referencesHeader: ['<m1@x>', '<m2@x>'],
      }),
    ];
    const sentReply = mail('m2', 'Re: Proposta Q4', '2025-11-02', {
      folder: 'sent',
      inReplyToHeader: '<m1@x>',
      referencesHeader: ['<m1@x>'],
    });
    const unrelatedSent = mail('s-only', 'Outro assunto', '2025-11-04', { folder: 'sent' });
    const allEmails = [...inboxOnly, sentReply, unrelatedSent];

    const scopedAll = groupEmailsIntoThreadsWithScope(inboxOnly, allEmails, 'desc', 'all');
    expect(scopedAll).toHaveLength(1);
    expect(scopedAll[0].messages.map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);

    const scopedFolder = groupEmailsIntoThreadsWithScope(inboxOnly, allEmails, 'desc', 'folder');
    expect(scopedFolder).toHaveLength(1);
    expect(scopedFolder[0].messages.map((m) => m.id)).toEqual(['m1', 'm3']);
  });

  it('getThreadMessagesForEmail respeita o escopo folder vs all', () => {
    const m1 = mail('m1', 'Projeto X', '2025-11-01', { folder: 'inbox' });
    const m2 = mail('m2', 'Re: Projeto X', '2025-11-02', {
      folder: 'sent',
      inReplyToHeader: '<m1@x>',
    });
    const m3 = mail('m3', 'Re: Projeto X', '2025-11-03', {
      folder: 'inbox',
      inReplyToHeader: '<m2@x>',
      referencesHeader: ['<m1@x>', '<m2@x>'],
    });
    const all = [m1, m2, m3];

    expect(getThreadMessagesForEmail(m1, all, 'all').map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
    expect(getThreadMessagesForEmail(m1, all, 'folder').map((m) => m.id)).toEqual(['m1', 'm3']);
  });

  it('computeThreadDepths calcula profundidade por In-Reply-To, References, fallback e respeita maxDepth', () => {
    const msgs = [
      mail('r0', 'Contrato', '2025-11-01'),
      mail('r1', 'Re: Contrato', '2025-11-02', { inReplyToHeader: '<r0@x>' }),
      mail('r2', 'Re: Contrato', '2025-11-03', { inReplyToHeader: '<r1@x>' }),
      mail('r3', 'Re: Contrato', '2025-11-04', {
        inReplyToHeader: '<missing@x>',
        referencesHeader: ['<r0@x>', '<r2@x>'],
      }),
      mail('r4', 'Re: Contrato', '2025-11-05', {
        senderEmail: 'mapa@prestymedick.com.br',
      }),
    ];

    const depths = computeThreadDepths(msgs, 4);
    expect(depths.get('r0')).toBe(0);
    expect(depths.get('r1')).toBe(1);
    expect(depths.get('r2')).toBe(2);
    expect(depths.get('r3')).toBe(3);
    expect(depths.get('r4')).toBe(4);

    const capped = computeThreadDepths(msgs, 2);
    expect(capped.get('r3')).toBe(2);
    expect(capped.get('r4')).toBe(2);
  });
});
