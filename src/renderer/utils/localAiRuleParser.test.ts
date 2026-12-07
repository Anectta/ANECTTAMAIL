import { describe, expect, it } from 'vitest';
import type { CustomFolder } from '@/types/email';
import {
  buildRuleParserCatalog,
  parseLocalAiRuleJson,
} from './localAiRuleParser';

const CUSTOM_FOLDERS: CustomFolder[] = [
  { id: 'folder-fin', name: 'Financeiro', accountId: 'acc-1', createdAt: '2026-12-01T00:00:00Z' },
  { id: 'folder-cli', name: 'Clientes VIP', accountId: 'acc-1', createdAt: '2026-12-01T00:00:00Z' },
];

describe('localAiRuleParser (Criador de Regras por frase)', () => {
  it('monta catálogo listando pastas padrão e personalizadas', () => {
    const catalog = buildRuleParserCatalog(CUSTOM_FOLDERS);
    expect(catalog).toContain('folder-fin (Financeiro)');
    expect(catalog).toContain('archive (Arquivados)');
    expect(catalog).toContain('Finanças');
  });

  it('converte JSON com bloco <think>, cercas markdown e nome de pasta personalizada', () => {
    const raw = `<think>Analisando frase...</think>
\`\`\`json
{
  "name": "Faturas Vivo",
  "matchMode": "all",
  "conditions": [
    { "field": "sender", "operator": "contains", "value": "@vivo.com.br" },
    { "field": "subject", "operator": "contains", "value": "fatura" },
    { "field": "has_attachment", "operator": "is_true", "value": "" }
  ],
  "actions": {
    "moveToFolder": "Financeiro",
    "markAsImportant": true,
    "setPriority": "alta",
    "setCategory": "Finanças"
  },
  "stopProcessing": true
}
\`\`\``;

    const draft = parseLocalAiRuleJson(raw, CUSTOM_FOLDERS);
    expect(draft).not.toBeNull();
    expect(draft?.name).toBe('Faturas Vivo');
    expect(draft?.matchMode).toBe('all');
    expect(draft?.conditions).toHaveLength(3);
    expect(draft?.conditions[2]).toMatchObject({
      field: 'has_attachment',
      operator: 'is_true',
      value: 'true',
    });
    expect(draft?.moveToFolder).toBe('folder-fin');
    expect(draft?.markAsImportant).toBe(true);
    expect(draft?.setPriority).toBe('high');
    expect(draft?.setCategory).toBe('Finanças');
    expect(draft?.stopProcessing).toBe(true);
  });

  it('resolve pastas padrão em português e rejeita saídas inválidas ou sem condições', () => {
    const archived = parseLocalAiRuleJson(
      JSON.stringify({
        name: 'Newsletter',
        matchMode: 'any',
        conditions: [{ field: 'subject', operator: 'starts_with', value: '[NEWS]' }],
        actions: { moveToFolder: 'Arquivados', markAsRead: true, redirectTo: 'invalido' },
      }),
      CUSTOM_FOLDERS
    );
    expect(archived?.moveToFolder).toBe('archive');
    expect(archived?.markAsRead).toBe(true);
    expect(archived?.redirectTo).toBe('');

    expect(parseLocalAiRuleJson('texto sem json', CUSTOM_FOLDERS)).toBeNull();
    expect(parseLocalAiRuleJson('{"name":"Vazia","conditions":[]}', CUSTOM_FOLDERS)).toBeNull();
  });
});
