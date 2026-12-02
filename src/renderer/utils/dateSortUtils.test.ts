import { describe, it, expect } from 'vitest';
import type { EmailItem } from '@/types/email';
import { formatReceivedLabel, getEmailTimestampMs } from './dateSortUtils';

const mk = (extra: Partial<EmailItem> = {}): EmailItem =>
  ({
    id: 'msg-1',
    sender: 'Remetente',
    senderEmail: 'rem@empresa.com',
    recipient: 'eu@empresa.com',
    subject: 'Assunto',
    snippet: 'Prévia',
    body: '',
    timestamp: '',
    period: 'today',
    folder: 'inbox',
    priority: 'medium',
    isRead: false,
    ...extra,
  }) as EmailItem;

const NOW = new Date(2026, 11, 2, 13, 30, 0, 0); // 02/12/2026 13:30 local

describe('formatReceivedLabel', () => {
  it('formata hoje como "Hoje HH:mm"', () => {
    const d = new Date(2026, 11, 2, 12, 9, 0, 0);
    expect(formatReceivedLabel(mk({ dateStr: d.toISOString() }), 'received', NOW)).toBe('Hoje 12:09');
  });

  it('formata ontem como "Ontem HH:mm"', () => {
    const d = new Date(2026, 11, 1, 14, 33, 0, 0);
    expect(formatReceivedLabel(mk({ dateStr: d.toISOString() }), 'received', NOW)).toBe('Ontem 14:33');
  });

  it('formata datas anteriores do mesmo ano como "dd/mm HH:mm"', () => {
    const d = new Date(2026, 10, 13, 9, 12, 0, 0);
    expect(formatReceivedLabel(mk({ dateStr: d.toISOString() }), 'received', NOW)).toBe('13/11 09:12');
  });

  it('formata datas de anos anteriores como "dd/mm/aaaa HH:mm"', () => {
    const d = new Date(2025, 11, 2, 12, 9, 0, 0);
    expect(formatReceivedLabel(mk({ dateStr: d.toISOString() }), 'received', NOW)).toBe('02/12/2025 12:09');
  });

  it('seleciona receivedDateStr ou dateStr conforme o critério', () => {
    const sent = new Date(2026, 10, 20, 8, 15, 0, 0).toISOString();
    const received = new Date(2026, 11, 2, 10, 45, 0, 0).toISOString();
    const email = mk({ dateStr: sent, receivedDateStr: received });

    expect(formatReceivedLabel(email, 'received', NOW)).toBe('Hoje 10:45');
    expect(formatReceivedLabel(email, 'sent', NOW)).toBe('20/11 08:15');
  });

  it('faz fallback entre receivedDateStr e dateStr quando um está ausente', () => {
    const d = new Date(2026, 10, 25, 16, 5, 0, 0).toISOString();
    expect(formatReceivedLabel(mk({ receivedDateStr: d }), 'received', NOW)).toBe('25/11 16:05');
    expect(formatReceivedLabel(mk({ receivedDateStr: d }), 'sent', NOW)).toBe('25/11 16:05');
  });

  it('interpreta corretamente rascunhos legados com dateStr "dd/mm/aaaa" sem inverter dia e mês', () => {
    const dec02 = mk({ dateStr: '02/12/2026', timestamp: '09:45' });
    expect(formatReceivedLabel(dec02, 'received', NOW)).toBe('Hoje 09:45');
    const dec02Ms = getEmailTimestampMs(dec02);
    expect(new Date(dec02Ms).getMonth()).toBe(11);
    expect(new Date(dec02Ms).getDate()).toBe(2);
    expect(new Date(dec02Ms).getHours()).toBe(9);
    expect(new Date(dec02Ms).getMinutes()).toBe(45);

    const nov20 = mk({ dateStr: '20/11/2026', timestamp: '18:05' });
    expect(formatReceivedLabel(nov20, 'received', NOW)).toBe('20/11 18:05');
    const nov20Ms = getEmailTimestampMs(nov20);
    expect(new Date(nov20Ms).getMonth()).toBe(10);
    expect(new Date(nov20Ms).getDate()).toBe(20);
  });

  it('retorna timestamp de fallback quando não há data válida', () => {
    expect(formatReceivedLabel(mk({ timestamp: '11:43', dateStr: undefined }), 'received', NOW)).toBe('11:43');
    expect(formatReceivedLabel(mk({ timestamp: '04 Nov', dateStr: 'invalida' }), 'received', NOW)).toBe('04 Nov');
  });
});
