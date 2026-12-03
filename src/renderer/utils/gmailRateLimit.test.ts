import { describe, expect, it } from 'vitest';
import {
  formatGmailRateLimitNotice,
  isGmailAccount,
  isGmailRateLimitError,
} from './gmailRateLimit';

describe('gmailRateLimit', () => {
  it('identifica contas Gmail por e-mail, provedor ou servidor', () => {
    expect(isGmailAccount({ email: 'vendas@gmail.com' })).toBe(true);
    expect(isGmailAccount({ email: 'equipe@googlemail.com' })).toBe(true);
    expect(isGmailAccount({ email: 'contato@empresa.com.br', provider: 'google' })).toBe(true);
    expect(
      isGmailAccount({
        email: 'contato@empresa.com.br',
        incomingServer: { protocol: 'imap', host: 'imap.gmail.com', port: 993, security: 'ssl', username: '' },
      })
    ).toBe(true);
    expect(
      isGmailAccount({
        email: 'comercial@anectta.com.br',
        serverType: 'imap_smtp',
        incomingServer: { protocol: 'imap', host: 'email-ssl.com.br', port: 993, security: 'ssl', username: '' },
      })
    ).toBe(false);
    expect(isGmailAccount(null)).toBe(false);
  });

  it('detecta mensagens reais de limitação de taxa/cota do Gmail sem falsos positivos', () => {
    expect(isGmailRateLimitError('[OVERQUOTA] Bandwidth limits exceeded')).toBe(true);
    expect(isGmailRateLimitError('550 5.4.5 Daily user sending quota exceeded.')).toBe(true);
    expect(isGmailRateLimitError('Too many simultaneous connections (Failure)')).toBe(true);
    expect(isGmailRateLimitError('HTTP 429 Too Many Requests: user-rate limit exceeded')).toBe(true);
    expect(isGmailRateLimitError('450-4.2.1 The user you are trying to contact is receiving mail at a rate')).toBe(true);

    expect(isGmailRateLimitError('Invalid credentials (Failure)')).toBe(false);
    expect(isGmailRateLimitError('connect ECONNREFUSED 127.0.0.1:993')).toBe(false);
    expect(isGmailRateLimitError('')).toBe(false);
  });

  it('formata mensagem amigável para envio e sincronização', () => {
    expect(formatGmailRateLimitNotice('equipe@gmail.com', 'sync')).toContain('recebimento');
    expect(formatGmailRateLimitNotice('equipe@gmail.com', 'sync')).toContain('equipe@gmail.com');
    expect(formatGmailRateLimitNotice('equipe@gmail.com', 'send')).toContain('envio');
    expect(formatGmailRateLimitNotice('equipe@gmail.com', 'send')).toContain('equipe@gmail.com');
  });
});
