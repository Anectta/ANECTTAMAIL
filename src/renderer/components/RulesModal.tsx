import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Play,
  SlidersHorizontal,
  Edit3,
  Check,
  Copy,
  ArrowUp,
  ArrowDown,
  Search,
  ChevronDown,
  ChevronRight,
  Cpu,
  Loader2,
  HelpCircle,
} from 'lucide-react';
import { useHelp } from '../help/HelpContext';
import { RULES_HELP } from '../help/helpTargets';
import {
  countRuleMatches,
  duplicateRule,
  MailRule,
  reorderRules,
  RuleCondition,
  RuleConditionField,
  RuleConditionOperator,
} from '../services/rulesService';
import { CustomFolder, EmailItem, MailFolder, PriorityLevel } from '../types/email';
import type { AccountSettings, LocalAiSettings } from '../types/settings';
import { buildRuleParserCatalog, parseLocalAiRuleJson } from '../utils/localAiRuleParser';

export interface RunRulesOptions {
  ruleIds?: string[];
  folderScope?: 'inbox' | 'all_non_trash';
  skipConfirm?: boolean;
}

interface RulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  rules: MailRule[];
  emails?: EmailItem[];
  onSaveRules: (rules: MailRule[]) => void;
  onRunRulesNow: (rulesOverride?: MailRule[], options?: RunRulesOptions) => void;
  customFolders: CustomFolder[];
  accounts: AccountSettings[];
  askBeforeDeleteRule?: boolean;
  localAiSettings?: LocalAiSettings;
}

const CATEGORIES: Array<NonNullable<EmailItem['category']>> = [
  'Finanças',
  'Clientes',
  'DevOps',
  'Jurídico',
  'Urgente',
];

const FIELD_LABELS: Record<RuleConditionField, string> = {
  sender: 'De (Remetente)',
  recipient: 'Para (Destinatário)',
  subject: 'Assunto',
  body: 'Texto do E-mail (inclui HTML)',
  has_attachment: 'Possui anexo',
  size: 'Tamanho (KB)',
  folder: 'Pasta',
  any: 'Qualquer Campo',
};

const OPERATOR_LABELS: Record<RuleConditionOperator, string> = {
  contains: 'Contém',
  not_contains: 'Não contém',
  equals: 'É igual a',
  starts_with: 'Começa com',
  ends_with: 'Termina com',
  greater_than: 'Maior que',
  less_than: 'Menor que',
  is_true: 'Sim',
  is_false: 'Não',
};

function getOperatorsForField(field: RuleConditionField): RuleConditionOperator[] {
  if (field === 'has_attachment') return ['is_true', 'is_false'];
  if (field === 'size') return ['greater_than', 'less_than'];
  return ['contains', 'not_contains', 'equals', 'starts_with', 'ends_with'];
}

