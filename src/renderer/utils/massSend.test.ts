import { describe, expect, it } from 'vitest';
import {
  countRecipients,
  massSendConfig,
  moveVisibleIntoBcc,
  planBatches,
  takeDueScheduled,
  type SchedulableItem,
} from './massSend';

const emails = (n: number, domain = 'x.com') => Array.from({ length: n }, (_, i) => `p${i + 1}@${domain}`).join(', ');

describe('configuração', () => {
  it('padrões e limites', () => {
    expect(massSendConfig(undefined)).toEqual({ warnEnabled: true, warnThreshold: 50, batchSize: 50, intervalSeconds: 60 });
    expect(massSendConfig({ massBatchSize: 0, massBatchIntervalSeconds: 1, massWarnThreshold: 99999, massWarnEnabled: false } as any)).toEqual({
      warnEnabled: false,
      warnThreshold: 2000,
      batchSize: 1,
      intervalSeconds: 10,
    });
  });
});

describe('contagem e lotes', () => {
  it('conta cada pessoa uma vez, mesmo repetida em outro campo', () => {
    expect(countRecipients({ to: 'a@x.com, b@x.com', cc: 'A@x.com', bcc: 'c@x.com; "Silva, D" <d@x.com>' })).toEqual({
      to: 2,
      cc: 0,
      bcc: 2,
      total: 4,
    });
  });

  it('divide 120 em CCO em lotes de 50, com Para só no 1º lote', () => {
    const b = planBatches({ to: 'eu@empresa.com', cc: '', bcc: emails(120) }, 50);
    expect(b).toHaveLength(3);
    expect(b[0].to).toBe('eu@empresa.com');
    expect(b[0].bcc.split(', ')).toHaveLength(49);
    expect(b[1].to).toBe('');
    expect(b[1].bcc.split(', ')).toHaveLength(50);
    expect(b[2].bcc.split(', ')).toHaveLength(21);
    const all = b.flatMap((x) => [x.to, x.cc, x.bcc].filter(Boolean).join(', ').split(', '));
    expect(new Set(all).size).toBe(121);
  });

  it('Para grande também é dividido (cada lote vê só o próprio lote)', () => {
    const b = planBatches({ to: emails(7), cc: '', bcc: '' }, 3);
    expect(b.map((x) => x.to.split(', ').length)).toEqual([3, 3, 1]);
  });

  it('passar Para e Cc para CCO', () => {
    expect(moveVisibleIntoBcc({ to: 'a@x.com, b@x.com', cc: 'c@x.com', bcc: 'd@x.com' })).toEqual({
      to: '',
      cc: '',
      bcc: 'a@x.com, b@x.com, c@x.com, d@x.com',
    });
  });
});

describe('lotes agendados', () => {
  const lote = (index: number, at: number): SchedulableItem => ({
    id: `l${index}`,
    scheduledAt: at,
    batch: { groupId: 'g1', index, total: 4, intervalMs: 60_000 },
  });

  it('sai só o lote vencido mais antigo; os outros mantêm o intervalo', () => {
    const now = 1_000_000;
    // App ficou fechado: lotes 2, 3 e 4 já venceram
    const items = [lote(2, now - 180_000), lote(3, now - 120_000), lote(4, now - 60_000), { id: 'comum', scheduledAt: now - 1 }];
    const r = takeDueScheduled(items, now);
    expect(r.due.map((i) => i.id).sort()).toEqual(['comum', 'l2']);
    expect(r.remaining.map((i) => [i.id, i.scheduledAt])).toEqual([
      ['l3', now + 60_000],
      ['l4', now + 120_000],
    ]);
    expect(r.rescheduled).toHaveLength(2);
  });

  it('nada vence antes da hora', () => {
    const now = 5_000;
    const r = takeDueScheduled([lote(2, now + 60_000), lote(3, now + 120_000)], now);
    expect(r.due).toHaveLength(0);
    expect(r.rescheduled).toHaveLength(0);
    expect(r.remaining).toHaveLength(2);
  });
});
