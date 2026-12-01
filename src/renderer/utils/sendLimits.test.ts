import { describe, expect, it } from 'vitest';
import type { EmailItem } from '../types/email';
import {
  DAY_MS,
  HOUR_MS,
  accountLimits,
  accountSendEntries,
  detectSendProvider,
  earliestFit,
  limitWindows,
  planBatchTimes,
  recipientsInMessage,
  usageIn,
  type SendLogEntry,
} from './sendLimits';

const acc = (email: string, host = '', protocol: 'imap' | 'pop3' = 'imap', extra: Record<string, unknown> = {}) =>
  ({
    id: 'a1',
    email,
    incomingServer: { protocol, host, port: 993, security: 'ssl' },
    outgoingServer: { host: host.replace(/^(imap|pop)/, 'smtp'), port: 465, security: 'ssl' },
    ...extra,
  }) as any;

describe('provedor e limites sugeridos', () => {
  it('reconhece os principais provedores', () => {
    expect(detectSendProvider(acc('ana@gmail.com', 'imap.gmail.com'))).toBe('gmail');
    expect(detectSendProvider(acc('ana@empresa.com.br', 'imap.gmail.com'))).toBe('workspace');
    expect(detectSendProvider(acc('ana@empresa.com.br', 'outlook.office365.com'))).toBe('m365');
    expect(detectSendProvider(acc('ana@hotmail.com', 'outlook.office365.com'))).toBe('outlook');
    expect(detectSendProvider(acc('ana@icloud.com', 'imap.mail.me.com'))).toBe('icloud');
    expect(detectSendProvider(acc('ana@empresa.com.br', 'imap.email-ssl.com.br'))).toBe('locaweb');
    expect(detectSendProvider(acc('ana@uol.com.br', 'imap.uol.com.br'))).toBe('uol');
    expect(detectSendProvider(acc('ana@terra.com.br', 'imap.terra.com.br'))).toBe('terra');
    expect(detectSendProvider(acc('ana@empresa.com.br', 'mail.empresa.com.br'))).toBe('generic');
  });

  it('Locaweb limita por hora; ajuste do usuário vale (perHour 0 = sem limite por hora)', () => {
    const lw = acc('ana@empresa.com.br', 'imap.email-ssl.com.br');
    expect(accountLimits(lw)).toMatchObject({ perDay: 1000, perHour: 100, perMessage: 100, custom: false });
    expect(accountLimits(lw, { accountLimits: { a1: { perDay: 2400, perHour: 0 } } } as any)).toMatchObject({
      perDay: 2400,
      perHour: undefined,
      custom: true,
    });
  });
});

describe('contagem dos envios', () => {
  const now = 10 * DAY_MS;
  const log: SendLogEntry[] = [
    { accountId: 'a1', at: now - HOUR_MS, count: 50, messageId: '<m1@app>', localId: 'loc1' },
    { accountId: 'a1', at: now - 30 * HOUR_MS, count: 99 }, // fora das 24 h
    { accountId: 'outra', at: now - HOUR_MS, count: 7 },
  ];
  const sent = (id: string, hoursAgo: number, extra: Partial<EmailItem> = {}) =>
    ({ id, accountId: 'a1', folder: 'sent', dateStr: new Date(now - hoursAgo * HOUR_MS).toISOString(), recipient: 'x@y.com, z@y.com', ...extra }) as EmailItem;
  const emails = [
    sent('loc1', 1), // cópia local do envio do app
    sent('srv1', 2, { messageIdHeader: '<M1@app>' }), // cópia do servidor do mesmo envio
    sent('web1', 3, { messageIdHeader: '<w1@webmail>', recipient: 'a@b.com', cc: 'c@d.com', bcc: 'e@f.com' }), // webmail
    sent('velho', 30), // fora das 24 h
  ];

  it('IMAP: soma o que saiu por outros aparelhos sem contar de novo o que o app enviou', () => {
    const r = accountSendEntries(acc('ana@empresa.com.br', 'imap.gmail.com'), log, emails, now);
    expect(r.includesServer).toBe(true);
    expect(usageIn(r.entries, DAY_MS, now)).toBe(50 + 3);
  });

  it('POP3: só o que saiu por este app', () => {
    const r = accountSendEntries(acc('ana@empresa.com.br', 'pop.empresa.com.br', 'pop3'), log, emails, now);
    expect(r.includesServer).toBe(false);
    expect(usageIn(r.entries, DAY_MS, now)).toBe(50);
  });

  it('destinatários de uma mensagem, sem repetir', () => {
    expect(recipientsInMessage({ recipient: 'a@x.com, A@x.com', cc: 'b@x.com', bcc: '"C" <c@x.com>' })).toBe(3);
  });
});

describe('quando o envio cabe nos limites', () => {
  const t0 = 1_000_000_000;

  it('Locaweb (100 por hora): lotes de 50 a cada minuto → o 3º espera a hora virar', () => {
    const times = planBatchTimes([50, 50, 50], t0, 60_000, [], limitWindows({ perDay: 1000, perHour: 100 }));
    expect(times[0]).toBe(t0);
    expect(times[1]).toBe(t0 + 60_000);
    expect(times[2]).toBe(t0 + HOUR_MS + 1000);
  });

  it('limite do dia quase cheio: espera os envios antigos saírem das 24 h', () => {
    const entries = [
      { at: t0 - 20 * HOUR_MS, count: 300 },
      { at: t0 - 2 * HOUR_MS, count: 180 },
    ];
    const at = earliestFit(entries, 50, t0, limitWindows({ perDay: 500 }));
    expect(at).toBe(t0 - 20 * HOUR_MS + DAY_MS + 1000);
  });

  it('sem limites, lotes a cada intervalo', () => {
    expect(planBatchTimes([10, 10], t0, 60_000, [], [])).toEqual([t0, t0 + 60_000]);
  });
});