const createEmptyCondition = (): RuleCondition => ({
  id: `cond-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  field: 'sender',
  operator: 'contains',
  value: '',
});

const EMPTY_EMAILS: EmailItem[] = [];

export const RulesModal: React.FC<RulesModalProps> = ({
  isOpen,
  onClose,
  rules,
  emails = EMPTY_EMAILS,
  onSaveRules,
  onRunRulesNow,
  customFolders,
  accounts,
  askBeforeDeleteRule = true,
  localAiSettings,
}) => {
  // Navegação e filtros da lista
  const { openHelp } = useHelp();
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);

  // Edição inline em 1 clique no painel Se -> Então
  const [inlineEdit, setInlineEdit] = useState<
    | { kind: 'condition'; ruleId: string; conditionId: string; value: string }
    | { kind: 'folder'; ruleId: string; value: string }
    | null
  >(null);

  // Formulário em 2 passos (Criar / Editar)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [accountId, setAccountId] = useState('');
  const [matchMode, setMatchMode] = useState<'all' | 'any'>('all');
  const [conditions, setConditions] = useState<RuleCondition[]>([createEmptyCondition()]);
  const [moveToFolder, setMoveToFolder] = useState<string>('');
  const [copyToFolder, setCopyToFolder] = useState<string>('');
  const [markAsRead, setMarkAsRead] = useState(false);
  const [markAsStarred, setMarkAsStarred] = useState(false);
  const [markAsImportant, setMarkAsImportant] = useState(false);
  const [setPriority, setSetPriority] = useState<string>('');
  const [setCategory, setSetCategory] = useState<string>('');
  const [redirectTo, setRedirectTo] = useState('');
  const [stopProcessing, setStopProcessing] = useState(true);
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Assistente IA Local para criação de regra por frase
  const [localAiInstalled, setLocalAiInstalled] = useState(false);
  const [aiPhrase, setAiPhrase] = useState('');
  const [aiParsing, setAiParsing] = useState(false);
  const [aiRuleNotice, setAiRuleNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const aiRequestIdRef = useRef<string | null>(null);

  // Sub-modal de Execução Seletiva ("Executar Regras Agora...")
  const [isRunModalOpen, setIsRunModalOpen] = useState(false);
  const [runSelectedIds, setRunSelectedIds] = useState<Set<string>>(() => new Set());
  const [runScope, setRunScope] = useState<'inbox' | 'all_non_trash'>('inbox');

  useEffect(() => {
    if (!isOpen || !localAiSettings?.enabled) {
      setLocalAiInstalled(false);
      return;
    }
    let cancelled = false;
    window.electronAPI
      ?.localAiStatus?.()
      .then((st) => {
        if (!cancelled) setLocalAiInstalled(Boolean(st?.installed));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, localAiSettings?.enabled]);

  const customFolderOptionLabel = (cf: CustomFolder) => {
    if (accounts.length <= 1) return cf.name;
    const owner = accounts.find((a) => a.id === cf.accountId);
    return owner ? `${cf.name} (${owner.email})` : cf.name;
  };

  const folderLabel = (folderId?: string) => {
    if (!folderId) return '';
    const std: Record<string, string> = {
      inbox: 'Caixa de Entrada',
      archive: 'Arquivados',
      junk: 'Lixo Eletrônico',
      trash: 'Itens Excluídos',
      sent: 'Itens Enviados',
    };
    if (std[folderId]) return std[folderId];
    const cf = customFolders.find((f) => f.id === folderId);
    return cf ? customFolderOptionLabel(cf) : folderId;
  };

  const accountLabel = (accId?: string) => {
    if (!accId) return 'Todas as contas';
    return accounts.find((a) => a.id === accId)?.email || 'Conta removida';
  };

  const filteredRules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rules.filter((r) => {
      if (accountFilter !== 'all') {
        if (r.accountId && r.accountId !== accountFilter) return false;
      }
      if (!q) return true;
      const condMatch = (r.conditions || []).some((c) =>
        (c.value || '').toLowerCase().includes(q)
      );
      const folderMatch =
        folderLabel(r.actions.moveToFolder).toLowerCase().includes(q) ||
        folderLabel(r.actions.copyToFolder).toLowerCase().includes(q);
      return (
        r.name.toLowerCase().includes(q) ||
        accountLabel(r.accountId).toLowerCase().includes(q) ||
        condMatch ||
        folderMatch
      );
    });
  }, [rules, accountFilter, searchQuery, accounts, customFolders]);

  const activeRule = useMemo(() => {
    if (filteredRules.length === 0) return null;
    return filteredRules.find((r) => r.id === selectedRuleId) || filteredRules[0];
  }, [filteredRules, selectedRuleId]);

  const selectedRuleMatchCount = useMemo(() => {
    if (!activeRule) return 0;
    return countRuleMatches(emails, activeRule, customFolders, {
      folderScope: 'inbox',
      ignoreEnabled: true,
    });
  }, [emails, activeRule, customFolders]);

  const formDraftPreviewCount = useMemo(() => {
    if (!isFormOpen) return 0;
    const valid = conditions.filter(
      (c) => c.field === 'has_attachment' || c.value.trim().length > 0
    );
    if (valid.length === 0) return 0;
    const draftRule: MailRule = {
      id: 'preview-draft',
      name: name || 'Prévia',
      enabled: true,
      accountId: accountId || undefined,
      matchMode,
      conditions: valid,
      actions: {},
      createdAt: '',
    };
    return countRuleMatches(emails, draftRule, customFolders, {
      folderScope: 'inbox',
      ignoreEnabled: true,
    });
  }, [isFormOpen, conditions, name, accountId, matchMode, emails, customFolders]);

  if (!isOpen) return null;

  const canUseQwenRules = Boolean(
    localAiInstalled && localAiSettings?.enabled && (localAiSettings?.useInRules ?? true)
  );

  const availableCustomFolders = accountId
    ? customFolders.filter((cf) => cf.accountId === accountId)
    : customFolders;

  const resetForm = () => {
    if (aiParsing && aiRequestIdRef.current) {
      void window.electronAPI?.localAiCancelGenerate?.(aiRequestIdRef.current);
      aiRequestIdRef.current = null;
    }
    setEditingRuleId(null);
    setName('');
    setAccountId(accountFilter !== 'all' ? accountFilter : '');
    setMatchMode('all');
    setConditions([createEmptyCondition()]);
    setMoveToFolder('');
    setCopyToFolder('');
    setMarkAsRead(false);
    setMarkAsStarred(false);
    setMarkAsImportant(false);
    setSetPriority('');
    setSetCategory('');
    setRedirectTo('');
    setStopProcessing(true);
    setShowMoreActions(false);
    setFormError(null);
    setAiPhrase('');
    setAiParsing(false);
    setAiRuleNotice(null);
  };

  const openNewForm = () => {
    resetForm();
    setInlineEdit(null);
    setIsFormOpen(true);
  };

  const openEditForm = (rule: MailRule) => {
    setInlineEdit(null);
    setEditingRuleId(rule.id);
    setName(rule.name);
    setAccountId(rule.accountId || '');
    setMatchMode(rule.matchMode || 'all');
    setConditions(
      rule.conditions && rule.conditions.length > 0
        ? rule.conditions.map((c) => ({ ...c }))
        : [createEmptyCondition()]
    );
    setMoveToFolder(rule.actions.moveToFolder || '');
    setCopyToFolder(rule.actions.copyToFolder || '');
    setMarkAsRead(Boolean(rule.actions.markAsRead));
    setMarkAsStarred(Boolean(rule.actions.markAsStarred));
    setMarkAsImportant(Boolean(rule.actions.markAsImportant));
    setSetPriority(rule.actions.setPriority || '');
    setSetCategory(rule.actions.setCategory || '');
    setRedirectTo(rule.actions.redirectTo || '');
    setStopProcessing(Boolean(rule.stopProcessing));
    setShowMoreActions(
      Boolean(
        rule.actions.copyToFolder ||
          rule.actions.markAsStarred ||
          rule.actions.markAsImportant ||
          rule.actions.redirectTo
      )
    );
    setFormError(null);
    setAiRuleNotice(null);
    setIsFormOpen(true);
  };

  const handleBuildRuleWithAi = async () => {
    const phrase = aiPhrase.trim();
    if (!phrase || aiParsing || !canUseQwenRules || !window.electronAPI?.localAiGenerate) return;
    const requestId = `rule-${Date.now()}`;
    aiRequestIdRef.current = requestId;
    setAiParsing(true);
    setAiRuleNotice(null);

    try {
      const res = await window.electronAPI.localAiGenerate({
        requestId,
        task: 'parse_rule',
        prompt: phrase,
        content: buildRuleParserCatalog(customFolders),
        options: {
          autoUnloadMinutes: localAiSettings?.autoUnloadMinutes,
          cpuProfile: localAiSettings?.cpuProfile,
          gpuMode: localAiSettings?.gpuMode,
          contextSize: localAiSettings?.contextSize,
        },
      });

      if (res.cancelled) {
        setAiRuleNotice({ ok: false, text: 'Montagem com IA cancelada.' });
        return;
      }
      if (!res.success || !res.text) {
        setAiRuleNotice({ ok: false, text: res.error || 'A IA Local não conseguiu processar a frase.' });
        return;
      }

      const draft = parseLocalAiRuleJson(res.text, customFolders);
      if (!draft) {
        setAiRuleNotice({
          ok: false,
          text: 'Não foi possível extrair condições válidas da frase. Tente detalhar remetente, assunto ou ação.',
        });
        return;
      }

      setName(draft.name);
      setMatchMode(draft.matchMode);
      setConditions(draft.conditions);
      setMoveToFolder(draft.moveToFolder);
      setCopyToFolder(draft.copyToFolder);
      setMarkAsRead(draft.markAsRead);
      setMarkAsStarred(draft.markAsStarred);
      setMarkAsImportant(draft.markAsImportant);
      setSetPriority(draft.setPriority);
      setSetCategory(draft.setCategory);
      setRedirectTo(draft.redirectTo);
      setStopProcessing(draft.stopProcessing);
      if (
        draft.copyToFolder ||
        draft.markAsStarred ||
        draft.markAsImportant ||
        draft.redirectTo
      ) {
        setShowMoreActions(true);
      }
      setFormError(null);
      setAiRuleNotice({
        ok: true,
        text: 'Formulário preenchido pela IA Local. Confira as condições e ações abaixo antes de salvar.',
      });
    } catch (err: any) {
      setAiRuleNotice({ ok: false, text: err?.message || 'Erro ao montar regra com IA Local.' });
    } finally {
      if (aiRequestIdRef.current === requestId) {
        aiRequestIdRef.current = null;
      }
      setAiParsing(false);
    }
  };

  const saveRuleInternal = (runAfterSave: boolean) => {
    const validConditions = conditions.filter(
      (c) => c.field === 'has_attachment' || c.value.trim().length > 0
    );
    if (!name.trim()) {
      setFormError('Informe um nome para a regra.');
      return;
    }
    if (validConditions.length === 0) {
      setFormError('Adicione pelo menos uma condição válida (preencha o valor do filtro).');
      return;
    }
    if (
      !moveToFolder &&
      !copyToFolder &&
      !markAsRead &&
      !markAsStarred &&
      !markAsImportant &&
      !setPriority &&
      !setCategory &&
      !redirectTo.trim()
    ) {
      setFormError(
        'Selecione pelo menos uma ação automática (mover, copiar, marcar, prioridade ou categoria).'
      );
      return;
    }
    setFormError(null);

    const newRule: MailRule = {
      id: editingRuleId || `rule-${Date.now()}`,
      name: name.trim(),
      enabled: editingRuleId
        ? rules.find((r) => r.id === editingRuleId)?.enabled ?? true
        : true,
      accountId: accountId || undefined,
      matchMode,
      conditions: validConditions,
      actions: {
        moveToFolder: (moveToFolder || undefined) as MailFolder | undefined,
        copyToFolder: (copyToFolder || undefined) as MailFolder | undefined,
        markAsRead: markAsRead || undefined,
        markAsStarred: markAsStarred || undefined,
        markAsImportant: markAsImportant || undefined,
        setPriority: (setPriority || undefined) as PriorityLevel | undefined,
        setCategory: (setCategory || undefined) as EmailItem['category'] | undefined,
        redirectTo: redirectTo.trim() || undefined,
      },
      stopProcessing,
      createdAt: editingRuleId
        ? rules.find((r) => r.id === editingRuleId)?.createdAt || new Date().toISOString()
        : new Date().toISOString(),
    };

    const nextRules = editingRuleId
      ? rules.map((r) => (r.id === editingRuleId ? newRule : r))
      : [newRule, ...rules];

    onSaveRules(nextRules);
    setSelectedRuleId(newRule.id);
    setIsFormOpen(false);
    resetForm();
    if (runAfterSave) {
      onRunRulesNow(nextRules, {
        ruleIds: [newRule.id],
        folderScope: 'inbox',
        skipConfirm: true,
      });
    }
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    saveRuleInternal(false);
  };

  const handleToggleRule = (id: string) => {
    onSaveRules(rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  };

  const handleDeleteRule = (id: string) => {
    const rule = rules.find((r) => r.id === id);
    if (
      askBeforeDeleteRule &&
      !window.confirm(`Deseja realmente apagar a regra "${rule?.name || id}"?`)
    ) {
      return;
    }
    const next = rules.filter((r) => r.id !== id);
    onSaveRules(next);
    if (selectedRuleId === id) {
      setSelectedRuleId(next[0]?.id || null);
      setInlineEdit(null);
    }
    if (editingRuleId === id) {
      setIsFormOpen(false);
      resetForm();
    }
  };

  const handleDuplicateSelected = () => {
    if (!activeRule) return;
    const { rules: next, duplicated } = duplicateRule(rules, activeRule.id);
    onSaveRules(next);
    if (duplicated) setSelectedRuleId(duplicated.id);
  };

  const handleMoveOrder = (direction: 'up' | 'down') => {
    if (!activeRule) return;
    const next = reorderRules(rules, activeRule.id, direction);
    if (next !== rules) onSaveRules(next);
  };

  const applyInlineEdit = () => {
    if (!inlineEdit) return;
    if (inlineEdit.kind === 'condition') {
      const nextVal = inlineEdit.value.trim();
      if (!nextVal) return;
      onSaveRules(
        rules.map((r) =>
          r.id === inlineEdit.ruleId
            ? {
                ...r,
                conditions: r.conditions.map((c) =>
                  c.id === inlineEdit.conditionId ? { ...c, value: nextVal } : c
                ),
              }
            : r
        )
      );
    } else {
      onSaveRules(
        rules.map((r) =>
          r.id === inlineEdit.ruleId
            ? {
                ...r,
                actions: {
                  ...r.actions,
                  moveToFolder: (inlineEdit.value || undefined) as MailFolder | undefined,
                },
              }
            : r
        )
      );
    }
    setInlineEdit(null);
  };

  const toggleStopProcessingInline = (rule: MailRule) => {
    onSaveRules(
      rules.map((r) => (r.id === rule.id ? { ...r, stopProcessing: !r.stopProcessing } : r))
    );
  };

  const openRunModal = () => {
    const initialIds = new Set(rules.filter((r) => r.enabled).map((r) => r.id));
    if (initialIds.size === 0 && activeRule) {
      initialIds.add(activeRule.id);
    }
    setRunSelectedIds(initialIds);
    setRunScope('inbox');
    setIsRunModalOpen(true);
  };

  const summarizeActions = (rule: MailRule): string => {
    const parts: string[] = [];
    if (rule.actions.moveToFolder) parts.push(`Mover -> ${folderLabel(rule.actions.moveToFolder)}`);
    if (rule.actions.copyToFolder) parts.push(`Copiar -> ${folderLabel(rule.actions.copyToFolder)}`);
    if (rule.actions.setCategory) parts.push(`Cat: ${rule.actions.setCategory}`);
    if (rule.actions.markAsRead) parts.push('Marcar lido');
    if (rule.actions.setPriority) {
      parts.push(
        `Prioridade ${
          rule.actions.setPriority === 'high'
            ? 'Alta'
            : rule.actions.setPriority === 'low'
            ? 'Baixa'
            : 'Média'
        }`
      );
    }
    if (rule.stopProcessing) parts.push('Parar após esta');
    return parts.join(' · ') || 'Ação configurada';
  };

  const activeTotalCount = rules.filter((r) => r.enabled).length;
  const selectedGlobalIdx = activeRule ? rules.findIndex((r) => r.id === activeRule.id) : -1;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl w-[92vw] max-w-[1160px] max-h-[88vh] flex flex-col overflow-hidden text-slate-100">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/70 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-brand-600/20 text-brand-400 shrink-0">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-white">Regras Automáticas de E-mail</h2>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-300">
                    {activeTotalCount} ativas de {rules.length}
                  </span>
                </div>
                <p className="text-xs text-slate-400 truncate">
                  Organize mensagens ao chegar seguindo a ordem de prioridade (#1, #2, #3...).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => openHelp(RULES_HELP)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Ajuda sobre regras (F1)"
                aria-label="Ajuda sobre regras"
              >
                <HelpCircle className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {!isFormOpen && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1 text-[11px]">
                <span className="text-slate-400 font-medium">Conta visualizada:</span>
                <select
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-brand-500"
                >
                  <option value="all">Todas as contas configuradas</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.email}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px]">
                <span className="text-slate-400 font-medium">Buscar regra pelo nome, termo ou pasta:</span>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ex.: BTG, Marcelo, Financeiro..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500"
                  />
                </div>
              </label>
            </div>
          )}
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scroll">
          {!isFormOpen ? (
            <>
              {/* Barra de Ações */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={openNewForm}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Nova Regra</span>
                  </button>

                  <button
                    type="button"
                    disabled={!activeRule}
                    onClick={() => activeRule && openEditForm(activeRule)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-lg text-xs font-semibold transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>

                  <button
                    type="button"
                    disabled={!activeRule}
                    onClick={handleDuplicateSelected}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-lg text-xs font-semibold transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicar</span>
                  </button>

                  <div className="inline-flex items-center rounded-lg border border-slate-700 overflow-hidden">
                    <button
                      type="button"
                      disabled={!activeRule || selectedGlobalIdx <= 0}
                      onClick={() => handleMoveOrder('up')}
                      title="Subir prioridade na ordem de execução"
                      className="inline-flex items-center gap-1 px-2.5 py-2 bg-slate-800/90 hover:bg-slate-700 disabled:opacity-35 text-xs font-semibold text-slate-200 border-r border-slate-700"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                      <span>Subir</span>
                    </button>
                    <button
                      type="button"
                      disabled={!activeRule || selectedGlobalIdx === -1 || selectedGlobalIdx >= rules.length - 1}
                      onClick={() => handleMoveOrder('down')}
                      title="Descer prioridade na ordem de execução"
                      className="inline-flex items-center gap-1 px-2.5 py-2 bg-slate-800/90 hover:bg-slate-700 disabled:opacity-35 text-xs font-semibold text-slate-200"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      <span>Descer</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!activeRule}
                    onClick={() => activeRule && handleDeleteRule(activeRule.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800/80 hover:bg-rose-500/20 disabled:opacity-40 text-rose-300 border border-slate-700 hover:border-rose-500/40 rounded-lg text-xs font-semibold transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </div>

                {rules.length > 0 && (
                  <button
                    type="button"
                    onClick={openRunModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/35 rounded-lg text-xs font-semibold transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Executar Regras Agora...</span>
                  </button>
                )}
              </div>

              {/* Lista Compacta Ordenada */}
              {rules.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-slate-800 rounded-xl text-slate-400 text-xs space-y-2">
                  <p>Nenhuma regra automática cadastrada.</p>
                  <p>
                    Clique em <strong>Nova Regra</strong> para organizar e-mails automaticamente ou montar uma regra por frase com a IA Local.
                  </p>
                </div>
              ) : filteredRules.length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-800 rounded-xl text-slate-400 text-xs">
                  Nenhuma regra encontrada para este filtro.
                </div>
              ) : (
                <div className="border border-slate-800 rounded-xl overflow-hidden">
                  <div className="grid grid-cols-12 gap-2 px-3.5 py-2 bg-slate-950/90 border-b border-slate-800 text-[11px] font-semibold text-slate-400">
                    <div className="col-span-2 sm:col-span-1">Ordem</div>
                    <div className="col-span-5 sm:col-span-4">Regra</div>
                    <div className="hidden sm:block sm:col-span-3">Conta</div>
                    <div className="col-span-5 sm:col-span-4">Ação principal</div>
                  </div>
                  <div className="divide-y divide-slate-800/80 bg-slate-950/40 max-h-[260px] overflow-y-auto custom-scroll">
                    {filteredRules.map((rule) => {
                      const globalPos = rules.findIndex((r) => r.id === rule.id) + 1;
                      const isSelected = activeRule?.id === rule.id;
                      return (
                        <div
                          key={rule.id}
                          onClick={() => {
                            setSelectedRuleId(rule.id);
                            setInlineEdit(null);
                          }}
                          onDoubleClick={() => openEditForm(rule)}
                          className={`grid grid-cols-12 gap-2 items-center px-3.5 py-2.5 text-xs cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-brand-600/15 border-l-4 border-l-brand-500'
                              : 'hover:bg-slate-800/50 border-l-4 border-l-transparent'
                          }`}
                        >
                          <div
                            className="col-span-2 sm:col-span-1 flex items-center gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={rule.enabled}
                              onChange={() => handleToggleRule(rule.id)}
                              title={rule.enabled ? 'Desativar regra' : 'Ativar regra'}
                              className="rounded border-slate-600 bg-slate-900 text-brand-500 cursor-pointer"
                            />
                            <span className="font-mono text-[11px] text-slate-400">#{globalPos}</span>
                          </div>

                          <div className="col-span-5 sm:col-span-4 min-w-0">
                            <div
                              className={`font-semibold truncate ${
                                rule.enabled ? 'text-white' : 'text-slate-400 line-through'
                              }`}
                            >
                              {rule.name}
                            </div>
                            <div className="sm:hidden text-[11px] text-slate-400 truncate">
                              {accountLabel(rule.accountId)}
                            </div>
                          </div>

                          <div className="hidden sm:block sm:col-span-3 text-[11px] text-slate-400 truncate">
                            {accountLabel(rule.accountId)}
                          </div>

                          <div className="col-span-5 sm:col-span-4 flex items-center justify-between gap-2 min-w-0">
                            <span className="text-[11px] text-slate-300 truncate" title={summarizeActions(rule)}>
                              {summarizeActions(rule)}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRunRulesNow(rules, {
                                  ruleIds: [rule.id],
                                  folderScope: 'inbox',
                                  skipConfirm: true,
                                });
                              }}
                              title="Executar somente esta regra na Caixa de Entrada agora"
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-emerald-600/25 border border-slate-700 hover:border-emerald-500/40 text-[11px] font-semibold text-slate-200 hover:text-emerald-200 shrink-0 transition-colors"
                            >
                              Rodar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Painel Inferior: Leitura Clara (SE -> ENTÃO) com edição rápida em 1 clique */}
              {activeRule && (
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Leitura clara da regra selecionada (clique nos termos sublinhados para ajustar rápido)
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-[11px] font-semibold text-brand-300">
                      Simulação: {selectedRuleMatchCount} e-mail(s) na Caixa de Entrada combinam
                    </span>
                  </div>

                  <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3.5 space-y-2 text-xs leading-relaxed text-slate-200">
                    <div>
                      <span className="font-bold text-slate-400 mr-1.5">QUANDO</span>
                      chegar um e-mail em{' '}
                      <span className="font-semibold text-white">{accountLabel(activeRule.accountId)}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-400 mr-0.5">SE</span>
                      {(activeRule.conditions || []).map((c, idx) => (
                        <React.Fragment key={c.id}>
                          {idx > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-bold text-slate-300 uppercase">
                              {activeRule.matchMode === 'any' ? 'OU' : 'E'}
                            </span>
                          )}
                          <span>
                            {FIELD_LABELS[c.field]} {OPERATOR_LABELS[c.operator].toLowerCase()}{' '}
                            {c.field === 'has_attachment' ? (
                              <span className="font-semibold text-white">anexo</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setInlineEdit({
                                    kind: 'condition',
                                    ruleId: activeRule.id,
                                    conditionId: c.id,
                                    value: c.value,
                                  })
                                }
                                title="Clique para alterar este termo rapidamente"
                                className="text-sky-300 hover:text-sky-200 font-bold underline cursor-pointer"
                              >
                                &ldquo;{c.value}&rdquo;
                              </button>
                            )}
                          </span>
                        </React.Fragment>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-400 mr-0.5">ENTÃO</span>
                      {activeRule.actions.moveToFolder && (
                        <span>
                          mover para{' '}
                          <button
                            type="button"
                            onClick={() =>
                              setInlineEdit({
                                kind: 'folder',
                                ruleId: activeRule.id,
                                value: activeRule.actions.moveToFolder || '',
                              })
                            }
                            title="Clique para trocar a pasta destino"
                            className="text-sky-300 hover:text-sky-200 font-bold underline cursor-pointer"
                          >
                            {folderLabel(activeRule.actions.moveToFolder)}
                          </button>
                        </span>
                      )}
                      {activeRule.actions.copyToFolder && (
                        <span>· copiar para {folderLabel(activeRule.actions.copyToFolder)}</span>
                      )}
                      {activeRule.actions.setCategory && (
                        <span>· categoria <strong>{activeRule.actions.setCategory}</strong></span>
                      )}
                      {activeRule.actions.setPriority && (
                        <span>· prioridade <strong>{activeRule.actions.setPriority}</strong></span>
                      )}
                      {activeRule.actions.markAsRead && <span>· marcar como lido</span>}
                      {activeRule.actions.markAsStarred && <span>· favoritar</span>}
                      {activeRule.actions.markAsImportant && <span>· marcar importante</span>}
                      {activeRule.actions.redirectTo && (
                        <span>· redirecionar para {activeRule.actions.redirectTo}</span>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-400">
                      <button
                        type="button"
                        onClick={() => toggleStopProcessingInline(activeRule)}
                        className="underline hover:text-slate-200 cursor-pointer"
                        title="Clique para alternar esta opção"
                      >
                        {activeRule.stopProcessing
                          ? 'Parar de processar regras seguintes após esta (ativo)'
                          : 'Continuar avaliando regras seguintes após esta (clique para parar aqui)'}
                      </button>
                    </div>
                  </div>

                  {/* Micro-editor inline */}
                  {inlineEdit && inlineEdit.ruleId === activeRule.id && (
                    <div className="p-3 rounded-lg bg-slate-900 border border-brand-500/40 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-brand-300">
                        {inlineEdit.kind === 'condition'
                          ? 'Alterar valor do filtro:'
                          : 'Alterar pasta destino:'}
                      </span>
                      {inlineEdit.kind === 'condition' ? (
                        <input
                          type="text"
                          autoFocus
                          value={inlineEdit.value}
                          onChange={(e) =>
                            setInlineEdit({ ...inlineEdit, value: e.target.value })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              applyInlineEdit();
                            }
                          }}
                          className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-md bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-brand-500"
                        />
                      ) : (
                        <select
                          value={inlineEdit.value}
                          onChange={(e) =>
                            setInlineEdit({ ...inlineEdit, value: e.target.value })
                          }
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-md bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-brand-500"
                        >
                          <option value="archive">Arquivados</option>
                          <option value="junk">Lixo Eletrônico</option>
                          <option value="trash">Itens Excluídos</option>
                          {(activeRule.accountId
                            ? customFolders.filter((cf) => cf.accountId === activeRule.accountId)
                            : customFolders
                          ).map((cf) => (
                            <option key={cf.id} value={cf.id}>
                              {customFolderOptionLabel(cf)}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={applyInlineEdit}
                        className="px-3 py-1.5 rounded-md bg-brand-600 hover:bg-brand-500 text-white font-semibold"
                      >
                        Aplicar
                      </button>
                      <button
                        type="button"
                        onClick={() => setInlineEdit(null)}
                        className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* Formulário Guiado em 2 Passos */
            <form
              onSubmit={handleSaveForm}
              className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {editingRuleId ? 'Editar Regra Automática' : 'Nova Regra Automática'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Defina quem envia ou o assunto (SE) e o que fazer com a mensagem (ENTÃO).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    resetForm();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                >
                  Voltar para lista
                </button>
              </div>

              {canUseQwenRules && (
                <div className="p-3 rounded-xl bg-slate-900/90 border border-indigo-500/35 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-indigo-300 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5" />
                      Montar regra por frase (IA Local offline)
                    </span>
                    <span className="text-[10px] text-slate-400">Preenche os campos para você revisar</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={aiPhrase}
                      onChange={(e) => setAiPhrase(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && aiPhrase.trim() && !aiParsing) {
                          e.preventDefault();
                          void handleBuildRuleWithAi();
                        }
                      }}
                      placeholder="Ex.: Todo e-mail da @vivo.com.br com fatura no assunto e anexo vai para Financeiro"
                      className="flex-1 min-w-[240px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-indigo-400"
                    />
                    {aiParsing ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (aiRequestIdRef.current) {
                            void window.electronAPI?.localAiCancelGenerate?.(aiRequestIdRef.current);
                          }
                        }}
                        className="px-3 py-2 bg-rose-600/80 hover:bg-rose-500 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Cancelar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!aiPhrase.trim()}
                        onClick={() => void handleBuildRuleWithAi()}
                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Cpu className="w-3.5 h-3.5" />
                        <span>Montar com IA</span>
                      </button>
                    )}
                  </div>
                  {aiRuleNotice && (
                    <div
                      className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
                        aiRuleNotice.ok
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                          : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                      }`}
                    >
                      {aiRuleNotice.text}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Nome da Regra *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Ex.: BTG — Extratos e Informes"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Aplicar na Conta
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-brand-500"
                  >
                    <option value="">Todas as contas configuradas</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.email}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Passo 1: Condições (SE) */}
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">Passo 1 — Quando aplicar (SE)</span>
                  <div className="flex items-center space-x-2 text-[11px]">
                    <span className="text-slate-400">Combinar:</span>
                    <select
                      value={matchMode}
                      onChange={(e) => setMatchMode(e.target.value as 'all' | 'any')}
                      className="px-2 py-1 bg-slate-950 border border-slate-700 rounded text-xs text-white"
                    >
                      <option value="all">Todas as condições (E)</option>
                      <option value="any">Qualquer uma (OU)</option>
                    </select>
                  </div>
                </div>

                {conditions.map((cond, idx) => {
                  const allowedOps = getOperatorsForField(cond.field);
                  return (
                    <div key={cond.id} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        value={cond.field}
                        onChange={(e) => {
                          const nextField = e.target.value as RuleConditionField;
                          const nextOps = getOperatorsForField(nextField);
                          setConditions((prev) =>
                            prev.map((c) =>
                              c.id === cond.id
                                ? {
                                    ...c,
                                    field: nextField,
                                    operator: nextOps.includes(c.operator) ? c.operator : nextOps[0],
                                    value: nextField === 'has_attachment' ? 'true' : c.value,
                                  }
                                : c
                            )
                          );
                        }}
                        className="col-span-4 px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                      >
                        {Object.entries(FIELD_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>

                      <select
                        value={cond.operator}
                        onChange={(e) =>
                          setConditions((prev) =>
                            prev.map((c) =>
                              c.id === cond.id
                                ? { ...c, operator: e.target.value as RuleConditionOperator }
                                : c
                            )
                          )
                        }
                        className="col-span-3 px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                      >
                        {allowedOps.map((k) => (
                          <option key={k} value={k}>
                            {OPERATOR_LABELS[k]}
                          </option>
                        ))}
                      </select>

                      {cond.field === 'has_attachment' ? (
                        <div className="col-span-4 px-2.5 py-1.5 bg-slate-950/70 border border-slate-800 rounded-lg text-[11px] text-slate-300">
                          {cond.operator === 'is_false'
                            ? 'Mensagens sem anexos'
                            : 'Mensagens com anexo'}
                        </div>
                      ) : (
                        <input
                          type={cond.field === 'size' ? 'number' : 'text'}
                          min={cond.field === 'size' ? 0 : undefined}
                          required={idx === 0}
                          value={cond.value}
                          onChange={(e) => {
                            setConditions((prev) =>
                              prev.map((c) =>
                                c.id === cond.id ? { ...c, value: e.target.value } : c
                              )
                            );
                            if (formError) setFormError(null);
                          }}
                          placeholder={
                            cond.field === 'size'
                              ? 'Tamanho em KB (ex: 500)'
                              : cond.field === 'folder'
                              ? 'Ex: inbox, archive, sent...'
                              : 'Nomes, e-mails, domínios ou texto...'
                          }
                          className="col-span-4 px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-brand-500"
                        />
                      )}

                      <button
                        type="button"
                        disabled={conditions.length <= 1}
                        onClick={() =>
                          setConditions((prev) => prev.filter((c) => c.id !== cond.id))
                        }
                        className="col-span-1 p-1.5 text-slate-400 hover:text-rose-400 disabled:opacity-30 flex justify-center"
                        aria-label="Remover condição"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConditions((prev) => [...prev, createEmptyCondition()])}
                    className="text-[11px] text-brand-400 hover:text-brand-300 font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar condição</span>
                  </button>
                  <span className="text-[11px] font-semibold text-brand-300">
                    Prévia ao vivo: {formDraftPreviewCount} e-mail(s) atuais na Caixa de Entrada combinam
                  </span>
                </div>
              </div>

              {/* Passo 2: Ações (ENTÃO) */}
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <span className="block text-xs font-bold text-white">
                  Passo 2 — O que fazer (ENTÃO)
                </span>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">Mover para pasta</label>
                    <select
                      value={moveToFolder}
                      onChange={(e) => {
                        setMoveToFolder(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                    >
                      <option value="">Não mover</option>
                      <option value="archive">Ignorar caixa de entrada (Arquivar)</option>
                      <option value="junk">Marcar como spam</option>
                      <option value="trash">Excluir (Lixeira)</option>
                      {availableCustomFolders.map((cf) => (
                        <option key={cf.id} value={cf.id}>
                          Mover para: {customFolderOptionLabel(cf)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">Categoria</label>
                    <select
                      value={setCategory}
                      onChange={(e) => {
                        setSetCategory(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                    >
                      <option value="">Nenhuma</option>
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">Prioridade</label>
                    <select
                      value={setPriority}
                      onChange={(e) => {
                        setSetPriority(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                    >
                      <option value="">Manter original</option>
                      <option value="high">Alta</option>
                      <option value="medium">Média</option>
                      <option value="low">Baixa</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="flex items-center space-x-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markAsRead}
                      onChange={(e) => {
                        setMarkAsRead(e.target.checked);
                        if (formError) setFormError(null);
                      }}
                      className="rounded border-slate-600 bg-slate-900 text-brand-500"
                    />
                    <span>Marcar como lido</span>
                  </label>

                  <label className="flex items-center space-x-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={stopProcessing}
                      onChange={(e) => setStopProcessing(e.target.checked)}
                      className="rounded border-slate-600 bg-slate-900 text-brand-500"
                    />
                    <span className="font-semibold">Parar de processar regras seguintes após esta</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowMoreActions((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200 underline ml-auto"
                  >
                    {showMoreActions ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {showMoreActions
                        ? 'Ocultar ações extras'
                        : 'Mais ações (Copiar, Favoritar, Importante, Redirecionar)'}
                    </span>
                  </button>
                </div>

                {showMoreActions && (
                  <div className="pt-3 border-t border-slate-800 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Copiar também para a Pasta
                        </label>
                        <select
                          value={copyToFolder}
                          onChange={(e) => {
                            setCopyToFolder(e.target.value);
                            if (formError) setFormError(null);
                          }}
                          className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                        >
                          <option value="">Não copiar</option>
                          <option value="archive">Arquivados</option>
                          <option value="inbox">Caixa de Entrada</option>
                          {availableCustomFolders.map((cf) => (
                            <option key={cf.id} value={cf.id}>
                              {customFolderOptionLabel(cf)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Redirecionar para
                        </label>
                        <input
                          type="email"
                          value={redirectTo}
                          onChange={(e) => {
                            setRedirectTo(e.target.value);
                            if (formError) setFormError(null);
                          }}
                          placeholder="destino@empresa.com"
                          className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-brand-500"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-5">
                      <label className="flex items-center space-x-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={markAsStarred}
                          onChange={(e) => {
                            setMarkAsStarred(e.target.checked);
                            if (formError) setFormError(null);
                          }}
                          className="rounded border-slate-600 bg-slate-900 text-brand-500"
                        />
                        <span>Marcar como estrelado</span>
                      </label>

                      <label className="flex items-center space-x-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={markAsImportant}
                          onChange={(e) => {
                            setMarkAsImportant(e.target.checked);
                            if (formError) setFormError(null);
                          }}
                          className="rounded border-slate-600 bg-slate-900 text-brand-500"
                        />
                        <span>Marcar como importante</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {formError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200">
                  {formError}
                </div>
              )}

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-xs font-semibold"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingRuleId ? 'Salvar Alterações' : 'Salvar Regra'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => saveRuleInternal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg text-xs font-semibold"
                >
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Salvar e executar agora</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Sub-modal de Execução Seletiva */}
      {isRunModalOpen && (
        <div className="fixed inset-0 z-60 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Executar Regras Agora</h3>
                <p className="text-xs text-slate-400">
                  Escolha quais regras deseja rodar agora e em quais pastas aplicar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRunModalOpen(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">Regras para executar:</span>
                <div className="flex items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setRunSelectedIds(new Set(rules.map((r) => r.id)))}
                    className="text-sky-300 hover:underline"
                  >
                    Marcar todas
                  </button>
                  <button
                    type="button"
                    onClick={() => setRunSelectedIds(new Set())}
                    className="text-slate-400 hover:underline"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto space-y-1.5 bg-slate-950 border border-slate-800 rounded-xl p-2.5 custom-scroll">
                {rules.map((r) => {
                  const checked = runSelectedIds.has(r.id);
                  const previewN = countRuleMatches(emails, r, customFolders, {
                    folderScope: runScope,
                    ignoreEnabled: true,
                  });
                  return (
                    <label
                      key={r.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-900/90 border border-slate-800 hover:border-slate-700 cursor-pointer text-xs"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = new Set(runSelectedIds);
                            if (e.target.checked) next.add(r.id);
                            else next.delete(r.id);
                            setRunSelectedIds(next);
                          }}
                          className="rounded border-slate-600 bg-slate-900 text-brand-500"
                        />
                        <span className="font-semibold text-white truncate">{r.name}</span>
                      </span>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {previewN} e-mail(s)
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-slate-200">Aplicar nas mensagens em:</span>
              <select
                value={runScope}
                onChange={(e) => setRunScope(e.target.value as 'inbox' | 'all_non_trash')}
                className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="inbox">Caixa de Entrada (recomendado)</option>
                <option value="all_non_trash">Todas as pastas (exceto Lixeira e Rascunhos)</option>
              </select>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsRunModalOpen(false)}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={runSelectedIds.size === 0}
                onClick={() => {
                  const ids = Array.from(runSelectedIds);
                  setIsRunModalOpen(false);
                  onRunRulesNow(rules, {
                    ruleIds: ids,
                    folderScope: runScope,
                    skipConfirm: true,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 disabled:opacity-45 text-white text-xs font-semibold"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Executar Selecionadas</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
