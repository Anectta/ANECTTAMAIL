import type { AccountSettings } from '@/types/settings';

const GMAIL_RATE_LIMIT_RE =
  /\b(overquota|rate[\s-]?limit|429|4\.7\.0|4\.7\.28|5\.4\.5|450[\s-]4\.2\.1|454[\s-]4\.7\.0)\b|bandwidth limits|too many simultaneous connections|daily (?:user )?sending quota|exceeded a quota|sending limit|receiving limit|temporarily deferred|user-rate limit/i;

/** Verifica se a conta configurada pertence ao Gmail / Google Workspace. */
export function isGmailAccount(account?: Partial<AccountSettings> | null): boolean {
  if (!account) return false;
  if (
    account.provider === 'google' ||
    account.serverType === 'google' ||
    account.oauthProvider === 'google'
  ) {
    return true;
  }
  const email = (account.email || '').trim().toLowerCase();
  if (email.endsWith('@gmail.com') || email.endsWith('@googlemail.com')) {
    return true;
  }
  const hosts = [account.incomingServer?.host, account.outgoingServer?.host]
    .filter(Boolean)
    .map((h) => String(h).trim().toLowerCase());
  return hosts.some(
    (h) => h.includes('gmail.com') || h.includes('googlemail.com') || h.includes('smtp.google.com')
  );
}

/** Detecta mensagens de erro típicas de limitação temporária / cota no Gmail. */
export function isGmailRateLimitError(errorMessage?: string | null): boolean {
  if (!errorMessage) return false;
  return GMAIL_RATE_LIMIT_RE.test(errorMessage);
}

/** Formata um aviso amigável em português sobre limitação temporária do Gmail. */
export function formatGmailRateLimitNotice(
  accountEmail: string,
  direction: 'sync' | 'send'
): string {
  const emailLabel = accountEmail || 'sua conta Gmail';
  if (direction === 'send') {
    return `⚠️ O Gmail limitou temporariamente o envio da conta ${emailLabel}. Aguarde alguns minutos antes de tentar enviar novamente.`;
  }
  return `⚠️ O Gmail limitou temporariamente o recebimento da conta ${emailLabel}. Aguarde alguns minutos e tente novamente.`;
}
