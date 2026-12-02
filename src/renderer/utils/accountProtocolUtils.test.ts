import { describe, it, expect } from 'vitest';
import type { AccountSettings } from '@/types/settings';
import {
  isArchiveAccount,
  isProtocolLocked,
  findActiveDuplicateAccount,
  resolveSendableAccounts,
  resolveReplyFromAccountId,
  convertAccountToArchive,
  mergeWizardConnectedAccount,
} from './accountProtocolUtils';

const mkAcc = (extra: Partial<AccountSettings> = {}): AccountSettings =>
  ({
    id: 'acc-main',
    accountName: 'corp@anectta.com.br',
    color: '#2563eb',
    isDefault: true,
    displayName: 'Corp',
    email: 'corp@anectta.com.br',
    role: 'Colaborador',
    signature: '',
    serverType: 'imap_smtp',
    incomingServer: {
      protocol: 'imap',
      host: 'imap.anectta.com.br',
      port: 993,
      security: 'ssl',
      username: 'corp@anectta.com.br',
      checkEveryMinutes: 5,
      checkOnStartup: true,
    },
    outgoingServer: {
      host: 'smtp.anectta.com.br',
      port: 465,
      security: 'ssl',
      username: 'corp@anectta.com.br',
    },
    ...extra,
  }) as AccountSettings;

describe('accountProtocolUtils', () => {
  it('trava troca de protocolo quando a conta já tem e-mail e servidor de entrada ou é Arquivo', () => {
    expect(isProtocolLocked(mkAcc())).toBe(true);
    expect(
      isProtocolLocked(
        mkAcc({
          incomingServer: {
            protocol: 'pop3',
            host: '',
            port: 995,
            security: 'ssl',
            username: '',
          },
        })
      )
    ).toBe(false);
    expect(
      isProtocolLocked(
        mkAcc({
          archiveOnly: true,
          incomingServer: {
            protocol: 'pop3',
            host: '',
            port: 995,
            security: 'ssl',
            username: '',
          },
        })
      )
    ).toBe(true);
    expect(isArchiveAccount(mkAcc({ archiveOnly: true }))).toBe(true);
    expect(isArchiveAccount(mkAcc())).toBe(false);
  });

  it('impede segunda conta ativa com o mesmo e-mail, mas permite coexistir com Conta Arquivo', () => {
    const active = mkAcc({ id: 'acc-10', email: 'vendas@anectta.com.br' });
    const archived = mkAcc({
      id: 'acc-arch',
      email: 'vendas@anectta.com.br',
      archiveOnly: true,
    });
    const placeholder = mkAcc({
      id: 'acc-1',
      email: 'vendas@anectta.com.br',
      incomingServer: {
        protocol: 'imap',
        host: '',
        port: 993,
        security: 'ssl',
        username: '',
      },
    });

    expect(findActiveDuplicateAccount([archived, placeholder], 'VENDAS@anectta.com.br')).toBeUndefined();
    expect(findActiveDuplicateAccount([archived, active], 'VENDAS@anectta.com.br')?.id).toBe('acc-10');
    expect(findActiveDuplicateAccount([active], 'vendas@anectta.com.br', 'acc-10')).toBeUndefined();
  });

  it('converte conta para Arquivo, desativa checagem e promove outra conta ativa para principal', () => {
    const popAcc = mkAcc({
      id: 'acc-pop',
      email: 'carlos@anectta.com.br',
      isDefault: true,
      incomingServer: {
        protocol: 'pop3',
        host: 'pop.anectta.com.br',
        port: 995,
        security: 'ssl',
        username: 'carlos@anectta.com.br',
        checkOnStartup: true,
        checkEveryMinutes: 10,
      },
    });
    const secondAcc = mkAcc({ id: 'acc-2', email: 'suporte@anectta.com.br', isDefault: false });

    const next = convertAccountToArchive([popAcc, secondAcc], 'acc-pop');
    const convertedPop = next.find((a) => a.id === 'acc-pop')!;
    const promotedSecond = next.find((a) => a.id === 'acc-2')!;

    expect(convertedPop.archiveOnly).toBe(true);
    expect(convertedPop.isDefault).toBe(false);
    expect(convertedPop.accountName).toBe('corp@anectta.com.br (Arquivo)');
    expect(convertedPop.incomingServer.checkOnStartup).toBe(false);
    expect(convertedPop.incomingServer.checkEveryMinutes).toBe(0);
    expect(promotedSecond.isDefault).toBe(true);
  });

  it('filtra contas enviáveis e escolhe conta ativa correspondente ao responder de uma Conta Arquivo', () => {
    const archiveSales = mkAcc({
      id: 'arch-sales',
      email: 'vendas@anectta.com.br',
      archiveOnly: true,
      isDefault: false,
    });
    const activeSales = mkAcc({
      id: 'act-sales',
      email: 'vendas@anectta.com.br',
      isDefault: false,
    });
    const activeMain = mkAcc({
      id: 'act-main',
      email: 'principal@anectta.com.br',
      isDefault: true,
    });
    const archiveOther = mkAcc({
      id: 'arch-other',
      email: 'antiga@anectta.com.br',
      archiveOnly: true,
      isDefault: false,
    });

    const accounts = [archiveSales, activeSales, activeMain, archiveOther];
    expect(resolveSendableAccounts(accounts).map((a) => a.id)).toEqual(['act-sales', 'act-main']);
    expect(resolveReplyFromAccountId('arch-sales', accounts)).toBe('act-sales');
    expect(resolveReplyFromAccountId('arch-other', accounts)).toBe('act-main');
    expect(resolveReplyFromAccountId('act-sales', accounts)).toBe('act-sales');
  });

  it('preserva Contas Arquivo do mesmo e-mail ao conectar nova conta ativa pelo assistente', () => {
    const archivedSameEmail = mkAcc({
      id: 'acc-pop-arch',
      email: 'carlos@anectta.com.br',
      archiveOnly: true,
      isDefault: false,
    });
    const newImap = mkAcc({
      id: 'acc-new-imap',
      email: 'carlos@anectta.com.br',
      incomingServer: {
        protocol: 'imap',
        host: 'imap.anectta.com.br',
        port: 993,
        security: 'ssl',
        username: 'carlos@anectta.com.br',
      },
    });

    const merged = mergeWizardConnectedAccount([archivedSameEmail], newImap);
    expect(merged.map((a) => a.id)).toEqual(['acc-new-imap', 'acc-pop-arch']);
  });
});
