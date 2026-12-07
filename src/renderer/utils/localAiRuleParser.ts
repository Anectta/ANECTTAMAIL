import type { CustomFolder, EmailItem, MailFolder, PriorityLevel } from '@/types/email';
import type {
  RuleCondition,
  RuleConditionField,
  RuleConditionOperator,
} from '../services/rulesService';

export interface ParsedRuleDraft {
  name: string;
  matchMode: 'all' | 'any';
  conditions: RuleCondition[];
  moveToFolder: string;
  copyToFolder: string;
  markAsRead: boolean;
  markAsStarred: boolean;
  markAsImportant: boolean;
  setPriority: string;
  setCategory: string;
  redirectTo: string;
  stopProcessing: boolean;
}

const VALID_FIELDS = new Set<RuleConditionField>([
  'sender',
  'recipient',
  'subject',
  'body',
  'has_attachment',
  'size',
  'folder',
  'any',
]);

const TEXT_OPERATORS = new Set<RuleConditionOperator>([
  'contains',
  'not_contains',
  'equals',
  'starts_with',
  'ends_with',
]);

const VALID_CATEGORIES: Array<NonNullable<EmailItem['category']>> = [
  'Finanças',
  'Clientes',
  'DevOps',
  'Jurídico',
  'Urgente',
];

function fold(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function stripThinkAndFences(raw: string): string {
  let cleaned = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '');
  const openIdx = cleaned.toLowerCase().indexOf('<think>');
  if (openIdx !== -1) cleaned = cleaned.slice(0, openIdx);
  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

function resolveFolderId(rawFolder: unknown, customFolders: CustomFolder[]): string {
  if (typeof rawFolder !== 'string') return '';
  const trimmed = rawFolder.trim();
  if (!trimmed) return '';

  const exactCustom = customFolders.find((f) => f.id === trimmed);
  if (exactCustom) return exactCustom.id;

  const normalized = fold(trimmed);
  const stdMap: Record<string, MailFolder> = {
    inbox: 'inbox',
    'caixa de entrada': 'inbox',
    entrada: 'inbox',
    archive: 'archive',
    arquivo: 'archive',
    arquivados: 'archive',
    junk: 'junk',
    spam: 'junk',
    'lixo eletronico': 'junk',
    trash: 'trash',
    lixeira: 'trash',
    'itens excluidos': 'trash',
    excluidos: 'trash',
    sent: 'sent',
    enviados: 'sent',
    'itens enviados': 'sent',
  };
  if (stdMap[normalized]) return stdMap[normalized];

  const byName = customFolders.find((f) => fold(f.name) === normalized);
  if (byName) return byName.id;

  const partial = customFolders.find(
    (f) => fold(f.name).includes(normalized) || normalized.includes(fold(f.name))
  );
  return partial ? partial.id : '';
}

function normalizePriority(raw: unknown): PriorityLevel | '' {
  if (typeof raw !== 'string') return '';
  const n = fold(raw);
  if (n === 'high' || n === 'alta' || n === 'alto') return 'high';
  if (n === 'medium' || n === 'media' || n === 'medio') return 'medium';
  if (n === 'low' || n === 'baixa' || n === 'baixo') return 'low';
  return '';
}

function normalizeCategory(raw: unknown): NonNullable<EmailItem['category']> | '' {
  if (typeof raw !== 'string') return '';
  const n = fold(raw);
  const match = VALID_CATEGORIES.find((cat) => fold(cat) === n);
  if (match) return match;
  if (n.includes('financ')) return 'Finanças';
  if (n.includes('client')) return 'Clientes';
  if (n.includes('devops') || n.includes('ti') || n.includes('infra')) return 'DevOps';
  if (n.includes('jurid')) return 'Jurídico';
  if (n.includes('urgent')) return 'Urgente';
  return '';
}

function normalizeConditions(rawConditions: unknown): RuleCondition[] {
  if (!Array.isArray(rawConditions)) return [];
  const out: RuleCondition[] = [];

  rawConditions.slice(0, 8).forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rawField = fold((item as any).field) as RuleConditionField;
    const field: RuleConditionField = VALID_FIELDS.has(rawField) ? rawField : 'any';
    const rawOp = fold((item as any).operator) as RuleConditionOperator;
    const rawValue = (item as any).value;

    if (field === 'has_attachment') {
      const operator: RuleConditionOperator = rawOp === 'is_false' ? 'is_false' : 'is_true';
      out.push({
        id: `cond-ai-${Date.now()}-${idx}`,
        field,
        operator,
        value: 'true',
      });
      return;
    }

    if (field === 'size') {
      const numeric = Number(String(rawValue ?? '').replace(/[^\d.]/g, ''));
      if (!Number.isFinite(numeric) || numeric <= 0) return;
      const operator: RuleConditionOperator = rawOp === 'less_than' ? 'less_than' : 'greater_than';
      out.push({
        id: `cond-ai-${Date.now()}-${idx}`,
        field,
        operator,
        value: String(Math.round(numeric)),
      });
      return;
    }

    const val = typeof rawValue === 'string' ? rawValue.trim() : String(rawValue ?? '').trim();
    if (!val) return;
    const operator: RuleConditionOperator = TEXT_OPERATORS.has(rawOp) ? rawOp : 'contains';
    out.push({
      id: `cond-ai-${Date.now()}-${idx}`,
      field,
      operator,
      value: val,
    });
  });

  return out;
}

