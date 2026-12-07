import { CustomFolder, EmailItem, MailFolder, PriorityLevel } from '../types/email';

export type RuleConditionField =
  | 'sender'
  | 'subject'
  | 'body'
  | 'recipient'
  | 'has_attachment'
  | 'size'
  | 'folder'
  | 'any';
export type RuleConditionOperator =
  | 'contains'
  | 'not_contains'
  | 'equals'
  | 'starts_with'
  | 'ends_with'
  | 'greater_than'
  | 'less_than'
  | 'is_true'
  | 'is_false';

export interface RuleCondition {
  id: string;
  field: RuleConditionField;
  operator: RuleConditionOperator;
  value: string;
}

export interface RuleActions {
  moveToFolder?: MailFolder;
  copyToFolder?: MailFolder;
  markAsRead?: boolean;
  markAsStarred?: boolean;
  markAsImportant?: boolean;
  setPriority?: PriorityLevel;
  setCategory?: EmailItem['category'];
  redirectTo?: string;
}

export interface MailRule {
  id: string;
  name: string;
  enabled: boolean;
  accountId?: string;
  matchMode: 'all' | 'any';
  conditions: RuleCondition[];
  actions: RuleActions;
  stopProcessing?: boolean;
  createdAt: string;
}

const RULES_STORAGE_KEY = 'anectta_mail_rules_v1';

const STANDARD_FOLDERS = new Set<string>([
  'inbox',
  'archive',
  'junk',
  'trash',
  'sent',
  'drafts',
  'outbox',
  'snooze',
  'favorites',
  'tasks',
  'reading_list',
  'important',
  'search_folders',
]);

