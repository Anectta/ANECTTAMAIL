import { describe, expect, it } from 'vitest';
import type { EmailItem, TaskItem } from '../types/email';
import {
  buildReplyIndex,
  computeHeatmap,
  computePeriod,
  computeTopics,
  formatDuration,
  healthScore,
  periodWindow,
  topSenders,
  trendPct,
  type DashContext,
} from './dashboardMetrics';

const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 1, 18, 0, 0).getTime();
const ME = 'eu@empresa.com.br';
const ctx: DashContext = { now: NOW, myAddresses: new Set([ME]) };
const at = (hoursAgo: number) => new Date(NOW - hoursAgo * HOUR).toISOString();

let n = 0;
function mail(p: Partial<EmailItem>): EmailItem {
  n += 1;
  return {
    id: `m${n}`,
    sender: 'Cliente',
    senderEmail: 'cliente@cliente.com',
    recipient: ME,
    subject: 'Pedido de cotação',
    snippet: '',
    body: '',
    timestamp: '10:00',
    period: 'older',
    folder: 'inbox',
    priority: 'medium',
    isRead: true,
    ...p,
  } as EmailItem;
}
const reply = (to: EmailItem, hoursAgo: number, p: Partial<EmailItem> = {}) =>
  mail({
    folder: 'sent',
    sender: 'Eu',
    senderEmail: ME,
    recipient: to.senderEmail,
    subject: `Re: ${to.subject}`,
    dateStr: at(hoursAgo),
    inReplyToHeader: to.messageIdHeader,
    ...p,
  });

const win7 = periodWindow(7, NOW);

describe('Dashboard — respostas, SLA e FCR', () => {
  it('liga a resposta pelo cabeçalho e calcula o tempo médio de resposta', () => {
    const a = mail({ dateStr: at(10), messageIdHeader: '<a@x>' });
    const b = mail({ senderEmail: 'outro@x.com', subject: 'Dúvida', dateStr: at(20), messageIdHeader: '<b@x>' });
    const emails = [a, b, reply(a, 8), reply(b, 16)];
    const p = computePeriod(emails, [], buildReplyIndex(emails, ctx), win7, ctx);
    expect(p.slaSamples).toBe(2);
    expect(p.slaAvgMs).toBe(3 * HOUR); // (2h + 4h) / 2
  });

  it('sem cabeçalho, liga pelo assunto e pelo contato', () => {
    const a = mail({ dateStr: at(10) });
    const r = reply(a, 9, { inReplyToHeader: undefined });
    const idx = buildReplyIndex([a, r], ctx);
    expect(idx.replies.get(a.id)).toHaveLength(1);
  });

  it('FCR: uma resposta e o contato não voltou; reabertura quando ele escreve de novo', () => {
    const a = mail({ subject: 'Assunto A', dateStr: at(30), messageIdHeader: '<a@x>' });
    const b = mail({ senderEmail: 'b@x.com', subject: 'Assunto B', dateStr: at(30), messageIdHeader: '<b@x>' });
    const bVolta = mail({ senderEmail: 'b@x.com', subject: 'Re: Assunto B', dateStr: at(5) });
    const emails = [a, b, bVolta, reply(a, 28), reply(b, 28)];
    const p = computePeriod(emails, [], buildReplyIndex(emails, ctx), win7, ctx);
    expect(p.repliedThreads).toBe(2);
    expect(p.fcrThreads).toBe(1);
    expect(p.fcrPct).toBe(50);
    expect(p.reopenedThreads).toBe(1);
  });
});

