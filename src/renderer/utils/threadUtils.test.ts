import { describe, expect, it } from 'vitest';
import type { EmailItem } from '@/types/email';
import { groupEmailsIntoThreads, getThreadMessagesForEmail } from './threadUtils';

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
});