export function loadMailRules(): MailRule[] {
  try {
    const raw = localStorage.getItem(RULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveMailRules(rules: MailRule[]): void {
  try {
    localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(rules));
  } catch {}
}

function foldText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function stripHtmlForRuleMatch(html?: string): string {
  if (!html) return '';
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/?[a-z][a-z0-9:-]*(?:\s+[^>]*)?\/?>/gi, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function getEmailSizeKb(email: EmailItem): number {
  const bodyBytes = (email.body || '').length + (email.bodyHtml || '').length;
  const attBytes = (email.attachments || []).reduce((sum, a) => sum + (a.size || 0), 0);
  return Math.max(1, Math.round((bodyBytes + attBytes) / 1024));
}

function getFieldCandidates(
  email: EmailItem,
  field: RuleConditionField,
  customFolders?: CustomFolder[]
): string[] {
  switch (field) {
    case 'sender': {
      const s = foldText(email.sender || '');
      const e = foldText(email.senderEmail || '');
      const combined = foldText(`${email.sender || ''} ${email.senderEmail || ''}`);
      return [s, e, combined].filter(Boolean);
    }
    case 'subject':
      return [foldText(email.subject || '')];
    case 'body': {
      const plain = foldText(`${email.snippet || ''} ${email.body || ''}`);
      const fromHtml = email.bodyHtml ? foldText(stripHtmlForRuleMatch(email.bodyHtml)) : '';
      const combined = foldText(`${plain} ${fromHtml}`);
      return [plain, fromHtml, combined].filter(Boolean);
    }
    case 'recipient': {
      const rec = foldText(email.recipient || '');
      return rec ? [rec] : [''];
    }
    case 'folder': {
      const fid = foldText(String(email.folder || ''));
      const out = [fid];
      if (customFolders && customFolders.length > 0) {
        const cf = customFolders.find((f) => f.id === email.folder);
        if (cf?.name) out.push(foldText(cf.name));
      }
      return out.filter(Boolean);
    }
    case 'any':
    default: {
      const fromHtml = email.bodyHtml ? stripHtmlForRuleMatch(email.bodyHtml) : '';
      const full = foldText(
        `${email.sender || ''} ${email.senderEmail || ''} ${email.recipient || ''} ${email.subject || ''} ${email.snippet || ''} ${email.body || ''} ${fromHtml}`
      );
      return [full];
    }
  }
}

function matchCandidate(hay: string, needle: string, operator: RuleConditionOperator): boolean {
  switch (operator) {
    case 'contains':
      return hay.includes(needle);
    case 'not_contains':
      return !hay.includes(needle);
    case 'equals':
      return hay === needle;
    case 'starts_with':
      return hay.startsWith(needle);
    case 'ends_with':
      return hay.endsWith(needle);
    default:
      return false;
  }
}

function matchesCondition(
  email: EmailItem,
  condition: RuleCondition,
  customFolders?: CustomFolder[]
): boolean {
  if (condition.field === 'has_attachment') {
    const hasAtt = Boolean(email.hasAttachment || (email.attachments && email.attachments.length > 0));
    return condition.operator === 'is_false' ? !hasAtt : hasAtt;
  }

  if (condition.field === 'size') {
    const thresholdKb = Number(condition.value);
    if (isNaN(thresholdKb) || thresholdKb < 0) return false;
    const sizeKb = getEmailSizeKb(email);
    if (condition.operator === 'less_than') return sizeKb < thresholdKb;
    return sizeKb > thresholdKb;
  }

  const needle = foldText(condition.value || '');
  if (!needle) return false;
  const candidates = getFieldCandidates(email, condition.field, customFolders);
  if (candidates.length === 0) {
    return condition.operator === 'not_contains';
  }

  if (condition.operator === 'not_contains') {
    return candidates.every((hay) => !hay.includes(needle));
  }

  return candidates.some((hay) => matchCandidate(hay, needle, condition.operator));
}

/**
 * Resolve a pasta destino com segurança em ambientes multi-conta:
 * pastas personalizadas só são usadas quando pertencem à conta do e-mail ou possuem equivalente homônimo nela.
 */
export function resolveTargetFolderForEmail(
  folderId: MailFolder | undefined,
  email: EmailItem,
  customFolders?: CustomFolder[]
): MailFolder | null {
  if (!folderId) return null;
  if (STANDARD_FOLDERS.has(String(folderId))) return folderId;
  if (!customFolders || customFolders.length === 0) return folderId;

  const targetCustom = customFolders.find((f) => f.id === folderId);
  if (!targetCustom) return folderId;
  if (!email.accountId || targetCustom.accountId === email.accountId) {
    return targetCustom.id;
  }

  const targetNameFold = foldText(targetCustom.name);
  const matchingOnEmailAccount = customFolders.find(
    (f) => f.accountId === email.accountId && foldText(f.name) === targetNameFold
  );
  return matchingOnEmailAccount ? matchingOnEmailAccount.id : null;
}

export function matchesRule(
  email: EmailItem,
  rule: MailRule,
  customFolders?: CustomFolder[]
): boolean {
  if (!rule.enabled) return false;
  if (rule.accountId && email.accountId && rule.accountId !== email.accountId) {
    return false;
  }
  const validConditions = (rule.conditions || []).filter(
    (c) => c.field === 'has_attachment' || (c.value && c.value.trim().length > 0)
  );
  if (validConditions.length === 0) return false;

  if (rule.matchMode === 'any') {
    return validConditions.some((c) => matchesCondition(email, c, customFolders));
  }
  return validConditions.every((c) => matchesCondition(email, c, customFolders));
}

export function evaluateRulesForEmail(
  email: EmailItem,
  rules: MailRule[],
  customFolders?: CustomFolder[]
): { email: EmailItem; matched: boolean; copies: EmailItem[] } {
  let updated = email;
  let matchedAny = false;
  const copyFolders = new Set<MailFolder>();

  for (const rule of rules) {
    if (!matchesRule(updated, rule, customFolders)) continue;
    matchedAny = true;

    const next: EmailItem = { ...updated };
    if (rule.actions.moveToFolder) {
      const resolvedMove = resolveTargetFolderForEmail(
        rule.actions.moveToFolder,
        updated,
        customFolders
      );
      if (resolvedMove) {
        next.folder = resolvedMove;
      }
    }
    if (rule.actions.copyToFolder) {
      const resolvedCopy = resolveTargetFolderForEmail(
        rule.actions.copyToFolder,
        updated,
        customFolders
      );
      if (resolvedCopy) {
        copyFolders.add(resolvedCopy);
      }
    }
    if (rule.actions.markAsRead) {
      next.isRead = true;
    }
    if (rule.actions.markAsStarred) {
      next.isStarred = true;
    }
    if (rule.actions.markAsImportant) {
      next.isImportant = true;
    }
    if (rule.actions.setPriority) {
      next.priority = rule.actions.setPriority;
    }
    if (rule.actions.setCategory) {
      next.category = rule.actions.setCategory;
    }
    updated = next;

    if (rule.stopProcessing) {
      break;
    }
  }

  const copies: EmailItem[] = [];
  for (const targetFolder of copyFolders) {
    if (targetFolder === updated.folder) continue;
    const { imapLocation: _loc, ...rest } = updated;
    copies.push({
      ...rest,
      id: `${updated.id}-copy-${targetFolder}`,
      folder: targetFolder,
    });
  }

  return { email: updated, matched: matchedAny, copies };
}

export function applyRulesToEmails(
  emails: EmailItem[],
  rules: MailRule[],
  onlyIds?: Set<string>,
  customFolders?: CustomFolder[]
): { emails: EmailItem[]; affectedCount: number } {
  if (!rules || rules.length === 0) {
    return { emails, affectedCount: 0 };
  }
  const activeRules = rules.filter((r) => r.enabled);
  if (activeRules.length === 0) {
    return { emails, affectedCount: 0 };
  }

  const existingIds = new Set(emails.map((e) => e.id));
  const generatedCopies: EmailItem[] = [];
  let affectedCount = 0;

  const evaluatedEmails = emails.map((item) => {
    if (onlyIds && !onlyIds.has(item.id)) return item;
    const { email: evaluated, matched, copies } = evaluateRulesForEmail(
      item,
      activeRules,
      customFolders
    );
    if (matched) {
      affectedCount++;
    }
    for (const c of copies) {
      if (!existingIds.has(c.id)) {
        existingIds.add(c.id);
        generatedCopies.push(c);
      }
    }
    return evaluated;
  });

  const nextEmails =
    generatedCopies.length > 0 ? [...evaluatedEmails, ...generatedCopies] : evaluatedEmails;

  return { emails: nextEmails, affectedCount };
}

/**
 * Move uma regra uma posição acima ou abaixo na ordem de execução.
 */
export function reorderRules(
  rules: MailRule[],
  ruleId: string,
  direction: 'up' | 'down'
): MailRule[] {
  const idx = rules.findIndex((r) => r.id === ruleId);
  if (idx === -1) return rules;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= rules.length) return rules;
  const copy = [...rules];
  const [moved] = copy.splice(idx, 1);
  copy.splice(targetIdx, 0, moved);
  return copy;
}

/**
 * Clona uma regra com novos IDs para regra e condições e insere logo abaixo da original.
 */
export function duplicateRule(
  rules: MailRule[],
  ruleId: string
): { rules: MailRule[]; duplicated: MailRule | null } {
  const idx = rules.findIndex((r) => r.id === ruleId);
  if (idx === -1) return { rules, duplicated: null };
  const source = rules[idx];
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const duplicated: MailRule = {
    ...source,
    id: `rule-${stamp}`,
    name: source.name.endsWith('(cópia)') ? source.name : `${source.name} (cópia)`,
    conditions: (source.conditions || []).map((c, cIdx) => ({
      ...c,
      id: `cond-${stamp}-${cIdx}`,
    })),
    actions: { ...source.actions },
    createdAt: new Date().toISOString(),
  };
  const next = [...rules];
  next.splice(idx + 1, 0, duplicated);
  return { rules: next, duplicated };
}

/**
 * Simula quantos e-mails atuais combinam com uma regra sem alterar nenhuma mensagem.
 */
export function countRuleMatches(
  emails: EmailItem[],
  rule: MailRule,
  customFolders?: CustomFolder[],
  scopeOrOpts:
    | 'inbox'
    | 'all_non_trash'
    | { folderScope?: 'inbox' | 'all_non_trash'; ignoreEnabled?: boolean } = 'inbox'
): number {
  if (!emails || emails.length === 0) return 0;
  const folderScope =
    typeof scopeOrOpts === 'string' ? scopeOrOpts : scopeOrOpts.folderScope || 'inbox';
  const ignoreEnabled =
    typeof scopeOrOpts === 'object' ? Boolean(scopeOrOpts.ignoreEnabled) : false;

  const evalRule = ignoreEnabled ? { ...rule, enabled: true } : rule;
  let count = 0;
  for (const email of emails) {
    if (folderScope === 'inbox') {
      if (email.folder !== 'inbox') continue;
    } else if (
      email.folder === 'drafts' ||
      email.folder === 'outbox' ||
      email.folder === 'trash'
    ) {
      continue;
    }
    if (matchesRule(email, evalRule, customFolders)) {
      count++;
    }
  }
  return count;
}
