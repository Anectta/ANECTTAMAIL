import { describe, expect, it } from 'vitest';
import type { EmailItem } from '../types/email';
import type { AccountSettings } from '../types/settings';
import { buildThreads, type DashContext } from './dashboardMetrics';
import {
  boxStats,
  buildLeads,
  computeCommercial,
  computeRadar,
  detectCommercialAccounts,
  portalStats,
  sellerRanking,
} from './commercialMetrics';

const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 1, 18, 0, 0).getTime();
const BOX = 'cotacao@empresa.com.br';
const ctx: DashContext = { now: NOW, myAddresses: new Set([BOX]) };
const at = (hoursAgo: number) => new Date(NOW - hoursAgo * HOUR).toISOString();
const ALWAYS = { days: [0, 1, 2, 3, 4, 5, 6], start: 0, end: 24 };
const fmt = (ms: number) => `${Math.round(ms / HOUR)}h`;
const win = { from: NOW - 30 * 24 * HOUR, to: NOW };

let n = 0;
function mail(p: Partial<EmailItem>): EmailItem {
  n += 1;
  return {
    id: `c${n}`,
    accountId: 'box',
    sender: 'Cliente A',
    senderEmail: 'compras@cliente-a.com',
    recipient: BOX,
    subject: 'Cotação de luvas',
    snippet: '',
    body: '',
    timestamp: '10:00',
    period: 'older',
    folder: 'inbox',
    priority: 'medium',
    isRead: true,
    messageIdHeader: `<c${n}@x>`,
    ...p,
  } as EmailItem;
}
const send = (to: EmailItem, hoursAgo: number, p: Partial<EmailItem> = {}) =>
  mail({
    folder: 'sent',
    sender: 'Ana Vendas',
    senderEmail: BOX,
    recipient: to.senderEmail,
    subject: `Re: ${to.subject}`,
    dateStr: at(hoursAgo),
    inReplyToHeader: to.messageIdHeader,
    ...p,
  });
const leadsOf = (emails: EmailItem[], won = new Set<string>()) =>
  buildLeads(buildThreads(emails, ctx, 'box'), new Set(['box']), won);

describe('Aba Comercial — máquina de estados', () => {
  it('detecta as caixas comerciais pelo endereço', () => {
    const accs = [
      { id: '1', email: 'cotacao@presty.com.br' },
      { id: '2', email: 'comercial@anectta.com.br' },
      { id: '3', email: 'vendas@anectta.com.br' },
      { id: '4', email: 'suporte@anectta.com.br' },
    ] as AccountSettings[];
    expect(detectCommercialAccounts(accs)).toEqual(['1', '2', '3']);
  });

  it('lead → proposta (anexo .pdf) → negociação → pedido fechado (PO)', () => {
    const lead = mail({ dateStr: at(100) });
    const proposta = send(lead, 99, { attachments: [{ id: 'a', name: 'Proposta 123.pdf', size: 10 }], hasAttachment: true });
    const replica = mail({ subject: 'Re: Cotação de luvas', dateStr: at(90), inReplyToHeader: proposta.messageIdHeader });
    const po = mail({ subject: 'Pedido de compra 4471', dateStr: at(5), inReplyToHeader: replica.messageIdHeader });
    const [l] = leadsOf([lead, proposta, replica, po]);
    expect(l.stage).toBe(4);
    expect(l.closed?.manual).toBe(false);
    const c = computeCommercial([l], win, NOW, ALWAYS);
    expect(c).toMatchObject({ leads: 1, proposals: 1, negotiation: 1, closed: 1, conversionPct: 100 });
    expect(c.speedAvgMs).toBe(HOUR);
  });

  it('proposta pelos termos do anexo; "aprovado" só conta depois da proposta', () => {
    const semProposta = mail({ subject: 'Orçamento aprovado?', dateStr: at(50) });
    const lead = mail({ senderEmail: 'b@cli.com', subject: 'Preciso de preço', dateStr: at(50) });
    const proposta = send(lead, 49, { snippet: 'Segue proposta conforme solicitado' });
    const ok = mail({ senderEmail: 'b@cli.com', subject: 'Re: Preciso de preço', snippet: 'Aprovado, pode faturar', dateStr: at(10), inReplyToHeader: proposta.messageIdHeader });
    const leads = leadsOf([semProposta, lead, proposta, ok]);
    expect(leads.find((l) => l.start.id === semProposta.id)?.stage).toBe(1);
    expect(leads.find((l) => l.start.id === lead.id)?.stage).toBe(4);
  });

  it('pedido marcado à mão como fechado', () => {
    const lead = mail({ dateStr: at(10) });
    const [l] = leadsOf([lead], new Set([lead.id]));
    expect(l.closed?.manual).toBe(true);
  });

  it('portal Ariba: RFQ é lead e PO é pedido fechado; outros avisos do portal não contam', () => {
    const rfq = mail({ sender: 'SAP Ariba', senderEmail: 'network_accounts@ansmtp.ariba.com', subject: 'Request for Quotation 991', dateStr: at(20) });
    const po = mail({ sender: 'SAP Ariba', senderEmail: 'network_accounts@ansmtp.ariba.com', subject: 'Purchase Order PO#5512', dateStr: at(10) });
    const aviso = mail({ sender: 'SAP Ariba', senderEmail: 'network_accounts@ansmtp.ariba.com', subject: 'Sua senha expira', dateStr: at(10) });
    const leads = leadsOf([rfq, po, aviso]);
    expect(leads).toHaveLength(2);
    expect(portalStats(leads, win)).toEqual([{ portal: 'SAP Ariba', quotes: 1, orders: 1 }]);
  });
});

