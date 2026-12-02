import { describe, expect, it } from 'vitest';
import type { EmailItem } from '../types/email';
import type { AccountSettings } from '../types/settings';
import {
  buildSnapshot,
  computeLocalModels,
  consolidate,
  mergeGeneral,
  mergeNow,
  slugify,
  type LocalInput,
} from './dashboardModel';

const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 1, 18, 0, 0).getTime();
const at = (h: number) => new Date(NOW - h * HOUR).toISOString();
const ALWAYS = { days: [0, 1, 2, 3, 4, 5, 6], start: 0, end: 24 };
const SHARED = 'cotacao@empresa.com.br';

let n = 0;
const mail = (p: Partial<EmailItem>): EmailItem =>
  ({
    id: `d${++n}`,
    accountId: 'a1',
    sender: 'Cliente',
    senderEmail: 'cli@cliente.com',
    recipient: SHARED,
    subject: 'Cotação de luvas',
    snippet: '',
    body: '',
    timestamp: '10:00',
    period: 'older',
    folder: 'inbox',
    priority: 'medium',
    isRead: false,
    messageIdHeader: `<d${n}@x>`,
    ...p,
  }) as EmailItem;

const account = { id: 'a1', email: SHARED, displayName: 'Cotação' } as AccountSettings;

const input = (emails: EmailItem[], sentHere: string[], operator: string, host: string): LocalInput => ({
  emails,
  tasks: [],
  accounts: [account],
  defaultAccountId: 'a1',
  now: NOW,
  ranges: [7, 30, 0],
  businessHours: ALWAYS,
  leftInboxAt: {},
  wonIds: new Set(),
  commercialAccountIds: new Set(['a1']),
  speedTargetMs: 15 * 60_000,
  sentHereIds: new Set(sentHere),
  upcomingEvents: 0,
  operator: { name: operator, email: '', slug: slugify(operator), host },
  withIds: false,
});

describe('Dashboard de equipe — modelo por conta e por operador', () => {
  // A mesma caixa compartilhada baixada em dois computadores; cada um respondeu uma cotação
  const q1 = mail({ dateStr: at(10) });
  const q2 = mail({ senderEmail: 'b@cli.com', subject: 'Cotação B', dateStr: at(10) });
  const r1 = mail({ folder: 'sent', senderEmail: SHARED, recipient: q1.senderEmail, subject: 'Re: Cotação de luvas', snippet: 'segue proposta', dateStr: at(9), inReplyToHeader: q1.messageIdHeader });
  const r2 = mail({ folder: 'sent', senderEmail: SHARED, recipient: q2.senderEmail, subject: 'Re: Cotação B', snippet: 'segue proposta', dateStr: at(8), inReplyToHeader: q2.messageIdHeader });
  const emails = [q1, q2, r1, r2];
  const norm = (e: EmailItem) => (e.messageIdHeader || '').replace(/[<>]/g, '');

  const pcMaria = computeLocalModels(input(emails, [norm(r1)], 'Maria Souza', 'PC-02'));
  const pcJoao = computeLocalModels(input(emails, [norm(r2)], 'João Lima', 'PC-01'));

  it('atribui a cada operador só o que saiu do computador dele', () => {
    expect(pcMaria.operator.ranges['7']?.cur).toMatchObject({ sent: 1, replies: 1, proposals: 1 });
    expect(pcJoao.operator.ranges['7']?.cur).toMatchObject({ sent: 1, replies: 1, proposals: 1 });
    expect(pcMaria.operator.slug).toBe('maria_souza');
  });

  it('a equipe não duplica a caixa compartilhada, mas soma os operadores', () => {
    const s1 = buildSnapshot(pcMaria, { profile: 'colaborador', now: NOW - 60_000 });
    const s2 = buildSnapshot(pcJoao, { profile: 'colaborador', now: NOW });
    const team = consolidate([s1, s2]);
    expect(team.accounts).toHaveLength(1);
    expect(team.operators).toHaveLength(2);
    const g = mergeGeneral(team.accounts.map((a) => a.general['7']!.cur));
    expect(g.received).toBe(2); // e não 4
    expect(mergeNow(team.accounts.map((a) => a.now)).unreadInbox).toBe(2);
    expect(team.accounts[0].commercial?.ranges['7']?.cur.leads).toBe(2);
  });

  it('o arquivo da rede não leva ids de e-mail', () => {
    const local = computeLocalModels({ ...input(emails, [], 'Maria', 'PC-02'), withIds: true });
    expect(local.accounts[0].now.aging.ids).toBeDefined();
    const text = JSON.stringify(buildSnapshot(local, { profile: 'colaborador', now: NOW }));
    expect(text).not.toContain('"ids"');
    expect(text).not.toContain('"accountId"');
    expect(text).not.toContain(q1.id);
  });
});
