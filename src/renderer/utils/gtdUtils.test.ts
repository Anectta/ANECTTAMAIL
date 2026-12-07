import { describe, expect, it } from 'vitest';
import type { EmailItem, TaskItem } from '../types/email';
import {
  buildDelegateFollowUpDraft,
  computeFollowUpDueDate,
  getTaskGtdBucket,
  isTwoMinuteEmail,
} from './gtdUtils';

function makeEmail(overrides: Partial<EmailItem> = {}): EmailItem {
  return {
    id: 'em-1',
    sender: 'Marina Costa',
    senderEmail: 'marina@cliente.com.br',
    recipient: 'voce@empresa.com.br',
    subject: 'Pode aprovar a arte final hoje?',
    snippet: 'Precisamos apenas do seu OK para mandar para a grafica.',
    body: 'Bom dia! Podemos seguir com a producao do banner hoje?',
    timestamp: '09:14',
    period: 'today',
    folder: 'inbox',
    priority: 'medium',
    isRead: false,
    ...overrides,
  };
}

describe('gtdUtils', () => {
  it('identifica e-mails curtos humanos de decisão rápida na Regra dos 2 Minutos', () => {
    expect(isTwoMinuteEmail(makeEmail())).toBe(true);
    expect(
      isTwoMinuteEmail(
        makeEmail({
          subject: 'Confirmacao de reuniao',
          body: 'Oi, confirma presenca amanha as 15h.',
        })
      )
    ).toBe(true);
  });

  it('rejeita newsletters, no-reply, e-mails longos, com anexos reais ou fora da caixa', () => {
    expect(isTwoMinuteEmail(makeEmail({ senderEmail: 'no-reply@sistema.com' }))).toBe(false);
    expect(isTwoMinuteEmail(makeEmail({ listUnsubscribe: '<https://x.com/unsub>' }))).toBe(false);
    expect(isTwoMinuteEmail(makeEmail({ folder: 'sent' }))).toBe(false);
    expect(
      isTwoMinuteEmail(
        makeEmail({
          attachments: [{ id: 'a1', name: 'contrato.pdf', size: 120000 }],
        })
      )
    ).toBe(false);
    expect(
      isTwoMinuteEmail(
        makeEmail({
          body: 'Texto longo de relatorio. '.repeat(30) + 'Pode confirmar?',
        })
      )
    ).toBe(false);
  });

  it('ignora assinaturas inline ao avaliar anexos na Regra dos 2 Minutos', () => {
    expect(
      isTwoMinuteEmail(
        makeEmail({
          attachments: [{ id: 'sig1', name: 'logo.png', size: 4000, isSignature: true }],
        })
      )
    ).toBe(true);
  });

  it('classifica raias GTD mantendo compatibilidade com tarefas antigas', () => {
    const base: TaskItem = {
      id: 't1',
      title: 'Revisar proposta',
      status: 'todo',
      priority: 'medium',
      createdAt: '2026-12-06T12:00:00.000Z',
    };
    expect(getTaskGtdBucket(base)).toBe('next_action');
    expect(getTaskGtdBucket({ ...base, gtdBucket: 'waiting' })).toBe('waiting');
    expect(getTaskGtdBucket({ ...base, gtdBucket: 'someday' })).toBe('someday');
    expect(getTaskGtdBucket({ ...base, gtdBucket: 'waiting', status: 'done' })).toBe('done');
  });

  it('calcula prazo de cobrança pulando fins de semana', () => {
    // Sexta-feira 04/12/2026 + 1 dia útil -> Segunda 07/12/2026
    const friday = new Date(2026, 11, 4, 10, 0, 0);
    expect(computeFollowUpDueDate(1, friday)).toBe('2026-12-07');
    expect(computeFollowUpDueDate(3, friday)).toBe('2026-12-09');
  });

  it('gera rascunho de cobrança para tarefa delegada', () => {
    const draft = buildDelegateFollowUpDraft({
      id: 't2',
      title: 'Validar CNPJ do contrato',
      status: 'todo',
      priority: 'high',
      gtdBucket: 'waiting',
      delegatedTo: 'juridico@empresa.com.br',
      createdAt: '2026-12-06T12:00:00.000Z',
    });
    expect(draft.to).toBe('juridico@empresa.com.br');
    expect(draft.subject).toContain('Validar CNPJ do contrato');
    expect(draft.body).toContain('Validar CNPJ do contrato');
  });
});