describe('Dashboard — resolução e backlog', () => {
  it('separa resolvidos, aguardando (até 48h) e atrasados (> 48h)', () => {
    const respondido = mail({ dateStr: at(10), messageIdHeader: '<r@x>' });
    const arquivado = mail({ senderEmail: 'b@x.com', subject: 'Outro', folder: 'archive', dateStr: at(10) });
    const novo = mail({ senderEmail: 'c@x.com', subject: 'Novo', dateStr: at(5) });
    const parado = mail({ senderEmail: 'd@x.com', subject: 'Parado', dateStr: at(60) });
    const news = mail({ senderEmail: 'news@loja.com', subject: 'Newsletter da semana', listUnsubscribe: '<x>', dateStr: at(5) });
    const emails = [respondido, arquivado, novo, parado, news, reply(respondido, 9)];
    const p = computePeriod(emails, [], buildReplyIndex(emails, ctx), win7, ctx);
    expect(p.actionable).toBe(4);
    expect(p.resolvedIds.sort()).toEqual([respondido.id, arquivado.id].sort());
    expect(p.waitingIds).toEqual([novo.id]);
    expect(p.overdueIds).toEqual([parado.id]);
    expect(p.resolutionPct).toBe(50);
    expect(p.backlog).toBe(2); // 4 entradas − 2 saídas
  });

  it('backlog fica negativo quando você resolve e-mails antigos', () => {
    const antigos = [1, 2, 3].map((i) => mail({ senderEmail: `a${i}@x.com`, subject: `Antigo ${i}`, dateStr: at(24 * 20), messageIdHeader: `<o${i}@x>` }));
    const emails = [...antigos, ...antigos.map((a) => reply(a, 10))];
    const p = computePeriod(emails, [], buildReplyIndex(emails, ctx), win7, ctx);
    expect(p.actionable).toBe(0);
    expect(p.backlog).toBe(-3);
  });

  it('tarefas concluídas no período', () => {
    const tasks = [
      { id: 't1', title: 'a', status: 'done', priority: 'low', createdAt: at(50), completedAt: at(2) },
      { id: 't2', title: 'b', status: 'done', priority: 'low', createdAt: at(500), completedAt: at(400) },
      { id: 't3', title: 'c', status: 'todo', priority: 'low', createdAt: at(2) },
    ] as TaskItem[];
    expect(computePeriod([], tasks, buildReplyIndex([], ctx), win7, ctx).tasksDone).toBe(1);
  });
});

describe('Dashboard — tópicos, mapa de calor e remetentes', () => {
  it('classifica tópicos e marca os urgentes', () => {
    const emails = [
      mail({ subject: 'Cotação de peças', dateStr: at(3) }),
      mail({ senderEmail: 'b@x.com', subject: 'Boleto vencido', dateStr: at(3) }),
      mail({ senderEmail: 'c@x.com', subject: 'URGENTE: sistema com erro', dateStr: at(3) }),
      mail({ senderEmail: 'd@x.com', subject: 'Olá', dateStr: at(3) }),
    ];
    const t = computeTopics(emails, win7, ctx);
    expect(t.total).toBe(4);
    expect(t.topics.find((x) => x.id === 'cotacoes')?.count).toBe(1);
    expect(t.topics.find((x) => x.id === 'financeiro')?.count).toBe(1);
    expect(t.topics.find((x) => x.id === 'suporte')?.count).toBe(1);
    expect(t.urgentIds).toHaveLength(1);
  });

  it('mapa de calor por dia da semana e faixa de horário', () => {
    const seg10 = new Date(2026, 10, 30, 10, 30).toISOString(); // segunda-feira
    const { grid, max } = computeHeatmap([mail({ dateStr: seg10 }), mail({ dateStr: seg10 })], win7);
    expect(grid[0][2]).toBe(2); // Seg, 10h
    expect(max).toBe(2);
  });

  it('junta o mesmo contato escrevendo de endereços diferentes', () => {
    const emails = [
      mail({ sender: 'Jhonata Oliveira', senderEmail: 'jhonata@empresa.com', dateStr: at(3) }),
      mail({ sender: 'Jhonata Oliveira', senderEmail: 'jhonata@empresa.com', dateStr: at(4) }),
      mail({ sender: 'jhonata oliveira', senderEmail: 'jhonata.o@gmail.com', dateStr: at(5) }),
      mail({ sender: 'Outro', senderEmail: 'outro@x.com', dateStr: at(5) }),
    ];
    const top = topSenders(emails, win7);
    expect(top[0]).toMatchObject({ email: 'jhonata@empresa.com', count: 3 });
    expect(top[0].addresses).toHaveLength(2);
  });
});

describe('Dashboard — utilidades', () => {
  it('variação, duração e saúde da caixa', () => {
    expect(trendPct(112, 100)).toBe(12);
    expect(trendPct(5, 0)).toBeNull();
    expect(formatDuration(2 * HOUR + 15 * 60_000)).toBe('2h 15m');
    expect(formatDuration(27 * HOUR)).toBe('1d 3h');
    expect(healthScore({ unreadInbox: 900, inboxTotal: 1000, overdue: 0, taskRate: 100, offlineQueue: 0 }).reason).toBe(
      'Alto volume acumulado'
    );
    expect(healthScore({ unreadInbox: 0, inboxTotal: 10, overdue: 0, taskRate: 100, offlineQueue: 0 })).toEqual({
      score: 100,
      reason: 'Caixa em dia',
    });
  });
});
