import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createTransport } = vi.hoisted(() => ({ createTransport: vi.fn() }));
vi.mock('nodemailer', () => ({ default: { createTransport } }));
vi.mock('imapflow', () => ({ ImapFlow: vi.fn() }));
vi.mock('./tlsTrust', () => ({ isTlsHostTrusted: () => false }));
vi.mock('./mailService', () => ({
  MailService: { testIncomingConnection: vi.fn().mockResolvedValue({ success: true }) },
}));

import { testAccount } from './connectionTest';
import { smtpEhloName } from './smtpEhlo';

describe('teste da conta: envio (SMTP)', () => {
  beforeEach(() => {
    createTransport.mockReset();
    createTransport.mockReturnValue({ verify: vi.fn().mockResolvedValue(true), close: vi.fn() });
  });

  it('se apresenta ao servidor com o mesmo nome do envio de verdade (Terra recusa "[127.0.0.1]")', async () => {
    const res = await testAccount({
      incoming: { protocol: 'pop3', host: 'pop.terra.com.br', port: 995, security: 'ssl' },
      outgoing: { protocol: 'smtp', host: 'smtp.terra.com.br', port: 465, security: 'ssl' },
      user: 'cotacao@prestymedick.com.br',
      pass: 'x',
    });
    expect(res.outgoing.ok).toBe(true);
    expect(createTransport).toHaveBeenCalledTimes(1);
    const opts = createTransport.mock.calls[0][0];
    expect(opts.name).toBe('prestymedick.com.br');
    expect(opts.name).toBe(smtpEhloName('cotacao@prestymedick.com.br'));
  });
});
