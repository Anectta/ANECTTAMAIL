/**
 * Ajuda contextual: qual artigo/categoria da Central de Ajuda abrir em cada tela.
 * Funções puras (testadas em helpTargets.test.ts).
 */
import { normalizeHelpText } from './helpSearch';

export interface HelpTarget {
  articleId?: string;
  categoryId?: string;
  query?: string;
}

/** Aba das Configurações -> ajuda correspondente (sem entrada = tela inicial da Central). */
export const SETTINGS_TAB_HELP: Record<string, HelpTarget> = {
  account: { categoryId: 'accounts' },
  composeSending: { categoryId: 'write' },
  appearance: { articleId: 'start-themes' },
  backup: { articleId: 'bk-backup' },
  storage: { articleId: 'bk-storage' },
  signature: { articleId: 'write-signature' },
  quickReplies: { articleId: 'write-quick' },
  calendar: { categoryId: 'calendar' },
  apps: { articleId: 'apps-add' },
  localAi: { articleId: 'ai-install' },
  security: { categoryId: 'security' },
  support: { articleId: 'tr-diagnostic' },
  version: { articleId: 'tr-update' },
  proxy: { articleId: 'acc-proxy' },
};

export const RULES_HELP: HelpTarget = { articleId: 'read-rules' };
export const WIZARD_HELP: HelpTarget = { articleId: 'start-add-account' };
export const COMPOSE_HELP: HelpTarget = { categoryId: 'write' };
export const JUNK_HELP: HelpTarget = { articleId: 'sec-junk-why' };
export const MODULE_HELP: Record<string, HelpTarget> = {
  calendar: { categoryId: 'calendar' },
  contacts: { categoryId: 'calendar' },
  tasks: { categoryId: 'calendar' },
};

/** Erros: "Como resolver". */
export const SEND_ERROR_HELP: HelpTarget = { articleId: 'tr-send-fail' };
export const AUTH_ERROR_HELP: HelpTarget = { articleId: 'tr-password' };
export const SERVER_ERROR_HELP: HelpTarget = { articleId: 'acc-manual' };

/** Mensagem de erro de conexão parece ser de usuário/senha? */
export const isAuthErrorMessage = (message: string): boolean =>
  /senha|password|auth|login|credencia|usuario|invalid credentials/.test(normalizeHelpText(message));

export interface HelpScreenState {
  isSetupWizardOpen: boolean;
  isRulesOpen: boolean;
  /** Aba ativa das Configurações, ou null se as Configurações estão fechadas. */
  settingsTab: string | null;
  isComposeOpen: boolean;
  activeModule: string;
  currentFolder: string;
}

/** F1: escolhe a ajuda da tela em uso (a janela mais "por cima" vence). */
export const resolveContextualHelp = (s: HelpScreenState): HelpTarget | null => {
  if (s.isSetupWizardOpen) return WIZARD_HELP;
  if (s.isRulesOpen) return RULES_HELP;
  if (s.settingsTab !== null) return SETTINGS_TAB_HELP[s.settingsTab] || null;
  if (s.isComposeOpen) return COMPOSE_HELP;
  if (MODULE_HELP[s.activeModule]) return MODULE_HELP[s.activeModule];
  if (s.activeModule === 'mail' && s.currentFolder === 'junk') return JUNK_HELP;
  return null;
};

/** A pesquisa de e-mails parece uma pergunta de "como usar"? */
export const isHelpQuestion = (query: string): boolean => {
  const q = normalizeHelpText(query).trim();
  if (q.endsWith('?')) return true;
  return /^(como|onde|por que|porque|pq|ajuda|o que e|o que significa)\b/.test(q);
};
