import { describe, expect, it } from 'vitest';
import { getHelpArticle, getHelpCategory } from './helpContent';
import { searchHelp } from './helpSearch';
import {
  AUTH_ERROR_HELP,
  COMPOSE_HELP,
  HelpScreenState,
  HelpTarget,
  JUNK_HELP,
  MODULE_HELP,
  RULES_HELP,
  SEND_ERROR_HELP,
  SERVER_ERROR_HELP,
  SETTINGS_TAB_HELP,
  WIZARD_HELP,
  isAuthErrorMessage,
  isHelpQuestion,
  resolveContextualHelp,
} from './helpTargets';

const exists = (t: HelpTarget) =>
  (t.articleId ? Boolean(getHelpArticle(t.articleId)) : true) &&
  (t.categoryId ? Boolean(getHelpCategory(t.categoryId)) : true) &&
  Boolean(t.articleId || t.categoryId || t.query);

const base: HelpScreenState = {
  isSetupWizardOpen: false,
  isRulesOpen: false,
  settingsTab: null,
  isComposeOpen: false,
  activeModule: 'mail',
  currentFolder: 'inbox',
};

describe('mapa de ajuda contextual', () => {
  it('todo destino aponta para artigo ou categoria que existe', () => {
    const all = [
      ...Object.values(SETTINGS_TAB_HELP),
      ...Object.values(MODULE_HELP),
      RULES_HELP,
      WIZARD_HELP,
      COMPOSE_HELP,
      JUNK_HELP,
      SEND_ERROR_HELP,
      AUTH_ERROR_HELP,
      SERVER_ERROR_HELP,
    ];
    for (const t of all) expect(exists(t), JSON.stringify(t)).toBe(true);
  });

  it('a janela mais por cima vence', () => {
    expect(resolveContextualHelp({ ...base, isSetupWizardOpen: true, settingsTab: 'signature' })).toBe(WIZARD_HELP);
    expect(resolveContextualHelp({ ...base, isRulesOpen: true, isComposeOpen: true })).toBe(RULES_HELP);
    expect(resolveContextualHelp({ ...base, settingsTab: 'signature', isComposeOpen: true })).toEqual({
      articleId: 'write-signature',
    });
    expect(resolveContextualHelp({ ...base, isComposeOpen: true })).toBe(COMPOSE_HELP);
  });

  it('módulos, Lixo eletrônico e tela comum', () => {
    expect(resolveContextualHelp({ ...base, activeModule: 'tasks' })).toEqual({ categoryId: 'calendar' });
    expect(resolveContextualHelp({ ...base, currentFolder: 'junk' })).toBe(JUNK_HELP);
    expect(resolveContextualHelp(base)).toBeNull();
    expect(resolveContextualHelp({ ...base, settingsTab: 'motivational' })).toBeNull();
  });

  it('reconhece perguntas na pesquisa de e-mails', () => {
    expect(isHelpQuestion('como criar assinatura')).toBe(true);
    expect(isHelpQuestion('Por que foi pro lixo')).toBe(true);
    expect(isHelpQuestion('backup?')).toBe(true);
    expect(isHelpQuestion('orçamento marina')).toBe(false);
    expect(isHelpQuestion('comossauro')).toBe(false);
  });

  it('separa erro de senha de erro de servidor', () => {
    expect(isAuthErrorMessage('Usuário ou senha incorretos')).toBe(true);
    expect(isAuthErrorMessage('AUTHENTICATIONFAILED Invalid credentials')).toBe(true);
    expect(isAuthErrorMessage('Tempo esgotado ao conectar em imap.exemplo.com:993')).toBe(false);
  });
});

describe('pesquisa estrita (sugestão na lista de e-mails)', () => {
  it('ignora palavras de pergunta', () => {
    expect(searchHelp('como criar assinatura?', { strict: true }).map((a) => a.id)).toContain('write-signature');
  });

  it('não sugere nada para nomes ou assuntos comuns', () => {
    expect(searchHelp('fatura dezembro', { strict: true })).toEqual([]);
    expect(searchHelp('joao pereira', { strict: true })).toEqual([]);
  });
});
