import { describe, expect, it } from 'vitest';
import { SMTP_EHLO_FALLBACK, smtpEhloName } from './smtpEhlo';

describe('smtpEhloName (apresentação ao servidor de envio)', () => {
  it('usa o domínio do login', () => {
    expect(smtpEhloName('cotacao@prestymedick.com.br')).toBe('prestymedick.com.br');
    expect(smtpEhloName('  Fulano@Empresa.COM.br ')).toBe('empresa.com.br');
  });

  it('contas @terra.com.br usam o nome neutro', () => {
    expect(smtpEhloName('alguem@terra.com.br')).toBe(SMTP_EHLO_FALLBACK);
  });

  it('domínio com acento vai em ASCII', () => {
    expect(smtpEhloName('contato@ação.com.br')).toBe('xn--ao-siap.com.br');
  });

  it('nunca devolve vazio, IP de loopback ou domínio inválido', () => {
    for (const login of ['', 'semarroba', 'fulano@', 'fulano@empresa', 'fulano@empresa .com', 'x@-a.com']) {
      expect(smtpEhloName(login), login).toBe(SMTP_EHLO_FALLBACK);
    }
  });
});