describe('Aba Comercial — esfriando, vácuo, radar, ranking e caixas', () => {
  it('esfriando (48–72h) e vácuo (> 72h) sem retorno do cliente', () => {
    const a = mail({ dateStr: at(100) });
    const b = mail({ senderEmail: 'b@cli.com', subject: 'Cotação B', dateStr: at(70) });
    const emails = [a, b, send(a, 80, { snippet: 'segue proposta' }), send(b, 60, { snippet: 'segue proposta' })];
    const c = computeCommercial(leadsOf(emails), win, NOW, ALWAYS);
    expect(c.vacuumIds).toHaveLength(1);
    expect(c.coolingIds).toHaveLength(1);
  });

  it('radar: atrasado acima da meta, follow-up e fechado', () => {
    const atrasada = mail({ sender: 'Grupo Alfa', senderEmail: 'alfa@cli.com', subject: 'Cotação urgente', dateStr: at(3) });
    const lida = mail({ sender: 'Leve Saúde', senderEmail: 'leve@cli.com', subject: 'Cotação X', dateStr: at(30) });
    const proposta = send(lida, 29, {
      snippet: 'segue proposta',
      recipientTracking: [{ name: 'Leve', email: 'leve@cli.com', status: 'opened', openedDateStr: at(2) }],
    });
    const events = computeRadar(leadsOf([atrasada, lida, proposta]), NOW, ALWAYS, 15 * 60_000, fmt);
    expect(events.map((e) => e.kind)).toEqual(['late', 'followup']);
    expect(events[0].name).toBe('Grupo Alfa');
  });

  it('ranking por vendedor e gargalos por caixa', () => {
    const a = mail({ dateStr: at(100) });
    const b = mail({ senderEmail: 'b@cli.com', subject: 'Cotação B', dateStr: at(100) });
    const parada = mail({ senderEmail: 'c@cli.com', subject: 'Cotação C', dateStr: at(60) });
    const emails = [a, b, parada, send(a, 99, { snippet: 'segue proposta' }), send(b, 98, { sender: 'Bruno', snippet: 'segue proposta' })];
    const leads = leadsOf(emails);
    const rank = sellerRanking(leads, win, ALWAYS);
    expect(rank.map((r) => r.name).sort()).toEqual(['Ana Vendas', 'Bruno']);
    const [box] = boxStats(leads, ['box'], win, NOW);
    expect(box).toMatchObject({ leads: 3 });
    expect(box.agingIds).toEqual([parada.id]);
  });
});
