import { describe, expect, it } from 'vitest';
import type { CustomFolder, EmailItem } from '@/types/email';
import {
  applyRulesToEmails,
  countRuleMatches,
  duplicateRule,
  evaluateRulesForEmail,
  reorderRules,
  type MailRule,
} from './rulesService';

function makeEmail(partial: Partial<EmailItem> & { id: string }): EmailItem {
  return {
    accountId: 'acc-1',
    sender: 'Remetente Padrão',
    senderEmail: 'contato@empresa.com',
    recipient: 'eu@allomail.app',
    subject: 'Assunto padrão',
    snippet: 'Prévia',
    body: '',
    timestamp: '07/12 10:00',
    dateStr: '2026-12-07T13:00:00.000Z',
    period: 'today',
    folder: 'inbox',
    priority: 'medium',
    isRead: false,
    isStarred: false,
    ...partial,
  };
}

function makeRule(partial: Partial<MailRule>): MailRule {
  return {
    id: 'r1',
    name: 'Regra Teste',
    enabled: true,
    matchMode: 'all',
    conditions: [{ id: 'c1', field: 'subject', operator: 'contains', value: 'teste' }],
    actions: { markAsRead: true },
    createdAt: '2026-12-07T10:00:00.000Z',
    ...partial,
  };
}

