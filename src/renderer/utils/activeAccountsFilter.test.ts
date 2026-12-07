import { describe, expect, it } from 'vitest';
import type { EmailItem } from '@/types/email';
import type { AccountSettings } from '@/types/settings';
import {
  collectEmailsForRemovedAccounts,
  filterEmailsForActiveAccounts,
  filterSyncableAccounts,
  findRemovedAccounts,
} from './activeAccountsFilter';
import { computeDailyDigest } from './astroDaily';
import { computeAstroAgenda } from './astroAgenda';

const mkAcc = (id: string, email: string): AccountSettings =>
  ({ id, email, accountName: email } as unknown as AccountSettings);

const mkEmail = (id: string, extra: Partial<EmailItem> = {}): EmailItem =>
  ({
    id,
    accountId: 'acc-active',
    sender: 'Cliente',
    senderEmail: 'cliente@empresa.com.br',
    recipient: 'ativa@anectta.com.br',
    subject: 'Assunto',
    snippet: 'Resumo',
    body: 'Mensagem',
    timestamp: '10:00',
    dateStr: '2026-12-03T13:00:00.000Z',
    period: 'today',
    folder: 'inbox',
    priority: 'medium',
    isRead: false,
    ...extra,
  }) as EmailItem;

describe('activeAccountsFilter', () => {
  it('remove e-mails de contas excluídas e mantém os das contas ativas', () => {
    const active = [mkAcc('acc-1', 'ativa@anectta.com.br')];
    const list = [
      mkEmail('m1', { accountId: 'acc-1' }),
      mkEmail('m2', { accountId: 'acc-deleted', recipient: 'excluida@anectta.com.br' }),
      mkEmail('legacy-active', { accountId: undefined, recipient: 'Ativa <ativa@anectta.com.br>' }),
      mkEmail('legacy-deleted', {
        accountId: undefined,
        senderEmail: 'alguem@x.com',
        recipient: 'excluida@anectta.com.br',
      }),
    ];

    const kept = filterEmailsForActiveAccounts(list, active);
    expect(kept.map((e) => e.id)).toEqual(['m1', 'legacy-active']);
    expect(filterEmailsForActiveAccounts(list, [])).toEqual([]);
  });

  it('detecta contas removidas e separa seus e-mails com trava contra lista vazia', () => {
    const prev = [
      mkAcc('acc-1', 'comercial@anectta.com.br'),
      mkAcc('acc-2', 'comercial@anectta.com.br'),
      mkAcc('acc-3', 'financeiro@anectta.com.br'),
    ];
    const next = [mkAcc('acc-1', 'comercial@anectta.com.br')];

    const removed = findRemovedAccounts(prev, next);
    expect(removed.map((a) => a.id)).toEqual(['acc-2', 'acc-3']);
    expect(findRemovedAccounts(prev, [])).toEqual([]);

    const { kept, removedEmailIds } = collectEmailsForRemovedAccounts(
      [
        mkEmail('a', { accountId: 'acc-1' }),
        mkEmail('b', { accountId: 'acc-2' }),
        mkEmail('c', { accountId: 'acc-3' }),
      ],
      new Set(removed.map((a) => a.id))
    );
    expect(kept.map((e) => e.id)).toEqual(['a']);
    expect(removedEmailIds).toEqual(['b', 'c']);
  });

  it('Astro (Resumo do dia e Pendências) não exibe nada da conta excluída após o filtro', () => {
    const now = new Date('2026-12-03T18:00:00.000Z');
    const activeAccounts = [mkAcc('acc-keep', 'ativa@anectta.com.br')];

    const rawEmails: EmailItem[] = [
      // E-mails da conta ativa
      mkEmail('keep-reply', {
        accountId: 'acc-keep',
        folder: 'inbox',
        senderEmail: 'parceiro@cliente.com.br',
        recipient: 'ativa@anectta.com.br',
        subject: 'Proposta comercial',
        body: 'Olá! Você consegue me enviar a proposta assinada até sexta?',
        dateStr: '2026-12-02T12:00:00.000Z',
        isRead: false,
      }),
      // E-mails de uma conta excluída (cobrança, reunião, VIP, newsletter, pendência e follow-up)
      mkEmail('del-payment', {
        accountId: 'acc-deleted',
        folder: 'inbox',
        senderEmail: 'cobranca@fornecedor.com.br',
        recipient: 'excluida@anectta.com.br',
        subject: 'Boleto vence amanhã',
        body: 'Segue boleto no valor de R$ 500,00 com vencimento em 04/12/2026.',
        dateStr: '2026-12-03T10:00:00.000Z',
        isRead: false,
      }),
      mkEmail('del-meeting', {
        accountId: 'acc-deleted',
        folder: 'inbox',
        senderEmail: 'joao@empresa.com.br',
        recipient: 'excluida@anectta.com.br',
        subject: 'Reunião de alinhamento hoje',
        body: 'Nossa reunião será hoje 03/12/2026 às 16h.',
        calendarInvite: {
          uid: 'u1',
          method: 'REQUEST',
          summary: 'Alinhamento',
          date: '2026-12-03',
          startTime: '16:00',
          endTime: '17:00',
          organizerEmail: 'joao@empresa.com.br',
        },
        dateStr: '2026-12-03T09:00:00.000Z',
        isRead: false,
      }),
      mkEmail('del-vip', {
        accountId: 'acc-deleted',
        folder: 'inbox',
        senderEmail: 'vip@cliente.com.br',
        recipient: 'excluida@anectta.com.br',
        subject: 'Urgente',
        body: 'Me retorna assim que puder?',
        dateStr: '2026-12-03T14:00:00.000Z',
        isRead: false,
      }),
      mkEmail('del-news', {
        accountId: 'acc-deleted',
        folder: 'inbox',
        senderEmail: 'newsletter@portal.com.br',
        recipient: 'excluida@anectta.com.br',
        subject: 'Edição da semana',
        body: 'Confira as novidades.',
        listUnsubscribe: 'mailto:unsubscribe@portal.com.br',
        dateStr: '2026-12-03T11:00:00.000Z',
        isRead: false,
      }),
      mkEmail('del-sent-followup', {
        accountId: 'acc-deleted',
        folder: 'sent',
        senderEmail: 'excluida@anectta.com.br',
        recipient: 'lead@prospect.com.br',
        subject: 'Proposta enviada',
        body: 'Conseguiram avaliar nossa proposta?',
        dateStr: '2026-11-28T14:00:00.000Z',
        isRead: true,
      }),
    ];

    const vips = new Set(['vip@cliente.com.br']);
    // Antes do filtro, a conta excluída poluía o Resumo do dia e as Pendências
    const rawDaily = computeDailyDigest(rawEmails, { now, vips });
    const rawAgenda = computeAstroAgenda(rawEmails, {
      myAddresses: ['ativa@anectta.com.br', 'excluida@anectta.com.br'],
      now,
      followUpAfterDays: 3,
    });
    expect(rawDaily.payments.length + rawDaily.meetings.length + rawDaily.vipUnread.length + rawDaily.newslettersUnread).toBeGreaterThan(0);
    expect(rawAgenda.awaitingAnswer.map((i) => i.email.id)).toEqual(['del-sent-followup']);

    const filtered = filterEmailsForActiveAccounts(rawEmails, activeAccounts);
    const daily = computeDailyDigest(filtered, { now, vips });
    const agenda = computeAstroAgenda(filtered, {
      myAddresses: ['ativa@anectta.com.br'],
      now,
      followUpAfterDays: 3,
    });

    expect(daily.payments).toHaveLength(0);
    expect(daily.meetings).toHaveLength(0);
    expect(daily.vipUnread).toHaveLength(0);
    expect(daily.newslettersUnread).toBe(0);
    expect(agenda.awaitingAnswer).toHaveLength(0);
    expect(agenda.needsReply.map((i) => i.email.id)).toEqual(['keep-reply']);
  });

  it('filterSyncableAccounts exclui contas Arquivo (archiveOnly) de qualquer sincronização', () => {
    const active = mkAcc('acc-1', 'comercial@anectta.com.br');
    const archived: AccountSettings = {
      ...mkAcc('acc-2', 'atendimento@anectta.com.br'),
      archiveOnly: true,
    };
    const syncable = filterSyncableAccounts([active, archived]);
    expect(syncable.map((a) => a.id)).toEqual(['acc-1']);
  });
});
