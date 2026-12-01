import { describe, expect, it } from 'vitest';
import type { EmailItem, TaskItem } from '../types/email';
import {
  buildThreads,
  businessMs,
  computeHeatmap,
  computePeriod,
  computeTopics,
  formatDuration,
  healthScore,
  noiseKind,
  overdueTasks,
  periodWindow,
  topSenders,
  trendPct,
  type DashContext,
} from './dashboardMetrics';

const HOUR = 3_600_000;
// Terça-feira, 01/12/2026, 18:00
const NOW = new Date(2026, 11, 1, 18, 0, 0).getTime();
const ME = 'eu@empresa.com.br';
const ctx: DashContext = { now: NOW, myAddresses: new Set([ME]) };
const at = (hoursAgo: number) => new Date(NOW - hoursAgo * HOUR).toISOString();
/** Horário comercial 24x7 (para testar a lógica sem o calendário). */
const ALWAYS = { days: [0, 1, 2, 3, 4, 5, 6], start: 0, end: 24 };

let n = 0;
function mail(p: Partial<EmailItem>): EmailItem {
  n += 1;
  return {
    id: `m${n}`,
    accountId: 'acc',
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
    messageIdHeader: `<m${n}@x>`,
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
const period = (emails: EmailItem[], tasks: TaskItem[] = [], left: Record<string, number> = {}) =>
  computePeriod(emails, buildThreads(emails, ctx, 'acc'), tasks, win7, ctx, { businessHours: ALWAYS, leftInboxAt: left });

describe('Anexo 1 — ruído', () => {
  it('newsletter, notificação e a exceção dos portais de compras', () => {
    expect(noiseKind(mail({ listUnsubscribe: '<x>' }))).toBe('newsletters');
    expect(noiseKind(mail({ senderEmail: 'marketing@loja.com' }))).toBe('newsletters');
    expect(noiseKind(mail({ senderEmail: 'no-reply@banco.com' }))).toBe('notifications');
    expect(noiseKind(mail({ senderEmail: 'nao-responda@gov.br' }))).toBe('notifications');
    expect(noiseKind(mail({ senderEmail: 'no-reply@ansmtp.ariba.com', listUnsubscribe: '<x>' }))).toBe('priority');
    // Assunto não decide ruído: uma pessoa mandando "oferta" ou "boleto" pede atenção
    expect(noiseKind(mail({ subject: 'Oferta especial / boleto' }))).toBe('priority');
  });
});

describe('Anexo 2 — conversas, SLA, FCR, ping-pong e backlog', () => {
  it('agrupa pela cadeia de cabeçalhos e mede o SLA do 1º e-mail do cliente até a 1ª resposta', () => {
    const a = mail({ dateStr: at(10) });
    const a2 = mail({ dateStr: at(9), subject: 'Re: Pedido de cotação', inReplyToHeader: a.messageIdHeader });
    const emails = [a, a2, reply(a2, 7)];
    const threads = buildThreads(emails, ctx, 'acc');
    expect(threads).toHaveLength(1);
    const p = period(emails);
    expect(p.slaSamples).toBe(1);
    expect(p.slaAvgMs).toBe(3 * HOUR); // do 1º e-mail (10h atrás) até a resposta (7h atrás)
  });

  it('SLA conta só o horário comercial (Seg–Sex, 08h–18h)', () => {
    const bh = { days: [1, 2, 3, 4, 5], start: 8, end: 18 };
    const sexta17h = new Date(2026, 10, 27, 17, 0).getTime();
    const segunda9h = new Date(2026, 10, 30, 9, 0).getTime();
    expect(businessMs(sexta17h, segunda9h, bh)).toBe(2 * HOUR); // 1h na sexta + 1h na segunda
    const sabado = new Date(2026, 10, 28, 10, 0).getTime();
    expect(businessMs(sabado, sabado + 5 * HOUR, bh)).toBe(0);
  });

  it('FCR: uma resposta e nenhuma réplica em 72h; conversas com menos de 72h ainda não contam', () => {
    const a = mail({ subject: 'A', dateStr: at(100) });
    const b = mail({ senderEmail: 'b@x.com', subject: 'B', dateStr: at(100) });
    const bVolta = mail({ senderEmail: 'b@x.com', subject: 'Re: B', dateStr: at(80), inReplyToHeader: '<rb@x>' });
    const recente = mail({ senderEmail: 'c@x.com', subject: 'C', dateStr: at(20) });
    const emails = [a, b, bVolta, recente, reply(a, 98), reply(b, 98, { messageIdHeader: '<rb@x>' }), reply(recente, 19)];
    const p = period(emails);
    expect(p.repliedThreads).toBe(3);
    expect(p.fcrEligible).toBe(2);
    expect(p.fcrThreads).toBe(1);
    expect(p.fcrPct).toBe(50);
    expect(p.reopenedThreads).toBe(1);
  });

  it('ping-pong: mais de 6 mensagens em 7 dias', () => {
    const first = mail({ subject: 'Longa', dateStr: at(60) });
    const msgs: EmailItem[] = [first];
    let prev = first;
    for (let i = 0; i < 6; i++) {
      const m =
        i % 2 === 0
          ? reply(prev, 50 - i * 5)
          : mail({ subject: 'Re: Longa', dateStr: at(50 - i * 5), inReplyToHeader: prev.messageIdHeader });
      msgs.push(m);
      prev = m;
    }
    expect(period(msgs).pingPongIds).toHaveLength(1);
  });

  it('resolvidas, aguardando e > 48h; backlog por conversa (com a data de saída da Caixa)', () => {
    const respondido = mail({ dateStr: at(10) });
    const arquivado = mail({ senderEmail: 'b@x.com', subject: 'Outro', folder: 'archive', dateStr: at(10) });
    const novo = mail({ senderEmail: 'c@x.com', subject: 'Novo', dateStr: at(5) });
    const parado = mail({ senderEmail: 'd@x.com', subject: 'Parado', dateStr: at(60) });
    const news = mail({ senderEmail: 'news@loja.com', subject: 'Semana', dateStr: at(5) });
    const emails = [respondido, arquivado, novo, parado, news, reply(respondido, 9)];
    const p = period(emails, [], { [arquivado.id]: NOW - HOUR });
    expect(p.actionable).toBe(4);
    expect(p.resolvedIds.sort()).toEqual([respondido.id, arquivado.id].sort());
    expect(p.waitingIds).toEqual([novo.id]);
    expect(p.overdueIds).toEqual([parado.id]);
    expect(p.resolutionPct).toBe(50);
    expect(p.backlog).toBe(2); // 4 conversas recebidas − 2 resolvidas no período
  });

  it('backlog fica negativo quando você resolve conversas antigas', () => {
    const antigos = [1, 2, 3].map((i) => mail({ senderEmail: `a${i}@x.com`, subject: `Antigo ${i}`, dateStr: at(24 * 20) }));
    const p = period([...antigos, ...antigos.map((a) => reply(a, 10))]);
    expect(p.actionable).toBe(0);
    expect(p.backlog).toBe(-3);
  });
});

describe('Anexo 5 — Saúde da Caixa', () => {
  it('100 − atrasos (2 cada, máx. 40) − não lidos (1 a cada 500, máx. 30) − tarefas vencidas (3 cada, máx. 30)', () => {
    expect(healthScore({ overdueThreads: 0, unreadInbox: 0, overdueTasks: 0 })).toMatchObject({ score: 100, reason: 'Caixa em dia' });
    const r = healthScore({ overdueThreads: 25, unreadInbox: 12476, overdueTasks: 2 });
    expect(r.penalties).toEqual({ overdue: 40, unread: 24, tasks: 6 });
    expect(r.score).toBe(30);
    expect(r.reason).toBe('25 sem resposta > 48h');
    const tasks = [
      { id: 't1', title: 'a', status: 'todo', priority: 'low', createdAt: at(50), dueDate: '2026-11-20' },
      { id: 't2', title: 'b', status: 'done', priority: 'low', createdAt: at(50), dueDate: '2026-11-20' },
      { id: 't3', title: 'c', status: 'todo', priority: 'low', createdAt: at(50), dueDate: '2026-12-30' },
    ] as TaskItem[];
    expect(overdueTasks(tasks, NOW)).toBe(1);
  });
});

describe('Tópicos, mapa de calor e remetentes', () => {
  it('classifica tópicos pelo assunto (regex financeira do anexo) e marca os urgentes', () => {
    const emails = [
      mail({ subject: 'Cotação de peças', dateStr: at(3) }),
      mail({ senderEmail: 'b@x.com', subject: 'Recibo do mês', dateStr: at(3) }),
      mail({ senderEmail: 'c@x.com', subject: 'URGENTE: sistema com erro', dateStr: at(3) }),
      mail({ senderEmail: 'd@x.com', subject: 'Olá', snippet: 'segue o boleto', dateStr: at(3) }),
    ];
    const t = computeTopics(emails, win7, ctx);
    expect(t.total).toBe(4);
    expect(t.topics.find((x) => x.id === 'cotacoes')?.count).toBe(1);
    expect(t.topics.find((x) => x.id === 'financeiro')?.count).toBe(1); // só o assunto conta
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

  it('variação e duração', () => {
    expect(trendPct(112, 100)).toBe(12);
    expect(trendPct(5, 0)).toBeNull();
    expect(formatDuration(2 * HOUR + 15 * 60_000)).toBe('2h 15m');
    expect(formatDuration(27 * HOUR)).toBe('1d 3h');
  });
});