describe('rulesService (Motor de Regras Automáticas)', () => {
  it('faz matching sem acento e também dentro de bodyHtml quando body está vazio', () => {
    const email = makeEmail({
      id: 'm1',
      subject: 'Orçamento de Serviços',
      body: '',
      bodyHtml: '<style>.x{}</style><p>Sua fatura digital com vencimento em 14/12 está pronta.</p>',
    });

    const accentRule = makeRule({
      conditions: [{ id: 'c1', field: 'subject', operator: 'contains', value: 'orcamento' }],
      actions: { setCategory: 'Finanças', markAsImportant: true },
    });

    const htmlBodyRule = makeRule({
      id: 'r2',
      conditions: [{ id: 'c2', field: 'body', operator: 'contains', value: 'fatura digital' }],
      actions: { setPriority: 'high' },
    });

    const res = evaluateRulesForEmail(email, [accentRule, htmlBodyRule]);
    expect(res.matched).toBe(true);
    expect(res.email.category).toBe('Finanças');
    expect(res.email.isImportant).toBe(true);
    expect(res.email.priority).toBe('high');
  });

  it('suporta equals, starts_with, ends_with e not_contains sobre sender e senderEmail', () => {
    const email = makeEmail({
      id: 'm1',
      sender: 'Vivo Empresas',
      senderEmail: 'fatura@vivo.com.br',
    });

    expect(
      evaluateRulesForEmail(email, [
        makeRule({
          conditions: [{ id: 'c1', field: 'sender', operator: 'ends_with', value: '@vivo.com.br' }],
        }),
      ]).matched
    ).toBe(true);

    expect(
      evaluateRulesForEmail(email, [
        makeRule({
          conditions: [{ id: 'c1', field: 'sender', operator: 'equals', value: 'fatura@vivo.com.br' }],
        }),
      ]).matched
    ).toBe(true);

    expect(
      evaluateRulesForEmail(email, [
        makeRule({
          conditions: [{ id: 'c1', field: 'sender', operator: 'starts_with', value: 'Vivo' }],
        }),
      ]).matched
    ).toBe(true);

    expect(
      evaluateRulesForEmail(email, [
        makeRule({
          conditions: [{ id: 'c1', field: 'sender', operator: 'not_contains', value: 'vivo' }],
        }),
      ]).matched
    ).toBe(false);
  });

  it('implementa copyToFolder sem duplicar cópias em execuções repetidas e respeita stopProcessing', () => {
    const folders: CustomFolder[] = [
      { id: 'cf-fin-1', name: 'Financeiro', accountId: 'acc-1', createdAt: '2026-12-01T00:00:00Z' },
    ];
    const email = makeEmail({
      id: 'm1',
      subject: 'Nota fiscal',
      hasAttachment: true,
    });

    const rules: MailRule[] = [
      makeRule({
        id: 'r1',
        conditions: [{ id: 'c1', field: 'has_attachment', operator: 'is_true', value: 'true' }],
        actions: { copyToFolder: 'cf-fin-1', markAsStarred: true },
        stopProcessing: true,
      }),
      makeRule({
        id: 'r2',
        conditions: [{ id: 'c2', field: 'subject', operator: 'contains', value: 'nota' }],
        actions: { moveToFolder: 'trash' },
      }),
    ];

    const firstPass = applyRulesToEmails([email], rules, undefined, folders);
    expect(firstPass.affectedCount).toBe(1);
    expect(firstPass.emails).toHaveLength(2);
    expect(firstPass.emails[0].folder).toBe('inbox');
    expect(firstPass.emails[0].isStarred).toBe(true);
    expect(firstPass.emails[1].folder).toBe('cf-fin-1');
    expect(firstPass.emails[1].id).toBe('m1-copy-cf-fin-1');

    const secondPass = applyRulesToEmails(firstPass.emails, rules, undefined, folders);
    expect(secondPass.emails).toHaveLength(2);
  });

  it('resolve pasta personalizada homônima entre contas e evita mover para pasta órfã de outra conta', () => {
    const folders: CustomFolder[] = [
      { id: 'cf-fin-acc1', name: 'Financeiro', accountId: 'acc-1', createdAt: '2026-12-01T00:00:00Z' },
      { id: 'cf-fin-acc2', name: 'Financeiro', accountId: 'acc-2', createdAt: '2026-12-01T00:00:00Z' },
      { id: 'cf-only-acc1', name: 'Diretoria', accountId: 'acc-1', createdAt: '2026-12-01T00:00:00Z' },
    ];

    const emailAcc2 = makeEmail({
      id: 'm2',
      accountId: 'acc-2',
      subject: 'Boleto de energia',
    });

    const moveToFin = makeRule({
      conditions: [{ id: 'c1', field: 'subject', operator: 'contains', value: 'boleto' }],
      actions: { moveToFolder: 'cf-fin-acc1' },
    });
    const resMatchName = evaluateRulesForEmail(emailAcc2, [moveToFin], folders);
    expect(resMatchName.email.folder).toBe('cf-fin-acc2');

    const moveToOnlyAcc1 = makeRule({
      conditions: [{ id: 'c1', field: 'subject', operator: 'contains', value: 'boleto' }],
      actions: { moveToFolder: 'cf-only-acc1', markAsRead: true },
    });
    const resNoOrphan = evaluateRulesForEmail(emailAcc2, [moveToOnlyAcc1], folders);
    expect(resNoOrphan.email.folder).toBe('inbox');
    expect(resNoOrphan.email.isRead).toBe(true);
  });

  it('reordena regras (up/down), duplica com IDs únicos e simula correspondências', () => {
    const r1 = makeRule({ id: 'r1', name: 'Primeira' });
    const r2 = makeRule({ id: 'r2', name: 'Segunda', enabled: false });
    const r3 = makeRule({ id: 'r3', name: 'Terceira' });

    const upTop = reorderRules([r1, r2, r3], 'r1', 'up');
    expect(upTop.map((r) => r.id)).toEqual(['r1', 'r2', 'r3']);

    const movedDown = reorderRules([r1, r2, r3], 'r1', 'down');
    expect(movedDown.map((r) => r.id)).toEqual(['r2', 'r1', 'r3']);

    const { rules: afterDup, duplicated } = duplicateRule(movedDown, 'r1');
    expect(duplicated).not.toBeNull();
    expect(afterDup.map((r) => r.name)).toEqual(['Segunda', 'Primeira', 'Primeira (cópia)', 'Terceira']);
    expect(duplicated?.id).not.toBe('r1');
    expect(duplicated?.conditions[0].id).not.toBe('c1');

    const inboxMail = makeEmail({ id: 'e1', folder: 'inbox', subject: 'Teste 1' });
    const archMail = makeEmail({ id: 'e2', folder: 'archive', subject: 'Teste 2' });
    const trashMail = makeEmail({ id: 'e3', folder: 'trash', subject: 'Teste 3' });

    expect(countRuleMatches([inboxMail, archMail, trashMail], r2, undefined, 'inbox')).toBe(0);
    expect(
      countRuleMatches([inboxMail, archMail, trashMail], r2, undefined, {
        folderScope: 'inbox',
        ignoreEnabled: true,
      })
    ).toBe(1);
    expect(
      countRuleMatches([inboxMail, archMail, trashMail], r2, undefined, {
        folderScope: 'all_non_trash',
        ignoreEnabled: true,
      })
    ).toBe(2);
  });
});
