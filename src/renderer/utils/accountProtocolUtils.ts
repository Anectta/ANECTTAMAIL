import type { AccountSettings } from '@/types/settings';

/**
 * Indica se a conta está configurada apenas como Arquivo offline (somente consulta).
 */
export function isArchiveAccount(acc?: Pick<AccountSettings, 'archiveOnly'> | null): boolean {
  return Boolean(acc?.archiveOnly);
}

/**
 * Uma conta já configurada (com e-mail e servidor de entrada definidos) ou marcada como Arquivo
 * tem o protocolo travado: não pode alternar entre IMAP e POP3 posteriormente.
 */
export function isProtocolLocked(acc?: AccountSettings | null): boolean {
  if (!acc) return false;
  if (acc.archiveOnly) return true;
  const hasEmail = Boolean((acc.email || '').trim());
  const hasHost = Boolean((acc.incomingServer?.host || '').trim());
  return hasEmail && hasHost;
}

/**
 * Procura outra conta ATIVA (não-Arquivo) com o mesmo endereço de e-mail.
 * Ignora contas-placeholder vazias ('acc-1' sem servidor configurado).
 */
export function findActiveDuplicateAccount(
  accounts: AccountSettings[],
  email: string,
  excludeId?: string
): AccountSettings | undefined {
  const norm = (email || '').trim().toLowerCase();
  if (!norm) return undefined;
  return accounts.find((a) => {
    if (!a || a.archiveOnly) return false;
    if (excludeId && a.id === excludeId) return false;
    if (a.id === 'acc-1' && !(a.incomingServer?.host || '').trim()) return false;
    return (a.email || '').trim().toLowerCase() === norm;
  });
}

/**
 * Filtra apenas contas habilitadas para envio (exclui Contas Arquivo).
 */
export function resolveSendableAccounts(accounts: AccountSettings[]): AccountSettings[] {
  return accounts.filter((a) => !a.archiveOnly);
}

/**
 * Ao responder ou encaminhar uma mensagem, resolve qual conta ativa deve figurar em "De:":
 * se a mensagem pertencer a uma Conta Arquivo, seleciona a conta ativa do mesmo e-mail,
 * ou a conta ativa principal.
 */
export function resolveReplyFromAccountId(
  emailAccountId: string | undefined,
  accounts: AccountSettings[],
  fallbackActiveId?: string
): string {
  const sendable = resolveSendableAccounts(accounts);
  if (sendable.length === 0) return fallbackActiveId || emailAccountId || '';

  const sourceAcc = emailAccountId ? accounts.find((a) => a.id === emailAccountId) : undefined;
  if (sourceAcc && !sourceAcc.archiveOnly) {
    return sourceAcc.id;
  }

  if (sourceAcc?.email) {
    const sourceEmailNorm = sourceAcc.email.trim().toLowerCase();
    const matchingActive = sendable.find(
      (a) => (a.email || '').trim().toLowerCase() === sourceEmailNorm
    );
    if (matchingActive) return matchingActive.id;
  }

  const defaultActive = sendable.find((a) => a.isDefault);
  if (defaultActive) return defaultActive.id;

  if (fallbackActiveId && sendable.some((a) => a.id === fallbackActiveId)) {
    return fallbackActiveId;
  }

  return sendable[0].id;
}

/**
 * Converte uma conta existente em Conta Arquivo (somente consulta offline).
 * Preserva todos os e-mails locais já baixados, desativa envio/recebimento
 * e promove outra conta ativa para principal caso a conta convertida fosse a padrão.
 */
export function convertAccountToArchive(
  accounts: AccountSettings[],
  accountId: string
): AccountSettings[] {
  const targetWasDefault = accounts.some((a) => a.id === accountId && a.isDefault);
  const converted = accounts.map((acc) => {
    if (acc.id !== accountId) return acc;
    const baseName = (acc.accountName || acc.email || 'Conta').trim();
    const archiveName = /\(Arquivo\)$/i.test(baseName) ? baseName : `${baseName} (Arquivo)`;
    return {
      ...acc,
      archiveOnly: true,
      isDefault: false,
      accountName: archiveName,
      incomingServer: {
        ...acc.incomingServer,
        checkOnStartup: false,
        checkEveryMinutes: 0,
      },
    };
  });

  if (!targetWasDefault) return converted;

  const firstActive = converted.find((a) => !a.archiveOnly);
  if (!firstActive) return converted;

  return converted.map((a) => (a.id === firstActive.id ? { ...a, isDefault: true } : a));
}

/**
 * Ao concluir a conexão de uma nova conta no assistente, preserva integralmente todas as
 * Contas Arquivo (mesmo que compartilhem o mesmo endereço de e-mail) e substitui apenas
 * o placeholder inicial ou eventual conta ativa pré-existente do mesmo e-mail.
 */
export function mergeWizardConnectedAccount(
  existingAccounts: AccountSettings[],
  newAccount: AccountSettings
): AccountSettings[] {
  const newEmailNorm = (newAccount.email || '').trim().toLowerCase();
  const filtered = existingAccounts.filter((a) => {
    if (a.archiveOnly) return true;
    if (a.id === 'acc-1') return false;
    return (a.email || '').trim().toLowerCase() !== newEmailNorm;
  });
  return [newAccount, ...filtered];
}
