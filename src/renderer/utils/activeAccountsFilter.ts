import type { EmailItem } from '@/types/email';
import type { AccountSettings } from '@/types/settings';

/**
 * Filtra a lista de e-mails mantendo apenas os que pertencem a contas ainda configuradas.
 * E-mails com `accountId` exigem que a conta exista em `accounts`; e-mails antigos sem
 * `accountId` só permanecem se corresponderem a algum endereço das contas ativas.
 */
export function filterEmailsForActiveAccounts(
  emails: EmailItem[],
  accounts: AccountSettings[]
): EmailItem[] {
  const activeIds = new Set((accounts || []).map((a) => a?.id).filter(Boolean));
  if (activeIds.size === 0) return [];

  const activeEmails = new Set(
    (accounts || []).map((a) => (a?.email || '').trim().toLowerCase()).filter(Boolean)
  );

  return emails.filter((e) => {
    if (e.accountId) {
      return activeIds.has(e.accountId);
    }
    if (activeEmails.size === 0) return true;
    const sender = (e.senderEmail || '').trim().toLowerCase();
    if (sender && activeEmails.has(sender)) return true;
    const recipient = (e.recipient || '').toLowerCase();
    const cc = (e.cc || '').toLowerCase();
    for (const addr of activeEmails) {
      if (recipient.includes(addr) || cc.includes(addr)) return true;
    }
    return false;
  });
}

/**
 * Identifica contas presentes em `prevAccounts` que foram removidas em `nextAccounts`.
 * Se `nextAccounts` estiver vazio (proteção contra limpeza acidental), retorna [].
 */
export function findRemovedAccounts(
  prevAccounts: AccountSettings[],
  nextAccounts: AccountSettings[]
): AccountSettings[] {
  if (!Array.isArray(nextAccounts) || nextAccounts.length === 0) return [];
  const nextIds = new Set(nextAccounts.map((a) => a?.id).filter(Boolean));
  return (prevAccounts || []).filter((a) => Boolean(a?.id) && !nextIds.has(a.id));
}

/**
 * Separa os e-mails pertencentes às contas removidas para limpeza imediata em memória e no banco.
 */
export function collectEmailsForRemovedAccounts(
  emails: EmailItem[],
  removedAccountIds: Set<string>
): { kept: EmailItem[]; removedEmailIds: string[] } {
  if (removedAccountIds.size === 0) {
    return { kept: emails, removedEmailIds: [] };
  }
  const kept: EmailItem[] = [];
  const removedEmailIds: string[] = [];
  for (const e of emails) {
    if (e.accountId && removedAccountIds.has(e.accountId)) {
      removedEmailIds.push(e.id);
    } else {
      kept.push(e);
    }
  }
  return { kept, removedEmailIds };
}

/**
 * Retorna apenas contas elegíveis para conexão com servidor (IMAP/POP3/IDLE/Backfill).
 * Contas marcadas como Arquivo (`archiveOnly: true`) são somente consulta offline e
 * nunca devem sincronizar com o servidor.
 */
export function filterSyncableAccounts(accounts: AccountSettings[]): AccountSettings[] {
  return (accounts || []).filter((acc) => Boolean(acc) && !acc.archiveOnly);
}