/**
 * Gera um resumo compacto das pastas e opções válidas para orientar o modelo ao montar regras JSON.
 */
export function buildRuleParserCatalog(customFolders: CustomFolder[]): string {
  const stdFolders = [
    'inbox (Caixa de Entrada)',
    'archive (Arquivados)',
    'junk (Lixo Eletrônico)',
    'trash (Itens Excluídos)',
    'sent (Itens Enviados)',
  ];
  const customs = customFolders.slice(0, 40).map((f) => `${f.id} (${f.name})`);
  return [
    `Pastas padrão: ${stdFolders.join(', ')}`,
    customs.length > 0 ? `Pastas personalizadas: ${customs.join(', ')}` : 'Pastas personalizadas: nenhuma',
    `Categorias válidas: ${VALID_CATEGORIES.join(', ')}`,
    'Prioridades válidas: high, medium, low',
  ].join('\n');
}

/**
 * Converte a resposta textual da IA Local em um rascunho validado pronto para preencher o formulário do `RulesModal`.
 */
export function parseLocalAiRuleJson(
  rawText: string,
  customFolders: CustomFolder[]
): ParsedRuleDraft | null {
  try {
    const jsonText = stripThinkAndFences(rawText);
    if (!jsonText.startsWith('{')) return null;
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') return null;

    const conditions = normalizeConditions(parsed.conditions);
    if (conditions.length === 0) return null;

    const actions = parsed.actions && typeof parsed.actions === 'object' ? parsed.actions : {};
    const moveToFolder = resolveFolderId(actions.moveToFolder, customFolders);
    const copyToFolder = resolveFolderId(actions.copyToFolder, customFolders);
    const redirectRaw = typeof actions.redirectTo === 'string' ? actions.redirectTo.trim() : '';

    const rawName = typeof parsed.name === 'string' ? parsed.name.trim() : '';
    const defaultName = `Regra: ${conditions[0].value === 'true' ? 'Com anexo' : conditions[0].value}`.slice(0, 60);

    return {
      name: rawName || defaultName,
      matchMode: parsed.matchMode === 'any' ? 'any' : 'all',
      conditions,
      moveToFolder,
      copyToFolder,
      markAsRead: Boolean(actions.markAsRead),
      markAsStarred: Boolean(actions.markAsStarred),
      markAsImportant: Boolean(actions.markAsImportant),
      setPriority: normalizePriority(actions.setPriority),
      setCategory: normalizeCategory(actions.setCategory),
      redirectTo: redirectRaw.includes('@') ? redirectRaw : '',
      stopProcessing: Boolean(parsed.stopProcessing),
    };
  } catch {
    return null;
  }
}
