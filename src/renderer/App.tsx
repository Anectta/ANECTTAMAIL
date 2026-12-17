import React, { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import { RotateCw, MailPlus, SlidersHorizontal, Sun, Bell, Minus, Square, X } from 'lucide-react';
import { ActiveModule } from '@/components/AppRail';
import { Sidebar } from '@/components/Sidebar';
import { ZoomControls } from '@/components/ZoomControls';
import { EmailList, EmailListRef, EmailLayoutMode } from '@/components/EmailList';
import { EmailView } from '@/components/EmailView';
import { EmailTabsBar } from '@/components/EmailTabsBar';
import { CommandPalette } from '@/components/CommandPalette';
import { WebAppPanel } from '@/components/WebAppPanel';
import { WhatsAppPanel } from '@/components/WhatsAppPanel';
import { HelpCenter } from '@/components/HelpCenter';
import type { HelpAction, HelpSettingsTab } from '@/help/helpContent';
import { HelpContext, type HelpContextValue } from '@/help/HelpContext';
import { resolveContextualHelp, type HelpTarget } from '@/help/helpTargets';
import type { CorporateContact } from '@/components/ContactsView';
import {
  CONTACT_GROUPS_MIGRATED_KEY,
  addContactToGroupNames,
  loadContactGroups,
  migrateTagGroups,
  removeContactFromGroups,
  saveContactGroups,
  splitRecipientTokens,
  type ContactGroup,
} from './utils/contactGroups';
import { batchLabel, massSendConfig, planBatches, takeDueScheduled, type BatchMeta } from './utils/massSend';
import {
  earliestFit,
  limitWindows,
  loadSendLog,
  planBatchTimes,
  pruneSendLog,
  recipientsInMessage,
  saveSendLog,
  sendUsageFor,
  type SendLogEntry,
  type SendUsageInfo,
} from './utils/sendLimits';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useImapServerSync } from '@/hooks/useImapServerSync';
import { useMailBackfill } from '@/hooks/useMailBackfill';
import { useMailPersistence, isMailStoreAvailable } from '@/hooks/useMailPersistence';
import { useAstroAutoLearning } from '@/hooks/useAstroAutoLearning';
import { ensureEmailBody, useHydratedEmails } from '@/services/emailBodyCache';
import { isBodyStripped } from './utils/emailBodyStrip';
import { quickReplyText, type DateMention } from './utils/assistantInsights';
import { followUpText } from './utils/astroAgenda';
import { replyToRisk, analyzePhishing, loadPhishingTrusted } from './utils/phishingDetector';
import {
  formatGmailRateLimitNotice,
  isGmailAccount,
  isGmailRateLimitError,
} from './utils/gmailRateLimit';
import { normalizeOutgoingAnimation } from './services/stationeryCompiler';
import { APP_LOCK_EVENT, loadAppLock, type AppLockConfig } from './utils/appLock';
import { LockScreen } from './components/LockScreen';
import { AstroDailyPanel } from './components/AstroDailyPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { AstroAccount } from './components/AstroAccountFilter';
import { dailyShownToday, markDailyShown } from './utils/astroDaily';
import {
  expiredForPurge,
  isQuietNow,
  loadPurgeClock,
  normalizeSenderEntry,
  savePurgeClock,
  senderInList,
  updatePurgeClock,
} from './utils/mailHygiene';
import type { CleanupSuggestion } from './utils/astroCleanup';
import {
  computeVipSuggestions,
  loadVipDismissed,
  loadVips,
  saveVipDismissed,
  saveVips,
  VIP_EVENT,
} from './utils/vipContacts';
import { useAstroAgenda } from './hooks/useAstroAgenda';
import { AstroAgendaPanel, type CleanupRuleTarget, type PendingActionHandlers } from './components/AstroAgendaPanel';
import { loadLeftInboxAt, saveLeftInboxAt } from './utils/dashboardMetrics';
import { detectCommercialAccounts, loadCommercialAccounts, loadWonIds, saveWonIds } from './utils/commercialMetrics';
import { loadSentHere, recordSentHere } from './utils/sentHere';
import { buildSnapshot, computeLocalModels, slugify, upcomingEventsCount } from './utils/dashboardModel';
import { loadBusinessHours } from './utils/dashboardMetrics';
import { loadNumber } from './components/dashboardUi';
import type { NetSyncState } from '../types/electron';
import { backfillMissingSentAttachments, removeServerDuplicates } from './utils/emailDedupe';
import { stripEmailBody } from './utils/emailBodyStrip';
import { buildFailedSendDraft, isOutgoingMailFolder } from './utils/sendReliability';
import {
  collectEmailsForRemovedAccounts,
  filterEmailsForActiveAccounts,
  findRemovedAccounts,
} from './utils/activeAccountsFilter';
import { pickNewArrivals, buildNewMailNotice } from './utils/newMailDetect';
import { findFoldersDeletedOnServer } from './utils/serverFolderSync';
import { dropPop3AlreadyImported, replaceImportedWithServerCopies } from './utils/importReconcile';
import { getImapLocation, imapServerKey, parseImapLocationFromId } from './utils/imapLocation';
import { CustomFolder, EmailItem, FavoriteFolder, MailFolder, UserAccount, PriorityLevel, TaskItem } from '@/types/email';
import {
  AppSettings,
  DEFAULT_SETTINGS,
  AccountSettings,
  DEFAULT_CONFIRMATION_SETTINGS,
} from '@/types/settings';
import { EmailAnimationPreviewModal } from './components/animated-icons';
import { MotivationalBanner } from './components/MotivationalBanner';
import { ForceUpdateModal } from './components/ForceUpdateModal';
import { RescueUpdateBanner } from './components/RescueUpdateBanner';

// Code-Splitting (React.lazy): módulos pesados carregados sob demanda para abertura instantânea
const CalendarView = lazy(() =>
  import('@/components/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const ContactsView = lazy(() =>
  import('@/components/ContactsView').then((m) => ({ default: m.ContactsView }))
);
const TasksView = lazy(() =>
  import('@/components/TasksView').then((m) => ({ default: m.TasksView }))
);
const ProductivityDashboardView = lazy(() =>
  import('@/components/ProductivityDashboardView').then((m) => ({
    default: m.ProductivityDashboardView,
  }))
);
const SettingsModal = lazy(() =>
  import('@/components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const ComposeModal = lazy(() =>
  import('@/components/ComposeModal').then((m) => ({ default: m.ComposeModal }))
);
const RulesModal = lazy(() =>
  import('./components/RulesModal').then((m) => ({ default: m.RulesModal }))
);
const EmailReaderModal = lazy(() =>
  import('@/components/EmailReaderModal').then((m) => ({ default: m.EmailReaderModal }))
);
const AccountSetupWizardView = lazy(() =>
  import('./components/AccountSetupWizardView').then((m) => ({
    default: m.AccountSetupWizardView,
  }))
);
const ContactContextSidebar = lazy(() =>
  import('@/components/ContactContextSidebar').then((m) => ({
    default: m.ContactContextSidebar,
  }))
);

const LazyModuleFallback: React.FC = () => (
  <div className="flex-1 flex items-center justify-center bg-slate-50 text-slate-500 text-xs gap-2">
    <div className="w-4 h-4 rounded-full border-2 border-brand-500/30 border-t-brand-600 animate-spin" />
    <span>Carregando módulo...</span>
  </div>
);
import { soundService } from './services/soundService';
import { saveSettingsLocal, loadSettingsLocal } from './utils/secureSettingsStorage';
import { themeService } from './services/themeService';
import { applyRulesToEmails, loadMailRules, MailRule, saveMailRules } from './services/rulesService';
import { getEmailTimestampMs } from './utils/dateSortUtils';
import type { AstroDecisionView, MailImportBatch, MailImportResult } from '../types/electron';
import { useBackgroundMailImport, type MailImportJob } from '@/hooks/useBackgroundMailImport';
import { mapImportedFolders, mergeImportedBatch } from './utils/importMerge';
import { getThreadMessagesForEmail, type ThreadScope } from './utils/threadUtils';
import {
  buildIcsRsvpReply,
  getRsvpLabel,
  RsvpStatus,
  syncInviteToLocalCalendar,
} from './utils/icsRsvpUtils';
import { parseUnsubscribeInfo } from './utils/triageAndTemplates';
import {
  ComposeReplyMode,
  ReplyQuoteContext,
  buildReplyQuoteContext,
  computeComposeFieldsForMode,
} from './utils/replyQuoteUtils';
import {
  mergeWizardConnectedAccount,
  resolveReplyFromAccountId,
  resolveSendableAccounts,
} from './utils/accountProtocolUtils';

/**
 * localStorage: IDs de e-mails do servidor apagados DEFINITIVAMENTE no app. A exclusão é local,
 * então a mensagem continua no servidor; estes IDs entram como "já conhecidos" na sincronização
 * e no "Baixar todas" para o e-mail não ser baixado de novo.
 */
const DELETED_EMAIL_IDS_KEY = 'anectta_deleted_email_ids';
const MAX_DELETED_EMAIL_IDS = 20000;

const loadDeletedEmailIds = (): string[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(DELETED_EMAIL_IDS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

const rememberDeletedEmailIds = (ids: string[]): void => {
  const serverIds = ids.filter((id) => id.includes('-imap-') || id.includes('pop3-'));
  if (serverIds.length === 0) return;
  try {
    const merged = new Set(loadDeletedEmailIds());
    for (const id of serverIds) merged.add(id);
    const list = Array.from(merged);
    localStorage.setItem(
      DELETED_EMAIL_IDS_KEY,
      JSON.stringify(list.length > MAX_DELETED_EMAIL_IDS ? list.slice(-MAX_DELETED_EMAIL_IDS) : list)
    );
  } catch {}
};

/** Esquece IDs da lista de excluídos que o servidor já confirmou não ter mais (nada a evitar). */
const forgetDeletedEmailIds = (ids: string[]): void => {
  if (ids.length === 0) return;
  try {
    const drop = new Set(ids);
    const current = loadDeletedEmailIds();
    const next = current.filter((id) => !drop.has(id));
    if (next.length !== current.length) localStorage.setItem(DELETED_EMAIL_IDS_KEY, JSON.stringify(next));
  } catch {}
};

/** Intervalo da sincronização completa automática (todas as pastas). */
const FULL_SYNC_EVERY_MS = 15 * 60 * 1000;

const INITIAL_EMAILS: EmailItem[] = [
  {
    id: 'msg-coworking-1',
    sender: 'COWORKING SMART',
    senderEmail: 'faturamento@coworkingsmart.conexa.app',
    avatar: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=120&auto=format&fit=crop&q=80',
    recipient: 'carlosamoroso@anectta.com.br',
    subject: 'Sua nota fiscal está pronta - ANECTTA TECNOLOGIA DA INFORMAÇÃO',
    snippet: '<https://coworkingsmart.conexa.app/index.php/faturamento/nfe/visualizar/849201>',
    body: `Prezado(a) Carlos Amoroso,\nANECTTA TECNOLOGIA DA INFORMAÇÃO LTDA\n\nInformamos que a Nota Fiscal de Serviços Eletrônica (NFS-e) referente à locação corporativa das salas executivas e estações dedicadas do mês vigente já está disponível para consulta e download.\n\nLink direto para a emissão:\nhttps://coworkingsmart.conexa.app/index.php/faturamento/nfe/visualizar/849201\n\nValor total: R$ 4.850,00\nVencimento: 15/11/2026\nCódigo de Verificação: A9F2-C3B1-94E0\n\nQualquer dúvida, estamos à disposição no setor de faturamento.\n\nAtenciosamente,\nEquipe Coworking Smart Gestão de Espaços`,
    timestamp: '11:43',
    period: 'today',
    folder: 'inbox',
    priority: 'medium',
    isRead: false,
    isStarred: true,
    hasAttachment: true,
    category: 'Finanças',
    tags: ['Nota Fiscal', 'Faturamento'],
  },
  {
    id: 'msg-marco-trinity',
    sender: 'Marco Aurélio Moreira',
    senderEmail: 'marco.moreira@trinityti.com.br',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80',
    recipient: 'carlosamoroso@anectta.com.br',
    subject: 'Eu quero me conectar com você - Parceria Tecnológica TrinityTI & Anectta',
    snippet: 'Marco Aurélio, CEO da TrinityTI - Gestão de TI Corporativa e Serviços Cloud...',
    body: `Olá Carlos Amoroso, tudo bem?\n\nAqui é o Marco Aurélio, CEO da TrinityTI.\n\nAcompanho o crescimento consistente da infraestrutura corporativa da Anectta Tecnologia e o lançamento dos novos produtos White Label voltados para governança e segurança de dados.\n\nGostaria de propor uma breve conversa de 15 minutos nesta semana para avaliarmos uma sinergia direta entre nossa operação de outsourcing de TI e as soluções da Anectta para clientes corporativos de grande porte.\n\nQual o melhor dia e horário na sua agenda?\n\nForte abraço,\nMarco Aurélio Moreira\nCEO & Founder | TrinityTI Gestão de TI`,
    timestamp: 'sáb 07/11',
    period: 'last_week',
    folder: 'inbox',
    priority: 'high',
    isRead: true,
    isStarred: true,
    hasAttachment: false,
    category: 'Clientes',
    tags: ['Parceria', 'Networking'],
  },
  {
    id: 'msg-anectta-seguranca',
    sender: 'Carlos Eduardo Mendes',
    senderEmail: 'carlos.mendes@cyberdefense.io',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&auto=format&fit=crop&q=80',
    recipient: 'carlosamoroso@anectta.com.br',
    subject: 'Checklist de segurança dos computadores da equipe',
    snippet: 'Carlos, segue o checklist trimestral: atualizações do Windows, senhas fortes e backup...',
    body: `Prezado Carlos Amoroso,\n\nSegue o checklist trimestral de segurança dos computadores da equipe:\n\n- Manter o Windows e os aplicativos atualizados.\n- Usar senhas fortes e ativar a verificação em duas etapas.\n- Conferir se o backup dos e-mails e arquivos está em dia.\n- Desconfiar de anexos e links inesperados.\n\nQualquer dúvida, estou à disposição.\n\nAtenciosamente,\nCarlos E. Mendes\nConsultor de Segurança`,
    timestamp: 'qui 05/11',
    period: 'last_week',
    folder: 'inbox',
    priority: 'medium',
    isRead: true,
    isStarred: false,
    hasAttachment: true,
    category: 'DevOps',
    tags: ['Segurança'],
  },
];

const hasConfiguredAccounts = (s?: AppSettings | null): boolean => {
  if (!s) return false;
  const hasInList = Array.isArray(s.accounts) && s.accounts.some((a) => Boolean(a?.email?.trim()));
  const hasMain = Boolean(s.account?.email?.trim());
  return hasInList || hasMain;
};

/** Lista antiga do "mover para Lixo e bloquear" (até a v1.0.486); hoje migra para Remetentes Bloqueados. */
const LEGACY_SPAM_SENDERS_KEY = 'anectta_mail_spam_senders_v1';

const persistSettings = (nextSettings: AppSettings) => {
  // A data vai junto nas duas cópias: ao abrir, vale a mais nova
  const stamped: AppSettings = { ...nextSettings, savedAt: Date.now() };
  saveSettingsLocal(stamped);
  try {
    window.electronAPI?.saveAppSettings?.(stamped);
  } catch {}
};

/** settings.json mais novo que a cópia interna (ela não coube ou não foi gravada)? */
const diskSettingsAreNewer = (local: AppSettings, disk: AppSettings) =>
  Number(disk?.savedAt || 0) > Number(local?.savedAt || 0);

export const App: React.FC = () => {
  // Saved Settings
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = loadSettingsLocal<AppSettings>();
      if (saved) {
        return saved;
      }
      return DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  // Tema Clean White vs Dark Mode (sincronizado com o ThemeService)
  const [themeMode, setThemeMode] = useState<'dark' | 'clean'>(() => {
    try {
      const active = themeService.getActiveSkin();
      return active.category === 'light' ? 'clean' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [peopleOnly, setPeopleOnly] = useState(false);
  const [domainOnly, setDomainOnly] = useState(false);
  const [attachmentsOnly, setAttachmentsOnly] = useState(false);

  useEffect(() => {
    window.electronAPI?.setMinimizeToTray?.(settings.appearance?.minimizeToTray ?? true);
  }, [settings.appearance?.minimizeToTray]);

  useEffect(() => {
    const sc = settings.spellcheck;
    void window.electronAPI?.configureSpellcheck?.({
      enabled: sc?.enabled ?? true,
      languages: sc?.languages && sc.languages.length > 0 ? sc.languages : ['pt-BR', 'en-US'],
    });
  }, [settings.spellcheck]);

  // Backup periódico automático quando habilitado em Configurações
  useEffect(() => {
    const b = settings.backup;
    if (!b?.enabled || !window.electronAPI?.runBackupNow) return;

    const checkAndRun = async () => {
      const freqMs = (b.frequencyDays || 14) * 24 * 60 * 60 * 1000;
      const lastMs = b.lastBackupAt ? new Date(b.lastBackupAt).getTime() : 0;
      if (Date.now() - lastMs < freqMs) return;

      const res = await window.electronAPI?.runBackupNow?.({
        destinationDir: b.destinationDir,
        keepLastCount: b.keepLastCount || 3,
      });
      if (res?.success) {
        setSettings((prev) => ({
          ...prev,
          backup: {
            ...(prev.backup || b),
            lastBackupAt: res.createdAt || new Date().toISOString(),
            lastBackupFile: res.fileName,
            lastBackupSizeBytes: res.sizeBytes,
          },
        }));
      }
    };

    const initTimer = setTimeout(() => void checkAndRun(), 15000);
    const interval = setInterval(() => void checkAndRun(), 60 * 60 * 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [settings.backup?.enabled, settings.backup?.frequencyDays, settings.backup?.destinationDir, settings.backup?.keepLastCount, settings.backup?.lastBackupAt]);

  // Bloqueia zoom acidental via Ctrl + Roda do Mouse (ex.: ao usar Ctrl+Clique para selecionar e-mails)
  useEffect(() => {
    const preventWheelZoom = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };
    window.addEventListener('wheel', preventWheelZoom, { passive: false });
    return () => window.removeEventListener('wheel', preventWheelZoom);
  }, []);

  useEffect(() => {
    // Aplica a skin salva (respeitando todas as skins, inclusive Graphite, Pistachio, Glacier, Pine, etc.)
    themeService.init();

    const onSkinChange = (e: Event) => {
      const skin = (e as CustomEvent)?.detail?.skin;
      if (skin) {
        setThemeMode(skin.category === 'light' ? 'clean' : 'dark');
      }
    };
    window.addEventListener('anectta:skin-change', onSkinChange);
    return () => window.removeEventListener('anectta:skin-change', onSkinChange);
  }, []);

  const [activeModule, setActiveModule] = useState<ActiveModule>('mail');
  const [activeWebApp, setActiveWebApp] = useState<{ id: string; name: string; url: string } | null>(null);
  const [isWhatsAppOpen, setIsWhatsAppOpen] = useState(false);
  const [isReaderModalOpen, setIsReaderModalOpen] = useState(false);
  const [readerModalEmailId, setReaderModalEmailId] = useState<string | null>(null);
  const [isReaderMinimized, setIsReaderMinimized] = useState(false);
  const [isComposeMinimized, setIsComposeMinimized] = useState(false);
  const [activeFloatingWindow, setActiveFloatingWindow] = useState<'reader' | 'compose'>('compose');

  // Larguras redimensionáveis das colunas (Sidebar e Lista de E-mails)
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('anectta_sidebar_width'));
      if (!isNaN(saved) && saved >= 160 && saved <= 460) return saved;
    } catch {}
    return 240;
  });

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('anectta_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const [emailListWidth, setEmailListWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('anectta_emaillist_width'));
      if (!isNaN(saved) && saved >= 240 && saved <= 720) return saved;
    } catch {}
    return 360;
  });

  const [emailLayoutMode, setEmailLayoutMode] = useState<EmailLayoutMode>(() => {
    try {
      const saved = localStorage.getItem('anectta_email_layout_mode');
      if (saved === 'compact' || saved === 'horizontal' || saved === 'fullscreen') {
        return saved;
      }
    } catch {}
    return 'compact';
  });

  const [isMinimalLayout, setIsMinimalLayout] = useState<boolean>(() => {
    try {
      return localStorage.getItem('anectta_minimal_layout') === 'true';
    } catch {
      return false;
    }
  });

  const [isFullscreenReading, setIsFullscreenReading] = useState<boolean>(false);

  const handleChangeLayoutMode = useCallback((mode: EmailLayoutMode) => {
    setEmailLayoutMode(mode);
    setIsFullscreenReading(false);
    try {
      localStorage.setItem('anectta_email_layout_mode', mode);
    } catch {}
  }, []);

  const handleToggleMinimalLayout = useCallback(() => {
    setIsMinimalLayout((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('anectta_minimal_layout', String(next));
      } catch {}
      soundService.play('pop');
      showToast(
        next
          ? '✓ Layout mínimo ativado (Ctrl+Shift+F para restaurar).'
          : '✓ Layout padrão restaurado.'
      );
      return next;
    });
  }, []);

  const [resizingPane, setResizingPane] = useState<'sidebar' | 'emaillist' | null>(null);
  const dragStartRef = useRef<{ startX: number; startWidth: number }>({ startX: 0, startWidth: 0 });

  const startResize = (pane: 'sidebar' | 'emaillist', e: React.MouseEvent) => {
    e.preventDefault();
    dragStartRef.current = {
      startX: e.clientX,
      startWidth: pane === 'sidebar' ? (isSidebarCollapsed ? 56 : sidebarWidth) : emailListWidth,
    };
    setResizingPane(pane);
  };

  useEffect(() => {
    if (!resizingPane) return;

    const handleMouseMove = (e: MouseEvent) => {
      const deltaX = e.clientX - dragStartRef.current.startX;
      if (resizingPane === 'sidebar') {
        const rawWidth = dragStartRef.current.startWidth + deltaX;
        if (rawWidth < 115) {
          setIsSidebarCollapsed(true);
        } else {
          setIsSidebarCollapsed(false);
          const next = Math.min(460, Math.max(160, rawWidth));
          setSidebarWidth(next);
        }
      } else if (resizingPane === 'emaillist') {
        const next = Math.min(720, Math.max(240, dragStartRef.current.startWidth + deltaX));
        setEmailListWidth(next);
      }
    };

    const handleMouseUp = () => {
      setResizingPane(null);
    };

    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizingPane]);

  useEffect(() => {
    try {
      localStorage.setItem('anectta_sidebar_width', String(sidebarWidth));
    } catch {}
  }, [sidebarWidth]);

  useEffect(() => {
    try {
      localStorage.setItem('anectta_sidebar_collapsed', String(isSidebarCollapsed));
    } catch {}
  }, [isSidebarCollapsed]);

  useEffect(() => {
    try {
      localStorage.setItem('anectta_emaillist_width', String(emailListWidth));
    } catch {}
  }, [emailListWidth]);
  const [emails, setEmails] = useState<EmailItem[]>(() => {
    try {
      // 0) Banco local (SQLite): carrega só os resumos — o conteúdo vem ao abrir cada e-mail
      if (isMailStoreAvailable()) {
        const json = window.electronAPI?.loadMailStoreSync?.();
        if (typeof json === 'string') {
          const fromStore = JSON.parse(json);
          if (Array.isArray(fromStore) && fromStore.length > 0) {
            // E-mails excluídos definitivamente no app não voltam (e saem do banco)
            const deleted = new Set(loadDeletedEmailIds());
            const kept = (fromStore as EmailItem[]).filter((e) => !deleted.has(e.id));
            if (kept.length < fromStore.length) {
              const removedIds = (fromStore as EmailItem[]).filter((e) => deleted.has(e.id)).map((e) => e.id);
              void window.electronAPI?.storeRemoveEmails?.(removedIds);
            }
            // Duplicados de uma mesma mensagem do servidor (só no app — nada é apagado no servidor)
            const dedup = removeServerDuplicates(kept);
            const backfilled = backfillMissingSentAttachments(dedup.emails);
            if (dedup.removedIds.length > 0) {
              void window.electronAPI?.storeRemoveEmails?.(dedup.removedIds);
            }
            const toPersist = new Map<string, EmailItem>();
            for (const e of dedup.linked) toPersist.set(e.id, e);
            for (const e of backfilled.updated) toPersist.set(e.id, e);
            if (toPersist.size > 0) {
              void window.electronAPI?.storeUpsertEmails?.(
                Array.from(toPersist.values()).map((e) => ({ meta: e, hasBody: false }))
              );
            }
            return backfilled.emails;
          }
          return INITIAL_EMAILS;
        }
      }
      // 1) Cache em disco antigo (só se o banco não estiver disponível)
      const diskCache = window.electronAPI?.loadMessageCacheSync?.();
      if (Array.isArray(diskCache) && diskCache.length > 0) {
        return diskCache as EmailItem[];
      }
      // 2) Migração: cache antigo no localStorage
      const cached = localStorage.getItem('anectta_mail_messages');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Erro ao carregar mensagens em cache local:', e);
    }
    return INITIAL_EMAILS;
  });

  const emailsRef = useRef<EmailItem[]>(emails);
  emailsRef.current = emails;

  // A gravação dos e-mails em disco (cache, índice de pesquisa e cópias .pst/.mbox) fica no hook
  // useMailPersistence, mais abaixo, agrupando as mudanças para não travar o app.
  // Fallback: se o carregamento síncrono do cache não trouxe mensagens reais, tenta de forma assíncrona
  useEffect(() => {
    if (isMailStoreAvailable()) return; // com o banco, o carregamento inicial já é completo
    const isPlaceholder = (e: EmailItem) =>
      e.id.startsWith('msg-coworking-') || e.id.startsWith('msg-marco-') || e.id.startsWith('msg-anectta-');
    if (emails.some((e) => !isPlaceholder(e))) return;
    let cancelled = false;
    window.electronAPI?.loadMessageCache?.().then((cached) => {
      if (cancelled || !Array.isArray(cached) || cached.length === 0) return;
      setEmails((prev) => {
        const ids = new Set(prev.map((p) => p.id));
        return [...prev.filter((p) => !isPlaceholder(p)), ...(cached as EmailItem[]).filter((c) => !ids.has(c.id))];
      });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [currentFolder, setCurrentFolder] = useState<MailFolder>('inbox');
  const [folderCreateRequest] = useState(0);
  const [customFolders, setCustomFolders] = useState<CustomFolder[]>(() => {
    try {
      const saved = localStorage.getItem('anectta_mail_custom_folders_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('anectta_mail_custom_folders_v1', JSON.stringify(customFolders));
    } catch {
      // ignore
    }
  }, [customFolders]);

  // Versão sempre atual das pastas (para rotinas assíncronas como a sincronização)
  const customFoldersRef = useRef(customFolders);
  customFoldersRef.current = customFolders;

  const [favoriteFolders, setFavoriteFolders] = useState<FavoriteFolder[]>(() => {
    try {
      const saved = localStorage.getItem('anectta_mail_favorite_folders_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('anectta_mail_favorite_folders_v1', JSON.stringify(favoriteFolders));
    } catch {
      // ignore
    }
  }, [favoriteFolders]);

  // Configurações já conferidas com a cópia do disco (a migração abaixo só roda depois disso,
  // para não ser desfeita quando a cópia do disco chega).
  const [settingsReady, setSettingsReady] = useState(() => !window.electronAPI?.loadAppSettings);

  // Lista única de bloqueio: Configurações → Segurança → Remetentes Bloqueados.
  // Até a v1.0.486 o "mover para Lixo e bloquear" guardava numa lista à parte, que não aparecia
  // em tela nenhuma: ela é trazida para a lista das Configurações uma única vez e apagada.
  useEffect(() => {
    if (!settingsReady) return;
    let legacy: unknown = [];
    try {
      const raw = localStorage.getItem(LEGACY_SPAM_SENDERS_KEY);
      legacy = raw ? JSON.parse(raw) : [];
    } catch {
      legacy = [];
    }
    const rules = (Array.isArray(legacy) ? legacy : [])
      .map((r) => String(r || '').trim().toLowerCase())
      .filter(Boolean);
    if (rules.length > 0) {
      setSettings((prev) => {
        const list = prev.security.blockedSenders || [];
        const have = new Set(list.map((r) => r.trim().toLowerCase()));
        const add = Array.from(new Set(rules)).filter((r) => !have.has(r));
        if (add.length === 0) return prev;
        const updated: AppSettings = { ...prev, security: { ...prev.security, blockedSenders: [...list, ...add] } };
        persistSettings(updated);
        return updated;
      });
    }
    try {
      localStorage.removeItem(LEGACY_SPAM_SENDERS_KEY);
    } catch {
      // ignore
    }
  }, [settingsReady]);

  /** Acrescenta regras (endereço ou @domínio) à lista de Remetentes Bloqueados, sem repetir. */
  const addBlockedSenderRules = useCallback((rules: string[]) => {
    const clean = rules.map((r) => r.trim().toLowerCase()).filter(Boolean);
    if (clean.length === 0) return;
    setSettings((prev) => {
      const list = prev.security.blockedSenders || [];
      const have = new Set(list.map((r) => r.trim().toLowerCase()));
      const add = Array.from(new Set(clean)).filter((r) => !have.has(r));
      if (add.length === 0) return prev;
      const updated: AppSettings = { ...prev, security: { ...prev.security, blockedSenders: [...list, ...add] } };
      persistSettings(updated);
      return updated;
    });
  }, []);

  // Endereços das próprias contas configuradas: nunca são tratados como golpe (um e-mail SEU,
  // mesmo citando um link ou marca arriscada numa resposta citada, não é phishing).
  const ownAccountAddresses = useMemo(() => {
    const list = settings.accounts && settings.accounts.length > 0
      ? settings.accounts.map((a) => a.email)
      : [settings.account?.email];
    return new Set(list.filter(Boolean).map((a) => String(a).toLowerCase()));
  }, [settings.accounts, settings.account]);

  // Auto-junk: e-mails com phishing nível 'danger' vão direto para o Lixo Eletrônico
  const autoJunkedPhishingRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!(settings.security.autoJunkPhishing ?? true)) return;
    if (!(settings.security.phishingProtection ?? true)) return;
    const trusted = loadPhishingTrusted();
    const trustedSenders = new Set(settings.security.trustedSenders || []);
    const toJunk = emails.filter((e) => {
      if (isOutgoingMailFolder(e.folder) || e.folder === 'junk' || e.folder === 'trash') return false;
      if (autoJunkedPhishingRef.current.has(e.id)) return false;
      if (trusted.has((e.senderEmail || '').toLowerCase())) return false;
      if (trustedSenders.has((e.senderEmail || '').toLowerCase())) return false;
      // Nunca marcar um e-mail enviado por uma das próprias contas (ex.: resposta citando
      // um link arriscado do e-mail original não torna a SUA mensagem um golpe).
      if (ownAccountAddresses.has((e.senderEmail || '').toLowerCase())) return false;
      const report = analyzePhishing({
        sender: e.sender,
        senderEmail: e.senderEmail,
        subject: e.subject,
        body: e.body,
        bodyHtml: e.bodyHtml,
        attachments: e.attachments,
      });
      return report.level === 'danger';
    });
    if (toJunk.length === 0) return;
    toJunk.forEach((e) => autoJunkedPhishingRef.current.add(e.id));
    const ids = new Set(toJunk.map((e) => e.id));
    setEmails((prev) => prev.map((e) => (ids.has(e.id) ? { ...e, folder: 'junk' } : e)));
  }, [emails, settings.security.autoJunkPhishing, settings.security.phishingProtection, settings.security.trustedSenders, ownAccountAddresses]);

  // Reparo: e-mails das próprias contas que acabaram no Lixo Eletrônico por engano (ex.: uma
  // resposta citando conteúdo arriscado do e-mail original) voltam para Itens Enviados.
  const rescuedOwnSentRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const toRescue = emails.filter(
      (e) =>
        e.folder === 'junk' &&
        !rescuedOwnSentRef.current.has(e.id) &&
        ownAccountAddresses.has((e.senderEmail || '').toLowerCase())
    );
    if (toRescue.length === 0) return;
    toRescue.forEach((e) => rescuedOwnSentRef.current.add(e.id));
    const ids = new Set(toRescue.map((e) => e.id));
    setEmails((prev) => prev.map((e) => (ids.has(e.id) ? { ...e, folder: 'sent' } : e)));
  }, [emails, ownAccountAddresses]);

  // Remetentes confiáveis nunca ficam no Lixo eletrônico: o que o servidor (ou um filtro) mandar
  // para lá volta para a Caixa de Entrada — uma vez por mensagem, para respeitar quem mover de novo.
  const rescuedFromJunkRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const trusted = settings.security.trustedSenders || [];
    if (trusted.length === 0) return;
    const toRescue = emails.filter(
      (e) => e.folder === 'junk' && !rescuedFromJunkRef.current.has(e.id) && senderInList(e.senderEmail, trusted)
    );
    if (toRescue.length === 0) return;
    const ids = new Set(toRescue.map((e) => e.id));
    ids.forEach((id) => rescuedFromJunkRef.current.add(id));
    setEmails((prev) => prev.map((e) => (ids.has(e.id) ? { ...e, folder: 'inbox' } : e)));
  }, [emails, settings.security.trustedSenders]);

  const [contacts, setContacts] = useState<CorporateContact[]>(() => {
    try {
      // Limpeza geral única: remove todos os contatos existentes (inclusive os de demonstração)
      const PURGE_FLAG = 'anectta_mail_contacts_purged_v2';
      if (!localStorage.getItem(PURGE_FLAG)) {
        localStorage.removeItem('anectta_mail_contacts_v1');
        localStorage.setItem(PURGE_FLAG, '1');
        return [];
      }
      const saved = localStorage.getItem('anectta_mail_contacts_v1');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('anectta_mail_contacts_v1', JSON.stringify(contacts));
    } catch {
      // ignore
    }
  }, [contacts]);
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;

  // Grupos de Contatos (ContactGroup: muitos-para-muitos com os Contatos), salvos no computador
  const [contactGroups, setContactGroups] = useState<ContactGroup[]>(() => loadContactGroups());
  useEffect(() => {
    saveContactGroups(contactGroups);
  }, [contactGroups]);
  // Uma vez: os grupos antigos (nomes digitados em cada contato) viram ContactGroup
  useEffect(() => {
    try {
      if (localStorage.getItem(CONTACT_GROUPS_MIGRATED_KEY)) return;
      const r = migrateTagGroups(contactsRef.current, contactGroups);
      if (r.changed) {
        setContactGroups(r.groups);
        setContacts(r.contacts);
      }
      localStorage.setItem(CONTACT_GROUPS_MIGRATED_KEY, '1');
    } catch {
      // sem armazenamento: tenta de novo na próxima abertura
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const extractCleanEmail = (raw: string) => {
    const match = raw.match(/<([^>]+)>/);
    return (match ? match[1] : raw).trim().toLowerCase();
  };

  /** Salva o contato e devolve o id dele (ou o do contato que já tinha o mesmo e-mail). */
  const handleAddContact = useCallback(
    (contact: Omit<CorporateContact, 'id'>): string | null => {
      const cleanEmail = extractCleanEmail(contact.email);
      if (!cleanEmail || !cleanEmail.includes('@')) {
        showToast('Endereço de e-mail inválido para contato.');
        return null;
      }
      const cleanName =
        (contact.name || '').replace(/["<>]/g, '').trim() || cleanEmail.split('@')[0];

      const existing = contactsRef.current.find((c) => c.email.trim().toLowerCase() === cleanEmail);
      if (existing) {
        showToast(`ℹ️ ${cleanEmail} já está cadastrado nos Contatos.`);
        return existing.id;
      }
      const { groups: groupNames, ...rest } = contact;
      const id = `contact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setContacts((prev) => {
        if (prev.some((c) => c.email.trim().toLowerCase() === cleanEmail)) return prev;
        return [{ ...rest, id, name: cleanName, email: cleanEmail }, ...prev];
      });
      if (groupNames && groupNames.length > 0) {
        setContactGroups((prev) => addContactToGroupNames(prev, id, groupNames));
      }
      soundService.play('pop');
      showToast(`✓ "${cleanName}" (${cleanEmail}) incluído nos Contatos!`);
      return id;
    },
    []
  );

  const handleImportContacts = useCallback(
    (incoming: Array<Omit<CorporateContact, 'id'>>): number => {
      if (!incoming || incoming.length === 0) return 0;
      // E-mail → id (contatos que já existem e os que entram agora)
      const idByEmail = new Map(contacts.map((c) => [c.email.trim().toLowerCase(), c.id]));
      const additions: CorporateContact[] = [];
      // Grupos que vieram no arquivo (CSV: coluna de grupo · vCard: CATEGORIES)
      const memberships: Array<{ id: string; names: string[] }> = [];

      for (let i = 0; i < incoming.length; i++) {
        const { groups: groupNames, ...item } = incoming[i];
        const cleanEmail = extractCleanEmail(item.email);
        if (!cleanEmail || !cleanEmail.includes('@')) continue;
        const knownId = idByEmail.get(cleanEmail);
        if (knownId) {
          if (groupNames?.length) memberships.push({ id: knownId, names: groupNames });
          continue;
        }
        const id = `contact-imp-${Date.now()}-${i}`;
        idByEmail.set(cleanEmail, id);
        additions.push({
          ...item,
          id,
          name: (item.name || '').trim() || cleanEmail.split('@')[0],
          email: cleanEmail,
        });
        if (groupNames?.length) memberships.push({ id, names: groupNames });
      }

      if (additions.length > 0) {
        setContacts((prev) => [...additions, ...prev]);
        soundService.play('pop');
        showToast(`✓ ${additions.length} contato(s) importado(s)!`);
      }
      if (memberships.length > 0) {
        setContactGroups((prev) => memberships.reduce((acc, m) => addContactToGroupNames(acc, m.id, m.names), prev));
      }
      return additions.length;
    },
    [contacts]
  );

  const handleAddContactsFromEmailIds = useCallback(
    (ids: string[]) => {
      const selectedMsgs = emails.filter((e) => ids.includes(e.id));
      let addedCount = 0;

      setContacts((prev) => {
        const existingSet = new Set(prev.map((c) => c.email.trim().toLowerCase()));
        const additions: CorporateContact[] = [];

        for (const msg of selectedMsgs) {
          if (!msg.senderEmail) continue;
          const cleanEmail = extractCleanEmail(msg.senderEmail);
          if (!cleanEmail || !cleanEmail.includes('@') || existingSet.has(cleanEmail)) continue;
          existingSet.add(cleanEmail);
          const cleanName =
            (msg.sender || '').replace(/["<>]/g, '').trim() || cleanEmail.split('@')[0];
          additions.push({
            id: `contact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: cleanName,
            email: cleanEmail,
            avatar: msg.avatar,
          });
          addedCount += 1;
        }

        if (addedCount > 0) {
          soundService.play('pop');
          showToast(`✓ ${addedCount} remetente(s) incluído(s) nos Contatos!`);
          return [...additions, ...prev];
        }
        showToast('ℹ️ Todos os remetentes selecionados já estão nos Contatos.');
        return prev;
      });
      setSelectedEmailIds([]);
    },
    [emails]
  );

  const handleUpdateContact = useCallback((updated: CorporateContact) => {
    setContacts((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    soundService.play('pop');
    showToast(`✓ Contato "${updated.name}" atualizado!`);
  }, []);

  const handleDeleteContact = useCallback(
    (id: string) => {
      const conf = {
        ...DEFAULT_CONFIRMATION_SETTINGS,
        ...(settings.notifications?.confirmations || {}),
      };
      if (conf.askBeforeDeleteContact) {
        if (!window.confirm('Deseja realmente excluir este contato?')) {
          return;
        }
      }
      setContacts((prev) => prev.filter((c) => c.id !== id));
      // O contato sai de todos os grupos em que estava
      setContactGroups((prev) => removeContactFromGroups(prev, id));
      soundService.play('click');
      showToast('Contato removido.');
    },
    [settings.notifications?.confirmations]
  );

  const isEmailSavedAsContact = useCallback(
    (rawEmail?: string) => {
      if (!rawEmail) return false;
      const clean = extractCleanEmail(rawEmail);
      return contacts.some((c) => c.email.trim().toLowerCase() === clean);
    },
    [contacts]
  );

  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);
  const [selectedEmailIds, setSelectedEmailIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeAccountId, setComposeAccountId] = useState<string | undefined>(undefined);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<HelpSettingsTab>('account');
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  /** Pedido de navegação para a Central de Ajuda (artigo, categoria ou pesquisa). */
  const [helpRequest, setHelpRequest] = useState<(HelpTarget & { nonce: number }) | null>(null);
  /** Troca de aba das Configurações já abertas (sem recarregar o formulário). */
  const [settingsNavigate, setSettingsNavigate] = useState<{ tab: HelpSettingsTab; nonce: number } | null>(null);
  /** Aba aberta nas Configurações (para o F1 contextual). */
  const settingsActiveTabRef = useRef<string>('appearance');
  const openHelp = useCallback((target?: HelpTarget) => {
    setHelpRequest(target ? { ...target, nonce: Date.now() } : null);
    setIsHelpOpen(true);
  }, []);
  const helpContextValue = useMemo<HelpContextValue>(() => ({ openHelp }), [openHelp]);
  // Ao fechar as Configurações, esquece o pedido de troca de aba (senão a próxima abertura o reaplicaria).
  useEffect(() => {
    if (!isSettingsOpen) setSettingsNavigate(null);
  }, [isSettingsOpen]);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  const [rules, setRules] = useState<MailRule[]>(() => loadMailRules());
  const rulesRef = useRef<MailRule[]>(rules);
  rulesRef.current = rules;
  const [isAnimationPreviewOpen, setIsAnimationPreviewOpen] = useState(false);

  // O assistente de conexão de contas somente deve aparecer automaticamente no primeiro lançamento pós-instalação.
  // Em qualquer inicialização posterior, a tela NÃO reaparece, abrindo diretamente na Caixa de Entrada.
  // Ela só é aberta novamente quando o usuário solicitar explicitamente adicionar uma nova conta.
  const [isFirstRunSetup, setIsFirstRunSetup] = useState<boolean>(() => {
    try {
      if (localStorage.getItem('anectta_first_run_done') === 'true') return false;
      if (localStorage.getItem('anectta_setup_completed') === 'true') return false;
      return true;
    } catch {
      return false;
    }
  });

  const [isSetupWizardOpen, setIsSetupWizardOpen] = useState<boolean>(() => {
    try {
      if (localStorage.getItem('anectta_first_run_done') === 'true') return false;
      if (localStorage.getItem('anectta_setup_completed') === 'true') return false;
      return true;
    } catch {
      return false;
    }
  });

  // Validação de persistência física em disco (%APPDATA%\anectta-mail\setup_state.json e settings.json)
  useEffect(() => {
    if (window.electronAPI?.getSetupCompleted) {
      window.electronAPI.getSetupCompleted().then((completed: boolean) => {
        if (completed) {
          localStorage.setItem('anectta_first_run_done', 'true');
          localStorage.setItem('anectta_setup_completed', 'true');
          setIsFirstRunSetup(false);
          setIsSetupWizardOpen(false);
        }
      });
    }

    if (window.electronAPI?.loadAppSettings) {
      window.electronAPI.loadAppSettings().then((res) => {
        if (res?.success && res.settings) {
          const diskSettings = res.settings as AppSettings;
          setSettings((current) => {
            const useDisk =
              hasConfiguredAccounts(diskSettings) &&
              (!hasConfiguredAccounts(current) || diskSettingsAreNewer(current, diskSettings));
            if (useDisk) {
              saveSettingsLocal(diskSettings);
              return { ...DEFAULT_SETTINGS, ...diskSettings };
            }
            return current;
          });
        } else {
          setSettings((current) => {
            if (hasConfiguredAccounts(current)) {
              window.electronAPI?.saveAppSettings?.({ ...current, savedAt: current.savedAt || Date.now() });
            }
            return current;
          });
        }
      })
        .catch(() => {})
        .finally(() => setSettingsReady(true));
    }
  }, []);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isClosingSync, setIsClosingSync] = useState(false);
  const syncInFlightRef = useRef(false);
  const syncInFlightSilentRef = useRef(false);
  const syncInFlightBackgroundRef = useRef(false);
  // Contas importando um arquivo (.pst/.mbox) em segundo plano: só sincronizam quando a importação
  // terminar (assim ela vem antes, como no assistente, e a conciliação por Message-ID não duplica)
  const importingAccountIdsRef = useRef<Set<string>>(new Set());
  const syncManualRequestedRef = useRef(false);
  const syncPromiseRef = useRef<Promise<void> | null>(null);
  const closingInProgressRef = useRef(false);
  const lastFocusSyncRef = useRef(0);
  // Quando foi a última sincronização completa (todas as pastas)
  const lastFullSyncAtRef = useRef(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [accountQuotas, setAccountQuotas] = useState<Record<string, { usedBytes: number; limitBytes: number }>>(() => {
    try {
      const saved = localStorage.getItem('anectta_mail_quotas');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('anectta_mail_quotas', JSON.stringify(accountQuotas));
    } catch {
      // ignore
    }
  }, [accountQuotas]);

  const showToast = (msg: string, durationMs = 4500) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  const getAccountImapConfig = async (accountId: string) => {
    const acc = settings.accounts.find((a) => a.id === accountId);
    if (!acc) return null;
    const incoming = acc.incomingServer;
    const protocol = incoming?.protocol || 'imap';
    if (protocol !== 'imap') return null;
    const host = incoming?.host;
    const user = incoming?.username || acc.email;
    const password = incoming?.password || acc.password || '';
    const accessToken = await ensureFreshAccessToken(acc);
    if (!host || !user || (!password && !accessToken)) return null;
    return {
      protocol: 'imap' as const,
      host,
      port: incoming?.port || 993,
      secure: incoming?.security !== 'none',
      user,
      pass: password,
      accessToken,
    };
  };

  const handleCreateFolder = (name: string, accountId: string, parentFolder?: MailFolder) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const exists = customFolders.some(
      (f) =>
        f.accountId === accountId &&
        (f.parentFolder || 'root') === (parentFolder || 'root') &&
        f.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (exists) {
      showToast(`A pasta "${cleanName}" já existe neste local.`);
      return;
    }
    const siblingCount = customFolders.filter(
      (f) => f.accountId === accountId && (f.parentFolder || 'root') === (parentFolder || 'root')
    ).length;
    const newFolderId = `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newFolder: CustomFolder = {
      id: newFolderId,
      name: cleanName,
      accountId,
      parentFolder,
      order: siblingCount,
      createdAt: new Date().toISOString(),
    };
    setCustomFolders((prev) => [...prev, newFolder]);
    setCurrentFolder(newFolder.id);
    soundService.play('pop');
    showToast(`✓ Pasta "${cleanName}" criada com sucesso!`);

    if (window.electronAPI?.createImapFolder) {
      const parentCustom = parentFolder
        ? customFolders.find((f) => f.id === parentFolder && f.accountId === accountId)
        : undefined;
      const parentFolderOrPath = parentCustom?.imapPath || parentFolder;
      getAccountImapConfig(accountId).then((imapConfig) => {
        if (!imapConfig) return;
        window.electronAPI
          ?.createImapFolder?.(imapConfig, cleanName, parentFolderOrPath)
          .then((res) => {
            if (res?.success && res.imapPath) {
              setCustomFolders((prev) =>
                prev.map((f) => (f.id === newFolderId ? { ...f, imapPath: res.imapPath } : f))
              );
            }
          })
          .catch(() => {});
      });
    }
  };

  const handleRenameFolder = (folderId: string, newName: string) => {
    const cleanName = newName.trim();
    if (!cleanName) return;
    const target = customFolders.find((f) => f.id === folderId);
    setCustomFolders((prev) =>
      prev.map((f) => (f.id === folderId ? { ...f, name: cleanName } : f))
    );
    setFavoriteFolders((prev) =>
      prev.map((fav) => (fav.folderId === folderId ? { ...fav, label: cleanName } : fav))
    );
    soundService.play('click');
    showToast(`✓ Pasta renomeada para "${cleanName}".`);

    if (target?.imapPath && window.electronAPI?.renameImapFolder) {
      getAccountImapConfig(target.accountId).then((imapConfig) => {
        if (!imapConfig) return;
        window.electronAPI
          ?.renameImapFolder?.(imapConfig, target.imapPath!, cleanName)
          .then((res) => {
            if (res?.success && res.imapPath) {
              setCustomFolders((prev) =>
                prev.map((f) => (f.id === folderId ? { ...f, imapPath: res.imapPath } : f))
              );
            }
          })
          .catch(() => {});
      });
    }
  };

  const handleCopyFolder = (folderId: string) => {
    const source = customFolders.find((f) => f.id === folderId);
    if (!source) return;
    const copyName = `${source.name} (Cópia)`;
    const newFolderId = `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const copiedFolder: CustomFolder = {
      ...source,
      id: newFolderId,
      name: copyName,
      order: (source.order ?? 0) + 1,
      createdAt: new Date().toISOString(),
    };
    setCustomFolders((prev) => [...prev, copiedFolder]);
    setEmails((prev) => {
      const folderEmails = prev.filter(
        (e) => e.folder === folderId && (!e.accountId || e.accountId === source.accountId)
      );
      const cloned = folderEmails.map((e, idx) => ({
        ...e,
        id: `${e.id}-copy-${Date.now()}-${idx}`,
        folder: newFolderId as MailFolder,
      }));
      return [...cloned, ...prev];
    });
    soundService.play('pop');
    showToast(`✓ Pasta "${copyName}" copiada.`);
  };

  const handleMoveFolder = (folderId: string, newParentFolder?: MailFolder) => {
    if (folderId === newParentFolder) return;
    const conf = {
      ...DEFAULT_CONFIRMATION_SETTINGS,
      ...(settings.notifications?.confirmations || {}),
    };
    if (conf.askBeforeDragDropFolder) {
      if (!window.confirm('Deseja realmente mover esta pasta?')) {
        return;
      }
    }
    setCustomFolders((prev) =>
      prev.map((f) => (f.id === folderId ? { ...f, parentFolder: newParentFolder } : f))
    );
    soundService.play('click');
    showToast('✓ Pasta movida com sucesso.');
  };

  const handleDeleteFolder = (folderId: string) => {
    const target = customFolders.find((f) => f.id === folderId);
    const conf = {
      ...DEFAULT_CONFIRMATION_SETTINGS,
      ...(settings.notifications?.confirmations || {}),
    };
    if (conf.askBeforeDeleteFolder) {
      if (
        !window.confirm(
          `Deseja realmente excluir a pasta "${target?.name || folderId}"?`
        )
      ) {
        return;
      }
    }
    // Coleta recursivamente a pasta e todas as suas subpastas
    const idsToRemove = new Set<string>([folderId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of customFolders) {
        if (f.parentFolder && idsToRemove.has(f.parentFolder) && !idsToRemove.has(f.id)) {
          idsToRemove.add(f.id);
          added = true;
        }
      }
    }
    setCustomFolders((prev) => prev.filter((f) => !idsToRemove.has(f.id)));
    setFavoriteFolders((prev) => prev.filter((fav) => !idsToRemove.has(fav.folderId)));
    setEmails((prev) =>
      prev.map((e) => (idsToRemove.has(e.folder) ? { ...e, folder: 'inbox' } : e))
    );
    if (idsToRemove.has(currentFolder)) {
      setCurrentFolder('inbox');
    }
    if (target) {
      showToast(`Pasta "${target.name}" removida (e-mails movidos para Caixa de Entrada).`);
      if (target.imapPath && window.electronAPI?.deleteImapFolder) {
        getAccountImapConfig(target.accountId).then((imapConfig) => {
          if (!imapConfig) return;
          window.electronAPI?.deleteImapFolder?.(imapConfig, target.imapPath!).catch(() => {});
        });
      }
    }
  };

  const handleMarkAllAsRead = (accountId: string, folderId: MailFolder) => {
    const targetAcc = settings.accounts.find((a) => a.id === accountId) || currentAccount;
    setEmails((prev) =>
      prev.map((e) =>
        e.folder === folderId && isEmailForAccount(e, targetAcc) ? { ...e, isRead: true } : e
      )
    );
    soundService.play('pop');
    showToast('✓ Todas as mensagens da pasta marcadas como lidas.');
  };

  const isEmailInCurrentView = useCallback(
    (item: EmailItem) => {
      if (currentFolder === 'favorites') {
        return item.folder !== 'trash' && item.folder !== 'junk' && Boolean(item.isStarred);
      }
      if (currentFolder === 'tasks') {
        return item.folder !== 'trash' && item.folder !== 'junk' && Boolean(item.isTask);
      }
      if (currentFolder === 'reading_list') {
        return item.folder !== 'trash' && item.folder !== 'junk' && Boolean(item.isReadingList);
      }
      if (currentFolder === 'important') {
        return item.folder !== 'trash' && item.folder !== 'junk' && Boolean(item.isImportant);
      }
      return item.folder === currentFolder;
    },
    [currentFolder]
  );

  const handleMarkCurrentFolderAllAsRead = () => {
    setEmails((prev) =>
      prev.map((e) =>
        isEmailInCurrentView(e) &&
        (isUnifiedView
          ? (settings.accounts || []).some((acc) => isEmailForAccount(e, acc))
          : isEmailForAccount(e, currentAccount))
          ? { ...e, isRead: true }
          : e
      )
    );
    soundService.play('pop');
    showToast('✓ Todas as mensagens da pasta marcadas como lidas.');
  };

  const handleEmptyFolder = (accountId: string, folderId: MailFolder) => {
    const targetAcc = settings.accounts.find((a) => a.id === accountId) || currentAccount;
    const isPermanent = folderId === 'trash' || folderId === 'junk';
    const conf = {
      ...DEFAULT_CONFIRMATION_SETTINGS,
      ...(settings.notifications?.confirmations || {}),
    };
    if (folderId === 'trash' && conf.askBeforeEmptyTrash) {
      if (!window.confirm('Deseja realmente esvaziar a Lixeira permanentemente?')) {
        return;
      }
    } else if (isPermanent && conf.askBeforePermanentDeleteMessages) {
      if (!window.confirm('Deseja realmente apagar as mensagens desta pasta de uma vez por todas?')) {
        return;
      }
    } else if (!isPermanent && conf.askBeforeDeleteMessage) {
      if (!window.confirm('Deseja realmente mover todas as mensagens desta pasta para a Lixeira?')) {
        return;
      }
    }
    if (isPermanent) {
      // Esvaziar Lixeira/Spam: exclusão definitiva também no servidor (IMAP) e sem "ressuscitar"
      // na próxima sincronização
      const removed = emailsRef.current.filter(
        (e) => e.folder === folderId && isEmailForAccount(e, targetAcc)
      );
      if (removed.length > 0) {
        rememberDeletedEmailIds(removed.map((e) => e.id));
        imapServerSyncRef.current?.queueServerDeletes(removed);
      }
    }
    setEmails((prev) => {
      if (isPermanent) {
        return prev.filter((e) => !(e.folder === folderId && isEmailForAccount(e, targetAcc)));
      }
      return prev.map((e) =>
        e.folder === folderId && isEmailForAccount(e, targetAcc) ? { ...e, folder: 'trash' } : e
      );
    });
    soundService.play('click');
    showToast(
      isPermanent
        ? '✓ Pasta esvaziada permanentemente.'
        : '✓ Mensagens da pasta movidas para Itens Excluídos.'
    );
  };

  const handleSortSubfolders = (accountId: string, parentFolder?: MailFolder) => {
    const parentKey = parentFolder || 'root';
    setCustomFolders((prev) => {
      const siblings = prev
        .filter((f) => f.accountId === accountId && (f.parentFolder || 'root') === parentKey)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
      const orderMap = new Map(siblings.map((s, idx) => [s.id, idx]));
      return prev.map((f) => (orderMap.has(f.id) ? { ...f, order: orderMap.get(f.id)! } : f));
    });
    soundService.play('click');
    showToast('✓ Subpastas classificadas de A a Z.');
  };

  const handleReorderFolder = (folderId: string, direction: 'up' | 'down') => {
    const target = customFolders.find((f) => f.id === folderId);
    if (!target) return;
    const parentKey = target.parentFolder || 'root';
    const siblings = customFolders
      .filter((f) => f.accountId === target.accountId && (f.parentFolder || 'root') === parentKey)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const idx = siblings.findIndex((s) => s.id === folderId);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;
    const reordered = [...siblings];
    [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
    const orderMap = new Map(reordered.map((s, i) => [s.id, i]));
    setCustomFolders((prev) =>
      prev.map((f) => (orderMap.has(f.id) ? { ...f, order: orderMap.get(f.id)! } : f))
    );
    soundService.play('click');
  };

  const handleToggleFavoriteFolder = (accountId: string, folderId: MailFolder, label: string) => {
    setFavoriteFolders((prev) => {
      const exists = prev.some((f) => f.accountId === accountId && f.folderId === folderId);
      if (exists) {
        showToast(`"${label}" removido dos Favoritos.`);
        return prev.filter((f) => !(f.accountId === accountId && f.folderId === folderId));
      }
      showToast(`✓ "${label}" adicionado aos Favoritos.`);
      return [...prev, { accountId, folderId, label }];
    });
    soundService.play('pop');
  };

  const handleMoveToFolder = (emailId: string, targetFolder: MailFolder) => {
    setEmails((prev) =>
      prev.map((e) => (e.id === emailId ? { ...e, folder: targetFolder } : e))
    );
    const folderLabel =
      targetFolder === 'inbox'
        ? 'Caixa de Entrada'
        : targetFolder === 'archive'
        ? 'Arquivados'
        : targetFolder === 'junk'
        ? 'Spam / Lixo'
        : customFolders.find((f) => f.id === targetFolder)?.name || targetFolder;
    soundService.play('click');
    showToast(`✓ E-mail movido para "${folderLabel}".`);
  };

  const [groupByThread, setGroupByThread] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('anectta_group_by_thread_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [threadScope, setThreadScope] = useState<ThreadScope>(() => {
    try {
      const saved = localStorage.getItem('anectta_thread_scope_v1');
      return saved === 'folder' ? 'folder' : 'all';
    } catch {
      return 'all';
    }
  });

  const [autoExpandThreads, setAutoExpandThreads] = useState<boolean>(() => {
    try {
      return localStorage.getItem('anectta_thread_auto_expand_v1') === 'true';
    } catch {
      return false;
    }
  });

  const [listHeaderOrder, setListHeaderOrder] = useState<'sender-first' | 'subject-first'>(() => {
    try {
      return localStorage.getItem('anectta_list_header_order_v1') === 'subject-first'
        ? 'subject-first'
        : 'sender-first';
    } catch {
      return 'sender-first';
    }
  });

  const [indentThreadReplies, setIndentThreadReplies] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('anectta_thread_indent_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  // Abas de E-mail (múltiplos e-mails abertos simultaneamente)
  const [openEmailTabIds, setOpenEmailTabIds] = useState<string[]>([]);
  const [activeTabEmailId, setActiveTabEmailId] = useState<string | null>(null);

  const handleToggleGroupByThread = () => {
    setGroupByThread((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('anectta_group_by_thread_v1', String(next));
      } catch {}
      showToast(next ? 'Conversas agrupadas ativado.' : 'Visualização em mensagens individuais.');
      return next;
    });
  };

  const handleToggleThreadScope = () => {
    setThreadScope((prev) => {
      const next: ThreadScope = prev === 'all' ? 'folder' : 'all';
      try {
        localStorage.setItem('anectta_thread_scope_v1', next);
      } catch {}
      showToast(
        next === 'all'
          ? 'Conversas: incluindo todas as pastas (Recebidas + Enviadas).'
          : 'Conversas: vinculando apenas na pasta atual.'
      );
      return next;
    });
  };

  const handleToggleAutoExpandThreads = () => {
    setAutoExpandThreads((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('anectta_thread_auto_expand_v1', String(next));
      } catch {}
      showToast(
        next
          ? 'Autoexpandir conversa ao clicar ativado.'
          : 'Conversas expandem manualmente pelo balão.'
      );
      return next;
    });
  };

  const handleToggleListHeaderOrder = () => {
    setListHeaderOrder((prev) => {
      const next = prev === 'sender-first' ? 'subject-first' : 'sender-first';
      try {
        localStorage.setItem('anectta_list_header_order_v1', next);
      } catch {}
      showToast(
        next === 'subject-first'
          ? 'Cabeçalho da lista: Assunto acima do Remetente.'
          : 'Cabeçalho da lista: Remetente acima do Assunto.'
      );
      return next;
    });
  };

  const handleToggleIndentThreadReplies = () => {
    setIndentThreadReplies((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('anectta_thread_indent_v1', String(next));
      } catch {}
      showToast(
        next
          ? 'Recuo hierárquico nas respostas ativado.'
          : 'Recuo hierárquico nas respostas desativado.'
      );
      return next;
    });
  };

  const [composeDraftId, setComposeDraftId] = useState<string | undefined>(undefined);
  const [composeSessionKey, setComposeSessionKey] = useState(0);
  const [composeDefaults, setComposeDefaults] = useState<{
    recipient: string;
    cc?: string;
    bcc?: string;
    subject: string;
    body?: string;
    bodyHtml?: string;
    attachments?: Array<{ name: string; path: string; size: number }>;
    inReplyTo?: string;
    references?: string[];
    replyContext?: ReplyQuoteContext;
    replyMode?: ComposeReplyMode;
  }>({
    recipient: '',
    cc: '',
    bcc: '',
    subject: '',
    body: '',
    bodyHtml: '',
  });
  const openFreshComposeWindow = () => {
    setComposeSessionKey((k) => k + 1);
    setIsComposeMinimized(false);
    setActiveFloatingWindow('compose');
    setIsComposeOpen(true);
  };

  // Undo Send (8s) + Agendamento de Envio (Send Later)
  type OutgoingEmailPayload = {
    recipient: string;
    cc?: string;
    bcc?: string;
    subject: string;
    body: string;
    html?: string;
    editorHtml?: string;
    signature?: string;
    stationery?: string;
    priority: PriorityLevel;
    fromAccountId?: string;
    attachments?: Array<{ name: string; path: string; size: number }>;
    scheduledAt?: number;
    trackingEnabled?: boolean;
    requestReadReceipt?: boolean;
    inReplyTo?: string;
    references?: string[];
    icalEvent?: { method: string; content: string; filename?: string };
    /** Envio em massa: dividir os destinatários em lotes (escolhido no aviso antes de enviar). */
    massBatch?: { batchSize: number; intervalSeconds: number };
  };
  type ScheduledEmailItem = {
    id: string;
    scheduledAt: number;
    payload: OutgoingEmailPayload;
    /** Lote de um envio em massa (os lotes saem um por vez, com intervalo). */
    batch?: BatchMeta;
  };
  const [pendingUndoSend, setPendingUndoSend] = useState<{
    payload: OutgoingEmailPayload;
    secondsLeft: number;
    /** 1º lote de um envio em lotes: "Desfazer" cancela todos os lotes e devolve a mensagem inteira. */
    batchGroupId?: string;
    fullPayload?: OutgoingEmailPayload;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  // Envios feitos pelo app (conta, hora e destinatários): base do limite por dia/hora de cada conta
  const sendLogRef = useRef<SendLogEntry[]>(loadSendLog());
  const recordSend = (entry: SendLogEntry) => {
    sendLogRef.current = pruneSendLog([...sendLogRef.current, entry]);
    saveSendLog(sendLogRef.current);
  };

  const [scheduledEmails, setScheduledEmails] = useState<ScheduledEmailItem[]>(() => {
    try {
      const saved = localStorage.getItem('anectta_scheduled_emails_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('anectta_scheduled_emails_v1', JSON.stringify(scheduledEmails));
    } catch {}
  }, [scheduledEmails]);

  // ==========================================
  // Fila Offline Inteligente (Outbox Persistente)
  // ==========================================
  type OfflineOutboxItem = {
    id: string;
    queuedAt: number;
    retries: number;
    lastError?: string;
    payload: OutgoingEmailPayload;
  };
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isFlushingOutbox, setIsFlushingOutbox] = useState(false);
  const [serverFolderTotals, setServerFolderTotals] = useState<Record<string, number>>({});
  // Sincronização app → servidor (IMAP): preenchida mais abaixo pelo hook useImapServerSync
  const imapServerSyncRef = useRef<ReturnType<typeof useImapServerSync> | null>(null);
  // Download completo automático: iniciado ao fim de cada sincronização (hook useMailBackfill, mais abaixo)
  const startBackfillRef = useRef<() => void>(() => {});
  const [offlineOutboxQueue, setOfflineOutboxQueue] = useState<OfflineOutboxItem[]>(() => {
    try {
      const saved = localStorage.getItem('anectta_offline_outbox_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const offlineOutboxRef = useRef<OfflineOutboxItem[]>(offlineOutboxQueue);
  offlineOutboxRef.current = offlineOutboxQueue;

  useEffect(() => {
    try {
      localStorage.setItem('anectta_offline_outbox_v1', JSON.stringify(offlineOutboxQueue));
    } catch {}
  }, [offlineOutboxQueue]);

  // Restaura visualmente itens pendentes da Fila Offline na pasta Caixa de Saída ao iniciar o app
  useEffect(() => {
    if (offlineOutboxQueue.length === 0) return;
    setEmails((prev) => {
      const existingIds = new Set(prev.map((e) => e.id));
      const missing: EmailItem[] = [];
      for (const item of offlineOutboxQueue) {
        if (existingIds.has(item.id)) continue;
        const acc =
          (item.payload.fromAccountId && settings.accounts?.find((a) => a.id === item.payload.fromAccountId)) ||
          settings.accounts?.[0] ||
          settings.account;
        missing.push({
          id: item.id,
          accountId: acc?.id,
          sender: acc?.displayName || acc?.email || 'Você',
          senderEmail: acc?.email || '',
          avatar: acc?.avatar || '',
          recipient: item.payload.recipient,
          cc: item.payload.cc || undefined,
          bcc: item.payload.bcc || undefined,
          subject: `[Fila Offline] ${item.payload.subject}`,
          snippet: item.payload.body.slice(0, 90),
          body: item.payload.body,
          bodyHtml: item.payload.html,
          timestamp: new Date(item.queuedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          dateStr: new Date(item.queuedAt).toISOString(),
          period: 'today',
          folder: 'outbox',
          priority: item.payload.priority,
          isRead: true,
          tags: ['Fila Offline', 'Aguardando conexão'],
        });
      }
      return missing.length > 0 ? [...missing, ...prev] : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emailListRef = useRef<EmailListRef>(null);

  // Resolução da conta corporativa ativa a partir de accounts
  const currentAccount = useMemo<AccountSettings>(() => {
    if (settings.accounts && settings.accounts.length > 0) {
      const found = settings.accounts.find((a) => a.id === settings.activeAccountId);
      if (found) return found;
      return settings.accounts[0];
    }
    return settings.account || DEFAULT_SETTINGS.account;
  }, [settings.accounts, settings.activeAccountId, settings.account]);

  // Active corporate user profile from settings
  const activeAccount: UserAccount = useMemo(() => ({
    name: currentAccount.displayName || currentAccount.email || 'Usuário',
    email: currentAccount.email || 'Não configurado',
    role: currentAccount.role || 'Usuário',
    avatar: currentAccount.avatar || '',
    status: 'online',
  }), [currentAccount]);

  // Helper para verificar se um e-mail pertence estritamente a uma conta específica
  const isEmailForAccount = useCallback(
    (m: EmailItem, acc: AccountSettings) => {
      if (!acc) return false;
      const accEmailLower = (acc.email || '').toLowerCase().trim();
      if (!accEmailLower) return false;

      const recipientLower = (m.recipient || '').toLowerCase().trim();
      const senderLower = (m.senderEmail || '').toLowerCase().trim();

      // 1. Se a mensagem possui accountId explícito
      if (m.accountId) {
        if (m.accountId !== acc.id) {
          return false;
        }
        // Mensagens de saída da própria conta (Enviados, Rascunhos, Caixa de Saída) nunca ficam
        // ocultas por compartilharem destinatários/aliases entre contas configuradas.
        if (isOutgoingMailFolder(m.folder)) {
          return true;
        }
        // Validação de segurança: se o destinatário/remetente pertencer comprovadamente a outra conta configurada
        const belongsToOther = settings.accounts?.some(
          (other) =>
            other.id !== acc.id &&
            other.email &&
            (recipientLower.includes(other.email.toLowerCase().trim()) ||
              senderLower === other.email.toLowerCase().trim())
        );
        if (belongsToOther && !recipientLower.includes(accEmailLower) && senderLower !== accEmailLower) {
          return false;
        }
        return true;
      }

      // 2. Se não possui accountId explícito: valida estritamente pelo endereço da conta
      return recipientLower.includes(accEmailLower) || senderLower === accEmailLower;
    },
    [settings.accounts]
  );

  const activeAccountEmails = useMemo(
    () => filterEmailsForActiveAccounts(emails, settings.accounts || []),
    [emails, settings.accounts]
  );
  const activeAccountEmailsRef = useRef<EmailItem[]>(activeAccountEmails);
  activeAccountEmailsRef.current = activeAccountEmails;

  // Gravações em disco agrupadas: cache do app (5–30 s), índice de pesquisa (só o que mudou) e
  // cópias .pst/.mbox em Documentos\Arquivos do Anectta MAIL (só contas alteradas, a cada 10 min)
  const mailPersistence = useMailPersistence({
    emails,
    setEmails,
    accounts: settings.accounts && settings.accounts.length > 0 ? settings.accounts : [currentAccount],
    isEmailForAccount,
  });
  const mailPersistenceRef = useRef(mailPersistence);
  mailPersistenceRef.current = mailPersistence;

  // Dynamic Taskbar / Dock Badge Counter
  useEffect(() => {
    const badgeEnabled = settings.notifications?.unreadBadgeEnabled ?? true;
    const unreadCount = badgeEnabled
      ? activeAccountEmails.filter((e) => !e.isRead && e.folder === 'inbox').length
      : 0;
    if (window.electronAPI?.setBadgeCount) {
      window.electronAPI.setBadgeCount(unreadCount);
    }
  }, [activeAccountEmails, settings.notifications?.unreadBadgeEnabled]);

  useEffect(() => {
    soundService.setNotificationPreset(settings.notifications?.notificationSound || 'theme');
  }, [settings.notifications?.notificationSound]);

  const ensureFreshAccessToken = useCallback(
    async (acc: AccountSettings): Promise<string | undefined> => {
      if (acc.authType !== 'oauth2' || !acc.oauthAccessToken) {
        return undefined;
      }
      const needsRefresh =
        Boolean(acc.oauthExpiresAt) &&
        Date.now() > (acc.oauthExpiresAt || 0) - 120000 &&
        Boolean(acc.oauthRefreshToken) &&
        Boolean(acc.oauthProvider);

      if (!needsRefresh || !window.electronAPI?.refreshOAuthToken || !acc.oauthProvider || !acc.oauthRefreshToken) {
        return acc.oauthAccessToken;
      }

      try {
        const refreshed = await window.electronAPI.refreshOAuthToken({
          provider: acc.oauthProvider,
          refreshToken: acc.oauthRefreshToken,
          clientId: acc.oauthClientId,
        });
        if (refreshed.success && refreshed.accessToken) {
          setSettings((prev) => {
            const updatedAccounts = prev.accounts.map((a) =>
              a.id === acc.id
                ? {
                    ...a,
                    oauthAccessToken: refreshed.accessToken,
                    oauthRefreshToken: refreshed.refreshToken || a.oauthRefreshToken,
                    oauthExpiresAt: refreshed.expiresAt || a.oauthExpiresAt,
                  }
                : a
            );
            const nextSettings: AppSettings = {
              ...prev,
              accounts: updatedAccounts,
              account:
                prev.account?.id === acc.id
                  ? {
                      ...prev.account,
                      oauthAccessToken: refreshed.accessToken,
                      oauthRefreshToken: refreshed.refreshToken || prev.account.oauthRefreshToken,
                      oauthExpiresAt: refreshed.expiresAt || prev.account.oauthExpiresAt,
                    }
                  : prev.account,
            };
            persistSettings(nextSettings);
            return nextSettings;
          });
          return refreshed.accessToken;
        }
      } catch {
        // fallback to existing token
      }
      return acc.oauthAccessToken;
    },
    []
  );

  const handleSyncCloudCalendar = useCallback(async (): Promise<string> => {
    if (!window.electronAPI?.syncCloudCalendar) {
      return 'Sincronização em nuvem disponível apenas no aplicativo desktop.';
    }

    const connectedIds = settings.calendar?.connectedAccountIds || [];
    const oauthAccounts = (settings.accounts || []).filter((acc) => {
      const isOAuth =
        acc.authType === 'oauth2' &&
        (acc.oauthProvider === 'google' || acc.oauthProvider === 'microsoft') &&
        Boolean(acc.oauthAccessToken || acc.oauthRefreshToken);
      if (!isOAuth) return false;
      if (connectedIds.length > 0 && !connectedIds.includes(acc.id)) return false;
      return true;
    });

    const caldavSources = (settings.calendar?.davSources || []).filter(
      (src) => src.syncCalendar && Boolean(src.caldavUrl?.trim())
    );

    if (oauthAccounts.length === 0 && caldavSources.length === 0) {
      return 'Nenhuma conta Google/Microsoft OAuth ou servidor CalDAV configurado. Adicione em Configurações → Calendário.';
    }

    const fetchedEvents: any[] = [];
    const errors: string[] = [];

    for (const acc of oauthAccounts) {
      try {
        const accessToken = await ensureFreshAccessToken(acc);
        if (!accessToken || !acc.oauthProvider) {
          errors.push(`${acc.email}: token OAuth indisponível`);
          continue;
        }
        const res = await window.electronAPI.syncCloudCalendar({
          provider: acc.oauthProvider,
          accessToken,
          sourceLabel: acc.displayName || acc.email,
        });
        if (res.success && Array.isArray(res.events)) {
          fetchedEvents.push(...res.events);
        } else if (res.error) {
          errors.push(`${acc.email}: ${res.error}`);
        }
      } catch (err: any) {
        errors.push(`${acc.email}: ${err?.message || 'erro desconhecido'}`);
      }
    }

    for (const src of caldavSources) {
      try {
        const res = await window.electronAPI.syncCloudCalendar({
          provider: 'caldav',
          caldavUrl: src.caldavUrl,
          username: src.username,
          password: src.password,
          sourceLabel: src.name,
        });
        if (res.success && Array.isArray(res.events)) {
          fetchedEvents.push(...res.events);
        } else if (res.error) {
          errors.push(`${src.name}: ${res.error}`);
        }
      } catch (err: any) {
        errors.push(`${src.name}: ${err?.message || 'erro desconhecido'}`);
      }
    }

    let added = 0;
    let updated = 0;
    if (fetchedEvents.length > 0) {
      try {
        const key = 'anectta_mail_calendar_events_v1';
        const raw = localStorage.getItem(key);
        const existing: any[] = raw ? JSON.parse(raw) : [];
        const byId = new Map<string, any>();
        for (const ev of existing) {
          if (ev?.id) byId.set(String(ev.id), ev);
        }
        for (const ev of fetchedEvents) {
          if (!ev?.id) continue;
          if (byId.has(String(ev.id))) {
            updated++;
          } else {
            added++;
          }
          byId.set(String(ev.id), ev);
        }
        const merged = Array.from(byId.values());
        localStorage.setItem(key, JSON.stringify(merged));
        window.dispatchEvent(new Event('anectta:calendar-updated'));
        soundService.play('pop');
      } catch {
        // ignore storage parse errors
      }
    }

    if (errors.length > 0 && fetchedEvents.length === 0) {
      const msg = `Falha na sincronização: ${errors[0]}`;
      showToast(msg);
      return msg;
    }

    const summary =
      errors.length > 0
        ? `Nuvem sincronizada: ${added} novo(s), ${updated} atualizado(s) (${errors.length} aviso(s)).`
        : `Nuvem sincronizada: ${added} novo(s), ${updated} atualizado(s).`;
    showToast(`✓ ${summary}`);
    return summary;
  }, [settings.accounts, settings.calendar, ensureFreshAccessToken]);

  const handlePushCalendarEventToCloud = useCallback(
    async (event: any): Promise<void> => {
      if (!window.electronAPI?.pushCloudCalendarEvent) return;

      const connectedIds = settings.calendar?.connectedAccountIds || [];
      const oauthAcc = (settings.accounts || []).find((acc) => {
        const isOAuth =
          acc.authType === 'oauth2' &&
          (acc.oauthProvider === 'google' || acc.oauthProvider === 'microsoft') &&
          Boolean(acc.oauthAccessToken || acc.oauthRefreshToken);
        if (!isOAuth) return false;
        if (connectedIds.length > 0 && !connectedIds.includes(acc.id)) return false;
        return true;
      });

      if (oauthAcc && oauthAcc.oauthProvider) {
        try {
          const accessToken = await ensureFreshAccessToken(oauthAcc);
          if (accessToken) {
            const res = await window.electronAPI.pushCloudCalendarEvent({
              provider: oauthAcc.oauthProvider,
              accessToken,
              event,
            });
            if (res.success) {
              showToast(`☁️ Compromisso enviado para ${oauthAcc.oauthProvider === 'google' ? 'Google Calendar' : 'Microsoft 365'}.`);
            }
          }
        } catch {
          // ignore background push error
        }
        return;
      }

      const caldavSrc = (settings.calendar?.davSources || []).find(
        (src) => src.syncCalendar && Boolean(src.caldavUrl?.trim())
      );
      if (caldavSrc?.caldavUrl) {
        try {
          const res = await window.electronAPI.pushCloudCalendarEvent({
            provider: 'caldav',
            caldavUrl: caldavSrc.caldavUrl,
            username: caldavSrc.username,
            password: caldavSrc.password,
            event,
          });
          if (res.success) {
            showToast(`☁️ Compromisso enviado para CalDAV (${caldavSrc.name}).`);
          }
        } catch {
          // ignore background push error
        }
      }
    },
    [settings.accounts, settings.calendar, ensureFreshAccessToken]
  );

  const handleUpdateCalendarEventInCloud = useCallback(
    async (event: any): Promise<void> => {
      if (!window.electronAPI?.updateCloudCalendarEvent || !event?.id) return;
      const evId = String(event.id);
      const isGoogle = evId.startsWith('google-');
      const isMs = evId.startsWith('ms-');
      const isCaldav = evId.startsWith('caldav-');

      if (isGoogle || isMs) {
        const targetProvider = isGoogle ? 'google' : 'microsoft';
        const acc = (settings.accounts || []).find(
          (a) => a.authType === 'oauth2' && a.oauthProvider === targetProvider && (a.oauthAccessToken || a.oauthRefreshToken)
        );
        if (!acc) return;
        const accessToken = await ensureFreshAccessToken(acc);
        if (!accessToken) return;
        const res = await window.electronAPI.updateCloudCalendarEvent({
          provider: targetProvider,
          accessToken,
          remoteId: evId,
          event,
        });
        if (res.success) {
          showToast(`☁️ Compromisso atualizado em ${isGoogle ? 'Google Calendar' : 'Microsoft 365'}.`);
        }
        return;
      }

      if (isCaldav) {
        const src = (settings.calendar?.davSources || []).find((s) => s.syncCalendar && s.caldavUrl);
        if (!src?.caldavUrl) return;
        const res = await window.electronAPI.updateCloudCalendarEvent({
          provider: 'caldav',
          caldavUrl: src.caldavUrl,
          username: src.username,
          password: src.password,
          remoteId: evId,
          event,
        });
        if (res.success) {
          showToast(`☁️ Compromisso atualizado no CalDAV (${src.name}).`);
        }
      }
    },
    [settings.accounts, settings.calendar, ensureFreshAccessToken]
  );

  const handleDeleteCalendarEventInCloud = useCallback(
    async (event: any): Promise<void> => {
      if (!window.electronAPI?.deleteCloudCalendarEvent || !event?.id) return;
      const evId = String(event.id);
      const isGoogle = evId.startsWith('google-');
      const isMs = evId.startsWith('ms-');
      const isCaldav = evId.startsWith('caldav-');

      if (isGoogle || isMs) {
        const targetProvider = isGoogle ? 'google' : 'microsoft';
        const acc = (settings.accounts || []).find(
          (a) => a.authType === 'oauth2' && a.oauthProvider === targetProvider && (a.oauthAccessToken || a.oauthRefreshToken)
        );
        if (!acc) return;
        const accessToken = await ensureFreshAccessToken(acc);
        if (!accessToken) return;
        const res = await window.electronAPI.deleteCloudCalendarEvent({
          provider: targetProvider,
          accessToken,
          remoteId: evId,
        });
        if (res.success) {
          showToast(`☁️ Compromisso removido de ${isGoogle ? 'Google Calendar' : 'Microsoft 365'}.`);
        }
        return;
      }

      if (isCaldav) {
        const src = (settings.calendar?.davSources || []).find((s) => s.syncCalendar && s.caldavUrl);
        if (!src?.caldavUrl) return;
        const res = await window.electronAPI.deleteCloudCalendarEvent({
          provider: 'caldav',
          caldavUrl: src.caldavUrl,
          username: src.username,
          password: src.password,
          remoteId: evId,
        });
        if (res.success) {
          showToast(`☁️ Compromisso removido do CalDAV (${src.name}).`);
        }
      }
    },
    [settings.accounts, settings.calendar, ensureFreshAccessToken]
  );

  const handleSyncCloudContacts = useCallback(async (): Promise<string> => {
    if (!window.electronAPI?.syncCloudContacts) {
      return 'Sincronização em nuvem disponível apenas no aplicativo desktop.';
    }

    const oauthAccounts = (settings.accounts || []).filter(
      (acc) =>
        acc.authType === 'oauth2' &&
        (acc.oauthProvider === 'google' || acc.oauthProvider === 'microsoft') &&
        Boolean(acc.oauthAccessToken || acc.oauthRefreshToken)
    );

    const carddavSources = (settings.calendar?.davSources || []).filter(
      (src) => src.syncContacts && Boolean(src.carddavUrl?.trim())
    );

    if (oauthAccounts.length === 0 && carddavSources.length === 0) {
      return 'Nenhuma conta Google/Microsoft OAuth ou servidor CardDAV configurado. Adicione em Configurações → Calendário.';
    }

    const fetchedContacts: Array<Omit<CorporateContact, 'id'>> = [];
    const errors: string[] = [];

    for (const acc of oauthAccounts) {
      try {
        const accessToken = await ensureFreshAccessToken(acc);
        if (!accessToken || !acc.oauthProvider) {
          errors.push(`${acc.email}: token OAuth indisponível`);
          continue;
        }
        const res = await window.electronAPI.syncCloudContacts({
          provider: acc.oauthProvider,
          accessToken,
          sourceLabel: acc.displayName || acc.email,
        });
        if (res.success && Array.isArray(res.contacts)) {
          fetchedContacts.push(...res.contacts);
        } else if (res.error) {
          errors.push(`${acc.email}: ${res.error}`);
        }
      } catch (err: any) {
        errors.push(`${acc.email}: ${err?.message || 'erro desconhecido'}`);
      }
    }

    for (const src of carddavSources) {
      try {
        const res = await window.electronAPI.syncCloudContacts({
          provider: 'carddav',
          carddavUrl: src.carddavUrl,
          username: src.username,
          password: src.password,
          sourceLabel: src.name,
        });
        if (res.success && Array.isArray(res.contacts)) {
          fetchedContacts.push(...res.contacts);
        } else if (res.error) {
          errors.push(`${src.name}: ${res.error}`);
        }
      } catch (err: any) {
        errors.push(`${src.name}: ${err?.message || 'erro desconhecido'}`);
      }
    }

    if (errors.length > 0 && fetchedContacts.length === 0) {
      const msg = `Falha na sincronização: ${errors[0]}`;
      showToast(msg);
      return msg;
    }

    const addedCount = handleImportContacts(fetchedContacts);
    const summary =
      addedCount > 0
        ? `Sincronização concluída: ${addedCount} novo(s) contato(s) de ${fetchedContacts.length} encontrado(s).`
        : `Sincronização concluída: ${fetchedContacts.length} contato(s) verificado(s), nenhum novo para adicionar.`;
    if (addedCount === 0) {
      showToast(`✓ ${summary}`);
    }
    return summary;
  }, [settings.accounts, settings.calendar, ensureFreshAccessToken, handleImportContacts]);

  // Sincronização Automática Bidirecional em Segundo Plano (Nuvem V2)
  useEffect(() => {
    if (!settings.calendar?.autoSyncCloudEnabled) return;
    const intervalMin = settings.calendar?.autoSyncCloudIntervalMinutes || 15;
    const intervalMs = Math.max(5, intervalMin) * 60 * 1000;
    const timer = window.setInterval(() => {
      void handleSyncCloudCalendar().catch(() => {});
      if (settings.calendar?.syncCloudContactsAuto ?? true) {
        void handleSyncCloudContacts().catch(() => {});
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    settings.calendar?.autoSyncCloudEnabled,
    settings.calendar?.autoSyncCloudIntervalMinutes,
    settings.calendar?.syncCloudContactsAuto,
    handleSyncCloudCalendar,
    handleSyncCloudContacts,
  ]);

  // ==========================================
  // Painel Lateral Mini-CRM + Notas Privadas
  // ==========================================
  const [isContactContextOpen, setIsContactContextOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('anectta_crm_sidebar_open') === '1';
    } catch {
      return false;
    }
  });

  const handleToggleContactContext = useCallback(() => {
    setIsContactContextOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('anectta_crm_sidebar_open', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // ==========================================
  // Módulo de Tarefas / To-Do Integrado
  // ==========================================
  const [tasks, setTasks] = useState<TaskItem[]>(() => {
    try {
      const saved = localStorage.getItem('anectta_tasks_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('anectta_tasks_v1', JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [tasks]);

  const handleAddTask = useCallback((task: Omit<TaskItem, 'id' | 'createdAt'>) => {
    const item: TaskItem = {
      ...task,
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => [item, ...prev]);
    soundService.play('pop');
    showToast(`✓ Tarefa "${item.title}" adicionada.`);
  }, []);

  const handleUpdateTask = useCallback((id: string, updates: Partial<TaskItem>) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
  }, []);

  const handleDeleteTask = useCallback(
    (id: string) => {
      const conf = {
        ...DEFAULT_CONFIRMATION_SETTINGS,
        ...(settings.notifications?.confirmations || {}),
      };
      if (conf.askBeforeDeleteTask) {
        if (!window.confirm('Deseja realmente apagar esta tarefa?')) {
          return;
        }
      }
      setTasks((prev) => prev.filter((t) => t.id !== id));
      showToast('Tarefa removida.');
    },
    [settings.notifications?.confirmations]
  );

  const handleCreateTaskFromEmail = useCallback((email: EmailItem) => {
    const today = new Date();
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    const dueDate = tomorrow.toISOString().slice(0, 10);
    const created: TaskItem = {
      id: `task-em-${Date.now()}`,
      title: email.subject || '(Sem assunto)',
      description: `De: ${email.sender} (${email.senderEmail}) — ${(email.snippet || '').slice(0, 140)}`,
      status: 'todo',
      priority: email.priority || 'medium',
      dueDate,
      dueTime: '09:00',
      sourceEmailId: email.id,
      sourceEmailSubject: email.subject,
      sourceEmailSender: email.sender,
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => [created, ...prev]);
    setEmails((prev) => prev.map((e) => (e.id === email.id ? { ...e, isTask: true } : e)));
    soundService.play('pop');
    showToast(`✓ E-mail convertido em tarefa! Veja no módulo Tarefas.`);
  }, []);

  const handleSyncTaskToCalendar = useCallback((task: TaskItem) => {
    try {
      const key = 'anectta_mail_calendar_events_v1';
      const raw = localStorage.getItem(key);
      const existing: any[] = raw ? JSON.parse(raw) : [];
      const dateStr = task.dueDate || new Date().toISOString().slice(0, 10);
      const startTime = task.dueTime || '09:00';
      const [h, m] = startTime.split(':').map((n) => parseInt(n, 10) || 0);
      const endHour = String(Math.min(23, h + 1)).padStart(2, '0');
      const endTime = `${endHour}:${String(m).padStart(2, '0')}`;
      const calEvent = {
        id: `cal-task-${task.id}`,
        title: `[Tarefa] ${task.title}`,
        date: dateStr,
        endDate: dateStr,
        allDay: false,
        startTime,
        endTime,
        organizer: 'Tarefas Anectta',
        participants: [],
        location: 'Tarefa / Pendência',
        badge: 'Tarefa',
        calendarId: 'default',
        color: task.priority === 'high' ? 'rose' : 'indigo',
        description: task.description,
      };
      const filtered = existing.filter((e) => e.id !== calEvent.id);
      localStorage.setItem(key, JSON.stringify([...filtered, calEvent]));
      window.dispatchEvent(new Event('anectta:calendar-updated'));
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, syncedToCalendar: true } : t)));
      soundService.play('pop');
      showToast(`📅 Prazo da tarefa "${task.title}" adicionado ao Calendário.`);
    } catch {
      showToast('Não foi possível sincronizar a tarefa com o Calendário.');
    }
  }, []);

  // ==========================================
  // Amoroso — Assistente Anectta: ações rápidas
  // ==========================================
  /** Data/hora da ação: a encontrada no e-mail ou amanhã às 9h. */
  const assistantWhen = (when?: DateMention) => {
    if (when) return { date: when.date, time: when.time, label: when.label };
    const t = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const date = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    return { date, time: '09:00', label: 'amanhã às 9h' };
  };

  const handleAssistantCreateEvent = useCallback((email: EmailItem, when?: DateMention) => {
    try {
      const w = assistantWhen(when);
      const key = 'anectta_mail_calendar_events_v1';
      const raw = localStorage.getItem(key);
      const existing: any[] = raw ? JSON.parse(raw) : [];
      const startTime = w.time || '09:00';
      const [h, m] = startTime.split(':').map((n) => parseInt(n, 10) || 0);
      const endTime = `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      const calEvent = {
        id: `cal-amoroso-${Date.now()}`,
        title: email.subject || '(Sem assunto)',
        date: w.date,
        endDate: w.date,
        // Data sem horário no e-mail: evento de dia inteiro
        allDay: Boolean(when && !when.time),
        startTime,
        endTime,
        organizer: email.sender || email.senderEmail || '',
        participants: email.senderEmail ? [email.senderEmail] : [],
        location: '',
        badge: 'E-mail',
        calendarId: 'default',
        color: 'blue',
        reminderMinutes: 30,
        description: `Criado pelo Astro a partir do e-mail de ${email.sender} (${email.senderEmail}).`,
      };
      localStorage.setItem(key, JSON.stringify([...existing, calEvent]));
      window.dispatchEvent(new Event('anectta:calendar-updated'));
      soundService.play('pop');
      showToast(`📅 Compromisso criado na Agenda: ${w.label}${when ? '' : ' (ajuste se precisar)'}.`);
    } catch {
      showToast('Não foi possível criar o compromisso na Agenda.');
    }
  }, []);

  const handleAssistantCreateReminder = useCallback((email: EmailItem, when?: DateMention) => {
    const w = assistantWhen(when);
    const created: TaskItem = {
      id: `task-em-${Date.now()}`,
      title: email.subject || '(Sem assunto)',
      description: `De: ${email.sender} (${email.senderEmail}) — ${(email.snippet || '').slice(0, 140)}`,
      status: 'todo',
      priority: email.priority || 'medium',
      dueDate: w.date,
      dueTime: w.time || '09:00',
      sourceEmailId: email.id,
      sourceEmailSubject: email.subject,
      sourceEmailSender: email.sender,
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => [created, ...prev]);
    setEmails((prev) => prev.map((e) => (e.id === email.id ? { ...e, isTask: true } : e)));
    soundService.play('pop');
    showToast(`⏰ Lembrete criado em Tarefas: ${w.label}.`);
  }, []);

  // ==========================================
  // Snooze com Data/Hora + Lembrete de Follow-up
  // ==========================================
  const handleSnoozeWithTime = useCallback((id: string, untilMs: number, label: string) => {
    setEmails((prev) =>
      prev.map((e) =>
        e.id === id
          ? {
              ...e,
              folder: 'snooze' as MailFolder,
              snoozedUntil: untilMs,
            }
          : e
      )
    );
    soundService.play('pop');
    showToast(`⏰ E-mail adiado até ${label}.`);
  }, []);

  const handleSetFollowUp = useCallback((id: string, followUpAtMs: number, label: string) => {
    setEmails((prev) =>
      prev.map((e) =>
        e.id === id
          ? {
              ...e,
              followUpAt: followUpAtMs,
            }
          : e
      )
    );
    soundService.play('pop');
    showToast(`🔔 Lembrete de follow-up agendado (${label}).`);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      let wokeCount = 0;
      let followUpSubject: string | null = null;

      setEmails((prev) => {
        let changed = false;
        const next = prev.map((e) => {
          if (e.folder === 'snooze' && e.snoozedUntil && e.snoozedUntil <= now) {
            changed = true;
            wokeCount++;
            return {
              ...e,
              folder: 'inbox' as MailFolder,
              isRead: false,
              snoozedUntil: undefined,
              period: 'today' as const,
            };
          }
          if (e.followUpAt && e.followUpAt <= now) {
            changed = true;
            followUpSubject = e.subject || '(Sem assunto)';
            return {
              ...e,
              followUpAt: undefined,
              isImportant: true,
            };
          }
          return e;
        });
        return changed ? next : prev;
      });

      if (wokeCount > 0) {
        soundService.play('pop');
        showToast(`⏰ ${wokeCount} e-mail(s) adiado(s) retornaram para a Caixa de Entrada.`);
      }
      if (followUpSubject) {
        soundService.play('pop');
        showToast(`🔔 Lembrete de Follow-up: "${followUpSubject}"`);
      }
    }, 20000);
    return () => window.clearInterval(timer);
  }, []);

  // ==========================================
  // Cancelar Inscrição 1-Clique (List-Unsubscribe)
  // ==========================================
  const handleUnsubscribeEmail = useCallback(async (email: EmailItem) => {
    const info = parseUnsubscribeInfo(email);
    if (!info) {
      showToast('Este e-mail não possui link de descadastro identificável.');
      return;
    }

    if (info.supportsOneClickPost && info.httpUrl && window.electronAPI?.oneClickUnsubscribe) {
      const res = await window.electronAPI.oneClickUnsubscribe(info.httpUrl);
      if (res.success) {
        soundService.play('pop');
        showToast(`✓ Inscrição cancelada automaticamente em 1 clique (${email.sender}).`);
        return;
      }
    }

    if (info.mailto) {
      try {
        await dispatchEmailNowRef.current({
          recipient: info.mailto,
          subject: info.mailtoSubject || 'Unsubscribe',
          body: 'Unsubscribe',
          priority: 'low',
          fromAccountId: email.accountId,
        });
        soundService.play('pop');
        showToast(`✓ Solicitação de descadastro enviada para ${info.mailto}.`);
        return;
      } catch {
        // fallback to httpUrl
      }
    }

    if (info.httpUrl) {
      if (window.electronAPI?.openExternal) {
        await window.electronAPI.openExternal(info.httpUrl);
      } else {
        window.open(info.httpUrl, '_blank', 'noopener,noreferrer');
      }
      showToast('🔗 Página de cancelamento de inscrição aberta no navegador.');
    }
  }, []);

  const gmailRateLimitNotifiedRef = useRef<Record<string, number>>({});
  const maybeNotifyGmailRateLimit = useCallback(
    (
      account: AccountSettings | undefined,
      errorText: string | undefined,
      direction: 'sync' | 'send'
    ): boolean => {
      const notifyEnabled =
        settings.notifications?.confirmations?.notifyOnGmailRateLimit ?? true;
      if (!notifyEnabled || !account || !isGmailAccount(account) || !isGmailRateLimitError(errorText)) {
        return false;
      }
      const throttleKey = `${account.id}:${direction}`;
      const now = Date.now();
      const last = gmailRateLimitNotifiedRef.current[throttleKey] || 0;
      if (direction === 'sync' && now - last < 5 * 60 * 1000) {
        return true;
      }
      gmailRateLimitNotifiedRef.current[throttleKey] = now;
      showToast(formatGmailRateLimitNotice(account.email, direction));
      return true;
    },
    [settings.notifications?.confirmations?.notifyOnGmailRateLimit]
  );

  // Sync with real IMAP server (multi-folder) or POP3 across all configured accounts
  const handleSyncAll = useCallback(async (opts?: { silent?: boolean; background?: boolean }) => {
    const silent = opts?.silent === true;
    const hideFeedback = silent || opts?.background === true;
    const allAccounts =
      settings.accounts && settings.accounts.length > 0 ? settings.accounts : [currentAccount];

    const syncableAccounts = allAccounts.filter((acc) => !acc.archiveOnly);

    if (syncInFlightRef.current) {
      if (hideFeedback) {
        return syncPromiseRef.current ?? undefined;
      }
      // Clique manual enquanto uma sincronização em segundo plano já está em andamento:
      // sinaliza requisição manual para que o finally em segundo plano não desligue isSyncing prematuramente.
      const wasSilent = syncInFlightSilentRef.current;
      syncManualRequestedRef.current = true;
      setIsSyncing(true);
      showToast(`Sincronizando ${syncableAccounts.length} conta(s) configurada(s)...`);
      try {
        await syncPromiseRef.current;
      } catch {
        // segue para tentar sincronização completa se necessário
      }
      if (!wasSilent) {
        syncManualRequestedRef.current = false;
        setIsSyncing(false);
        showToast('✓ Sincronização concluída.');
        return;
      }
      if (syncInFlightRef.current) {
        return syncPromiseRef.current ?? undefined;
      }
    }

    syncInFlightRef.current = true;
    syncInFlightSilentRef.current = silent;
    if (!silent) lastFullSyncAtRef.current = Date.now(); // completa = todas as pastas
    syncInFlightBackgroundRef.current = hideFeedback;
    if (!hideFeedback) {
      syncManualRequestedRef.current = false;
      setIsSyncing(true);
    }

    if (!hideFeedback) showToast(`Sincronizando ${syncableAccounts.length} conta(s) configurada(s)...`);

    // A recuperação automática traz até 300 mensagens novas por pasta em cada sincronização;
    // se ainda faltar, agenda outra sincronização em segundo plano até completar.
    let needsCatchUpFollowUp = false;
    // E-mails novos que chegaram nesta sincronização (para o aviso de novo e-mail)
    const newArrivals: EmailItem[] = [];
    const collectNewArrivals = (acc: AccountSettings, incoming: EmailItem[]) => {
      const current = emailsRef.current;
      const existingIds = new Set(current.map((e) => e.id));
      const accountHadMail = current.some((e) => e.accountId === acc.id);
      newArrivals.push(...pickNewArrivals(incoming, existingIds, { accountHadMail, accountEmail: acc.email }));
    };

    const run = (async () => {
    try {
      let totalSynced = 0;
      let syncedAccounts = 0;
      const syncErrors: string[] = [];

      for (const acc of allAccounts) {
        // Contas Arquivo (somente consulta) nunca sincronizam nem recebem e-mails
        if (acc.archiveOnly) continue;
        // Importação de arquivo em andamento nesta conta: ela sincroniza quando a importação terminar
        if (importingAccountIdsRef.current.has(acc.id)) continue;
        const incoming = acc.incomingServer;
        const protocol = (incoming?.protocol || 'imap').toLowerCase();
        const host = incoming?.host;
        const password = incoming?.password || acc.password || '';
        const user = incoming?.username || acc.email;
        const accessToken = await ensureFreshAccessToken(acc);
        const hasCredentials = Boolean(host && user && (password || accessToken));

        if (!hasCredentials) continue;
        syncedAccounts++;

        if (protocol === 'imap' && window.electronAPI?.syncAllRealFolders) {
          const knownUidsByFolder: Record<string, number[]> = {};
          const addKnown = (loc: { folderKey: string; uid: number } | null) => {
            if (!loc) return;
            if (!knownUidsByFolder[loc.folderKey]) knownUidsByFolder[loc.folderKey] = [];
            knownUidsByFolder[loc.folderKey].push(loc.uid);
          };
          // E-mails no app (pela localização ATUAL no servidor) + apagados definitivamente
          for (const e of emailsRef.current) {
            if (e.accountId === acc.id) addKnown(getImapLocation(e));
          }
          for (const deletedId of loadDeletedEmailIds()) {
            addKnown(parseImapLocationFromId(deletedId, acc.id));
          }

          const res = await window.electronAPI.syncAllRealFolders({
            protocol: 'imap',
            host: host,
            port: incoming.port || 993,
            secure: incoming.security !== 'none',
            user: user,
            pass: password,
            accessToken,
            inboxOnly: silent,
            knownUidsByFolder,
          } as any);

          if (res.catchUpPending && Object.keys(res.catchUpPending).length > 0) {
            needsCatchUpFollowUp = true;
          }

          // Servidor → app: e-mails apagados ou movidos no webmail/celular/outro cliente saem do app
          // (os movidos reaparecem pela sincronização da pasta de destino)
          if (res.success && res.vanished && Object.keys(res.vanished).length > 0) {
            const vanishedKeys = new Set<string>();
            for (const [folderKey, uids] of Object.entries(res.vanished)) {
              for (const uid of uids) vanishedKeys.add(`${folderKey}#${uid}`);
            }
            // Excluídos no app que o servidor também já não tem: saem da lista de excluídos
            forgetDeletedEmailIds(
              Object.entries(res.vanished).flatMap(([folderKey, uids]) =>
                uids.map((uid) => imapServerKey(acc.id, { folderKey, uid }))
              )
            );
            setEmails((prev) => {
              const next = prev.filter((e) => {
                if (e.accountId !== acc.id) return true;
                const loc = getImapLocation(e);
                return !(loc && vanishedKeys.has(`${loc.folderKey}#${loc.uid}`));
              });
              return next.length === prev.length ? prev : next;
            });
          }

          if (res.quota) {
            setAccountQuotas((prev) => ({
              ...prev,
              [acc.id]: res.quota!,
            }));
          }

          if (res.serverTotals) {
            setServerFolderTotals((prev) => {
              const next = { ...prev };
              for (const [fKey, totalNum] of Object.entries(res.serverTotals!)) {
                if (typeof totalNum === 'number') {
                  next[`${acc.id}:${fKey}`] = totalNum;
                }
              }
              return next;
            });
          }

          // Servidor → app: pastas apagadas no webmail/celular saem do app, com os e-mails delas
          if (res.success && Array.isArray(res.serverFolderPaths)) {
            const deleted = findFoldersDeletedOnServer(customFoldersRef.current, acc.id, res.serverFolderPaths);
            if (deleted.ids.size > 0) {
              const ids = deleted.ids;
              setCustomFolders((prev) => prev.filter((f) => !ids.has(f.id)));
              setFavoriteFolders((prev) => prev.filter((fav) => !ids.has(fav.folderId)));
              setEmails((prev) => {
                const next = prev.filter((e) => !(e.accountId === acc.id && ids.has(e.folder)));
                return next.length === prev.length ? prev : next;
              });
              setCurrentFolder((cur) => (ids.has(cur) ? 'inbox' : cur));
              const names = customFoldersRef.current.filter((f) => ids.has(f.id)).map((f) => f.name);
              void window.electronAPI?.logImapSync?.(
                `servidor→app ${acc.email}: pasta(s) apagada(s) no servidor removida(s) do app: ${names.join(', ')}`
              );
            } else if (deleted.blocked) {
              void window.electronAPI?.logImapSync?.(
                `servidor→app ${acc.email}: lista de pastas do servidor parece incompleta — nenhuma pasta removida`
              );
            }
          }

          const imapFolderKeyToId = new Map<string, string>();
          if (res.success && Array.isArray(res.customFolders) && res.customFolders.length > 0) {
            const discovered = res.customFolders;
            const pathToId = new Map<string, string>();
            for (const cf of discovered) {
              const existingMatch = customFolders.find(
                (f) =>
                  f.accountId === acc.id &&
                  (f.imapPath === cf.imapPath ||
                    (!f.imapPath && f.name.toLowerCase() === cf.name.toLowerCase()))
              );
              const resolvedId = existingMatch?.id || `imap-${acc.id}-${cf.imapPath}`;
              pathToId.set(cf.imapPath, resolvedId);
              imapFolderKeyToId.set(`imap:${cf.imapPath}`, resolvedId);
            }

            setCustomFolders((prev) => {
              const next = [...prev];
              for (const cf of discovered) {
                const resolvedId = pathToId.get(cf.imapPath)!;
                const parentFolder: MailFolder | undefined = cf.parentSystemFolder
                  ? (cf.parentSystemFolder as MailFolder)
                  : cf.parentImapPath
                  ? pathToId.get(cf.parentImapPath)
                  : undefined;

                const idx = next.findIndex((f) => f.id === resolvedId);
                if (idx >= 0) {
                  next[idx] = {
                    ...next[idx],
                    name: cf.name,
                    imapPath: cf.imapPath,
                    parentFolder: next[idx].parentFolder || parentFolder,
                  };
                } else {
                  next.push({
                    id: resolvedId,
                    name: cf.name,
                    accountId: acc.id,
                    parentFolder,
                    imapPath: cf.imapPath,
                    order: next.filter((f) => f.accountId === acc.id).length,
                    createdAt: new Date().toISOString(),
                  });
                }
              }
              return next;
            });
          }

          if (!res.success && res.error) {
            maybeNotifyGmailRateLimit(acc, res.error, 'sync');
            syncErrors.push(`${acc.email}: ${res.error}`);
          }

          const flagUpdates = (res as any).flagUpdates as
            | Array<{ id: string; isRead: boolean; isStarred: boolean }>
            | undefined;

          if (res.success && ((res.emails && res.emails.length > 0) || (flagUpdates && flagUpdates.length > 0))) {
            const taggedEmails: EmailItem[] = (res.emails || []).map((m) => ({
              ...m,
              id: m.id.startsWith(`${acc.id}-`) ? m.id : `${acc.id}-${m.id}`,
              accountId: acc.id,
              folder: (imapFolderKeyToId.get(m.folder) || m.folder) as MailFolder,
            }));
            totalSynced += taggedEmails.length;
            collectNewArrivals(acc, taggedEmails);

            // Mensagens movidas no servidor pelo app têm id antigo + imapLocation: mapeia a chave do
            // servidor para o id local, para lido/estrela vindos do servidor chegarem nelas também
            const serverKeyToLocalId = new Map<string, string>();
            for (const e of emailsRef.current) {
              if (e.accountId === acc.id && e.imapLocation) {
                serverKeyToLocalId.set(imapServerKey(acc.id, e.imapLocation), e.id);
              }
            }
            const flagMap = new Map<string, { isRead: boolean; isStarred: boolean }>();
            if (flagUpdates) {
              for (const fu of flagUpdates) {
                const fullId = fu.id.startsWith(`${acc.id}-`) ? fu.id : `${acc.id}-${fu.id}`;
                flagMap.set(serverKeyToLocalId.get(fullId) || fullId, { isRead: fu.isRead, isStarred: fu.isStarred });
              }
              // Estado vindo do servidor não deve ser reenviado ao servidor
              imapServerSyncRef.current?.acknowledgeServerFlags(
                Array.from(flagMap, ([id, f]) => ({ id, isRead: f.isRead, isStarred: f.isStarred }))
              );
            }

            setEmails((prevState) => {
              // Cópias importadas (.pst/.mbox) que chegaram agora do servidor: fica a do servidor
              let prev = replaceImportedWithServerCopies(prevState, taggedEmails, acc.id).prev;
              let incomingEmails = taggedEmails;
              // Enviados: a cópia baixada do servidor corresponde ao e-mail que o app já guardou
              // localmente ao enviar (mesmo Message-ID) → vincula em vez de duplicar
              const localSentByMessageId = new Map<string, string>();
              for (const p of prev) {
                if (p.accountId === acc.id && p.folder === 'sent' && p.messageIdHeader && !getImapLocation(p)) {
                  localSentByMessageId.set(p.messageIdHeader.trim(), p.id);
                }
              }
              const linkedSent = new Map<
                string,
                { loc: { folderKey: string; uid: number }; attachments?: EmailItem['attachments']; hasAttachment?: boolean }
              >();
              if (localSentByMessageId.size > 0) {
                incomingEmails = incomingEmails.filter((m) => {
                  const localId = m.messageIdHeader ? localSentByMessageId.get(m.messageIdHeader.trim()) : undefined;
                  const loc = localId ? getImapLocation(m) : null;
                  if (localId && loc) {
                    linkedSent.set(localId, { loc, attachments: m.attachments, hasAttachment: m.hasAttachment });
                    return false;
                  }
                  return true;
                });
              }
              if (linkedSent.size > 0) {
                prev = prev.map((p) => {
                  const entry = linkedSent.get(p.id);
                  if (!entry) return p;
                  const needAttachments =
                    (!p.attachments || p.attachments.length === 0) &&
                    Boolean(entry.attachments && entry.attachments.length > 0);
                  return {
                    ...p,
                    imapLocation: entry.loc,
                    ...(needAttachments ? { attachments: entry.attachments, hasAttachment: true } : {}),
                  };
                });
              }

              const existingIds = new Set(prev.map((p) => p.id));
              const newIncomingMap = new Map(
                incomingEmails
                  .filter((m) => !existingIds.has(m.id) && m.folder === 'inbox')
                  .map((m) => [m.id, m])
              );
              const newOnlyIds = new Set(newIncomingMap.keys());
              const { emails: ruledIncoming } =
                newOnlyIds.size > 0
                  ? applyRulesToEmails(incomingEmails, rulesRef.current, newOnlyIds, customFolders)
                  : { emails: incomingEmails };

              if (newOnlyIds.size > 0) {
                const preRuleBaselines: Array<{
                  id: string;
                  folder: MailFolder;
                  isRead: boolean;
                  isStarred: boolean;
                }> = [];
                for (const ruledItem of ruledIncoming) {
                  const original = newIncomingMap.get(ruledItem.id);
                  if (!original) continue;
                  if (
                    ruledItem.folder !== original.folder ||
                    Boolean(ruledItem.isRead) !== Boolean(original.isRead) ||
                    Boolean(ruledItem.isStarred) !== Boolean(original.isStarred)
                  ) {
                    preRuleBaselines.push({
                      id: original.id,
                      folder: original.folder,
                      isRead: Boolean(original.isRead),
                      isStarred: Boolean(original.isStarred),
                    });
                  }
                }
                if (preRuleBaselines.length > 0) {
                  imapServerSyncRef.current?.seedServerBaselines(preRuleBaselines);
                }
              }

              const incomingMap = new Map(ruledIncoming.map((m) => [m.id, m]));
              const realPrev = prev.filter(
                (p) =>
                  !p.id.startsWith('msg-coworking-') &&
                  !p.id.startsWith('msg-marco-') &&
                  !p.id.startsWith('msg-anectta-')
              );
              let flagsChanged = false;
              const updated = realPrev
                .filter((p) => !incomingMap.has(p.id))
                .map((p) => {
                  const fu = flagMap.get(p.id);
                  if (fu && (p.isRead !== fu.isRead || Boolean(p.isStarred) !== fu.isStarred)) {
                    flagsChanged = true;
                    return { ...p, isRead: fu.isRead, isStarred: fu.isStarred };
                  }
                  return p;
                });

              if (ruledIncoming.length === 0 && !flagsChanged && realPrev.length === prev.length) {
                return linkedSent.size > 0 ? backfillMissingSentAttachments(prev).emails : prevState;
              }

              const combined = [...ruledIncoming, ...updated];
              combined.sort((a, b) => getEmailTimestampMs(b) - getEmailTimestampMs(a));
              return backfillMissingSentAttachments(combined).emails;
            });
          }
        } else if (window.electronAPI?.fetchRealInbox) {
          const accPop3Prefix = `${acc.id}-`;
          const knownPop3Ids = [
            ...emailsRef.current
              .filter((e) => e.accountId === acc.id && e.id.includes('pop3-'))
              .map((e) => e.id),
            // Excluídos definitivamente no app não voltam
            ...loadDeletedEmailIds().filter((id) => id.startsWith(accPop3Prefix) && id.includes('pop3-')),
          ].map((id) => (id.startsWith(accPop3Prefix) ? id.slice(accPop3Prefix.length) : id));

          const res = await window.electronAPI.fetchRealInbox({
            protocol: protocol as any,
            host: host,
            port: incoming.port || 995,
            secure: incoming.security !== 'none',
            user: user,
            pass: password,
            accessToken,
            leaveOnServer: incoming.leaveOnServer ?? true,
            knownPop3Ids,
            pop3BatchLimit: 200,
          });

          if (typeof res.serverTotal === 'number') {
            setServerFolderTotals((prev) => ({
              ...prev,
              [`${acc.id}:inbox`]: res.serverTotal!,
            }));
          }

          if (res.quota) {
            setAccountQuotas((prev) => ({
              ...prev,
              [acc.id]: res.quota!,
            }));
          }

          if (!res.success && res.error) {
            maybeNotifyGmailRateLimit(acc, res.error, 'sync');
            syncErrors.push(`${acc.email}: ${res.error}`);
          }

          if (res.success && res.emails && res.emails.length > 0) {
            const receivedPop3: EmailItem[] = res.emails.map((m) => ({
              ...m,
              id: m.id.startsWith(`${acc.id}-`) ? m.id : `${acc.id}-${m.id}`,
              accountId: acc.id,
            }));
            // Mensagens que já vieram de um arquivo importado (.pst/.mbox): não duplicar e não
            // baixar de novo nas próximas vezes
            const pop3Reconciled = dropPop3AlreadyImported(receivedPop3, emailsRef.current, acc.id);
            if (pop3Reconciled.dropped.length > 0) {
              rememberDeletedEmailIds(pop3Reconciled.dropped.map((m) => m.id));
            }
            const taggedEmails = pop3Reconciled.kept;
            totalSynced += taggedEmails.length;
            collectNewArrivals(acc, taggedEmails);

            setEmails((prev) => {
              const existingIds = new Set(prev.map((p) => p.id));
              const newOnlyIds = new Set(
                taggedEmails
                  .filter((m) => !existingIds.has(m.id) && m.folder === 'inbox')
                  .map((m) => m.id)
              );
              const { emails: ruledIncoming } =
                newOnlyIds.size > 0
                  ? applyRulesToEmails(taggedEmails, rulesRef.current, newOnlyIds, customFolders)
                  : { emails: taggedEmails };

              const incomingIds = new Set(ruledIncoming.map((m) => m.id));
              const realPrev = prev.filter(
                (p) =>
                  !p.id.startsWith('msg-coworking-') &&
                  !p.id.startsWith('msg-marco-') &&
                  !p.id.startsWith('msg-anectta-')
              );
              // O POP3 só devolve as mensagens NOVAS: as que o app já tem continuam (inclusive na Entrada)
              const keepOthers = realPrev.filter((p) => !incomingIds.has(p.id));
              const combined = [...ruledIncoming, ...keepOthers];
              combined.sort((a, b) => getEmailTimestampMs(b) - getEmailTimestampMs(a));
              return backfillMissingSentAttachments(combined).emails;
            });
          }
        }
      }

      if (!hideFeedback) {
        if (syncErrors.length > 0 && totalSynced === 0) {
          showToast(`Aviso na sincronização: ${syncErrors[0]}`);
        } else if (syncedAccounts === 0) {
          showToast('Nenhuma conta configurada com credenciais de recebimento.');
        } else if (totalSynced > 0) {
          showToast(`✓ Sincronização concluída! ${totalSynced} mensagens atualizadas nas contas.`);
        } else {
          showToast('✓ Sincronização concluída.');
        }
      }
    } catch (err: any) {
      if (!hideFeedback) showToast(`Aviso: ${err.message || 'Verifique as credenciais do servidor'}`);
    } finally {
      syncInFlightRef.current = false;
      syncInFlightSilentRef.current = false;
      syncInFlightBackgroundRef.current = false;
      syncPromiseRef.current = null;
      if (!hideFeedback && !syncManualRequestedRef.current) {
        setIsSyncing(false);
      }
      if (needsCatchUpFollowUp) {
        setTimeout(() => {
          void handleSyncAllRef.current({ background: true });
        }, 3000);
      }
      // Baixa tudo o que ainda falta (todas as pastas). Retoma também após um Cancelar.
      // Pequena espera para as pastas descobertas nesta sincronização já estarem no estado.
      setTimeout(() => startBackfillRef.current(), 1500);
      // Aviso de novo e-mail (depois das regras e do filtro de spam do app terem rodado)
      if (newArrivals.length > 0) {
        setTimeout(() => notifyNewMailRef.current(newArrivals), 800);
      }
    }
    })();

    syncPromiseRef.current = run;
    return run;
  }, [settings.accounts, currentAccount, rules]);

  const handleSaveRules = (nextRules: MailRule[]) => {
    rulesRef.current = nextRules;
    setRules(nextRules);
    saveMailRules(nextRules);
    showToast('✓ Regras automáticas salvas!');
  };

  const handleRunRulesNow = async (
    rulesOverride?: MailRule[],
    options?: {
      ruleIds?: string[];
      folderScope?: 'inbox' | 'all_non_trash';
      skipConfirm?: boolean;
    }
  ) => {
    const baseRules = Array.isArray(rulesOverride) ? rulesOverride : rulesRef.current;
    const selectedRuleIdSet =
      options?.ruleIds && options.ruleIds.length > 0 ? new Set(options.ruleIds) : null;
    const effectiveRules = selectedRuleIdSet
      ? baseRules
          .filter((r) => selectedRuleIdSet.has(r.id))
          .map((r) => ({ ...r, enabled: true }))
      : baseRules;

    const activeRules = effectiveRules.filter((r) => r.enabled);
    if (activeRules.length === 0) {
      showToast('Nenhuma regra ativa selecionada.');
      return;
    }

    const conf = {
      ...DEFAULT_CONFIRMATION_SETTINGS,
      ...(settings.notifications?.confirmations || {}),
    };
    if (!options?.skipConfirm && conf.askBeforeApplyRuleOnMessages) {
      if (!window.confirm('Deseja aplicar as regras selecionadas agora?')) {
        return;
      }
    }

    const currentEmails = emailsRef.current;
    const hasExplicitFolderRule = activeRules.some((r) =>
      (r.conditions || []).some((c) => c.field === 'folder')
    );
    const scope = options?.folderScope || (hasExplicitFolderRule ? 'all_non_trash' : 'inbox');
    const targetIds = new Set(
      currentEmails
        .filter((e) =>
          scope === 'all_non_trash'
            ? e.folder !== 'drafts' && e.folder !== 'outbox' && e.folder !== 'trash'
            : e.folder === 'inbox'
        )
        .map((e) => e.id)
    );
    if (targetIds.size === 0) {
      showToast('Nenhuma mensagem para processar no escopo escolhido.');
      return;
    }

    // Regras que olham o texto do e-mail precisam do conteúdo, que pode estar só no banco
    const needBody = currentEmails.filter((e) => targetIds.has(e.id) && isBodyStripped(e)).map((e) => e.id);
    const loadedBodies: Record<string, { body?: string; bodyHtml?: string }> = {};
    if (needBody.length > 0 && window.electronAPI?.storeGetBodies) {
      showToast(`Preparando ${needBody.length} mensagem(ns) para as regras...`);
      for (let i = 0; i < needBody.length; i += 500) {
        try {
          Object.assign(loadedBodies, await window.electronAPI.storeGetBodies(needBody.slice(i, i + 500)));
        } catch {}
      }
    }
    const originals = new Map(currentEmails.map((e) => [e.id, e]));
    const hydratedById = new Map<string, EmailItem>();
    const input = currentEmails.map((e) => {
      const b = loadedBodies[e.id];
      if (!b) return e;
      const h = { ...e, body: b.body ?? '', bodyHtml: b.bodyHtml } as EmailItem;
      hydratedById.set(e.id, h);
      return h;
    });
    const { emails: ruled, affectedCount } = applyRulesToEmails(
      input,
      effectiveRules,
      targetIds,
      customFolders
    );
    // Devolve à memória só os resumos (o conteúdo continua no banco)
    const nextEmails = ruled.map((r) => {
      const h = hydratedById.get(r.id);
      if (!h) {
        if (r.id.includes('-copy-') && !originals.has(r.id) && r.bodyStored) {
          return { ...r, body: '', bodyHtml: undefined };
        }
        return r;
      }
      const orig = originals.get(r.id);
      if (r === h) return orig || r;
      return {
        ...r,
        body: orig?.body ?? '',
        bodyHtml: orig?.bodyHtml,
        bodyStored: orig?.bodyStored ?? r.bodyStored,
      };
    });
    setEmails(nextEmails);
    if (affectedCount > 0) {
      showToast(`✓ Regras aplicadas em ${affectedCount} mensagem(ns)!`);
    } else {
      showToast('Nenhuma mensagem correspondeu às regras ativas.');
    }
  };

  // Sincronização automática silenciosa na inicialização (aproveita o tempo da tela de abertura)
  useEffect(() => {
    const incoming = currentAccount.incomingServer;
    const hasCredentials = Boolean(
      incoming?.host &&
      (incoming?.password || currentAccount.password || currentAccount.oauthAccessToken)
    );

    if (hasCredentials && (incoming?.checkOnStartup ?? true)) {
      const timer = setTimeout(async () => {
        await handleSyncAll({ silent: true, background: true }); // rápido: só Caixa de Entrada, invisível
        void handleSyncAll({ silent: false, background: true }); // completo: todas as pastas em segundo plano
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [currentAccount.id, handleSyncAll]);

  // Verificação periódica automática de novos e-mails.
  // Respeita o intervalo configurado na conta (em minutos, entre 1 e 120).
  useEffect(() => {
    const configured = Number(currentAccount.incomingServer?.checkEveryMinutes);
    const minutes = Number.isFinite(configured) && configured > 0 ? Math.min(configured, 120) : 1;
    const intervalMs = Math.max(1, minutes) * 60 * 1000;

    const hasCreds = () => {
      const all =
        settings.accounts && settings.accounts.length > 0 ? settings.accounts : [currentAccount];
      return all.some((acc) => {
        if (acc.archiveOnly) return false;
        const incoming = acc.incomingServer;
        return Boolean(incoming?.host && (incoming?.password || acc.password || acc.oauthAccessToken || incoming?.username));
      });
    };

    // A cada verificação: sincronização rápida (só Caixa de Entrada). A cada 15 minutos, uma
    // sincronização completa em segundo plano (todas as pastas e a lista de pastas do servidor),
    // para que pastas apagadas/criadas e mudanças em outras pastas cheguem sem clicar.
    const interval = setInterval(() => {
      if (!hasCreds()) return;
      if (Date.now() - lastFullSyncAtRef.current >= FULL_SYNC_EVERY_MS) {
        handleSyncAll({ background: true });
      } else {
        handleSyncAll({ silent: true });
      }
    }, intervalMs);

    // Sincroniza ao voltar o foco para a janela (throttle de 15s)
    const onFocus = () => {
      const now = Date.now();
      if (now - lastFocusSyncRef.current < 15000) return;
      lastFocusSyncRef.current = now;
      if (hasCreds()) handleSyncAll({ silent: true });
    };
    window.addEventListener('focus', onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [currentAccount.id, currentAccount.incomingServer?.checkEveryMinutes, handleSyncAll]);
  // IMAP IDLE (push): o servidor avisa na hora quando chega mensagem nova.
  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.startImapIdle || !api?.onNewMail) return;
    let cancelled = false;

    const startAll = async () => {
      // Encerra conexões IDLE anteriores para garantir que contas arquivadas/excluídas parem na hora
      await api.stopImapIdleAll?.().catch(() => {});
      if (cancelled) return;
      const allAccounts =
        settings.accounts && settings.accounts.length > 0 ? settings.accounts : [currentAccount];
      for (const acc of allAccounts) {
        if (acc.archiveOnly) continue;
        const incoming = acc.incomingServer;
        if ((incoming?.protocol || 'imap').toLowerCase() !== 'imap' || !incoming?.host) continue;
        const password = incoming.password || acc.password || '';
        const user = incoming.username || acc.email;
        try {
          const accessToken = await ensureFreshAccessToken(acc);
          if (cancelled || !user || !(password || accessToken)) continue;
          await api.startImapIdle({
            protocol: 'imap',
            host: incoming.host,
            port: incoming.port || 993,
            secure: incoming.security !== 'none',
            user,
            pass: password,
            accessToken,
          });
        } catch {
          // falha silenciosa: o polling de 60s continua como fallback
        }
      }
    };
    void startAll();
    // Reforça periodicamente (renova token OAuth e reativa conexões caídas)
    const renew = setInterval(() => void startAll(), 10 * 60 * 1000);

    let debounce: ReturnType<typeof setTimeout> | null = null;
    const off = api.onNewMail(() => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => handleSyncAll({ silent: true }), 1000);
    });

    return () => {
      cancelled = true;
      clearInterval(renew);
      if (debounce) clearTimeout(debounce);
      off?.();
    };
  }, [settings.accounts, currentAccount.id, handleSyncAll]);
  // Save settings handler (salva e dispara sincronização imediata)
  const handleSaveSettings = (newSettings: AppSettings) => {
    const prevAccounts = settings.accounts || [];
    const nextAccounts = newSettings.accounts || [];
    const removedAccounts = findRemovedAccounts(prevAccounts, nextAccounts);
    const newlyArchived = nextAccounts.some(
      (next) => next.archiveOnly && !prevAccounts.find((p) => p.id === next.id)?.archiveOnly
    );
    setSettings(newSettings);
    persistSettings(newSettings);

    if (removedAccounts.length > 0 || newlyArchived) {
      void window.electronAPI?.stopImapIdleAll?.().catch(() => {});
      mailBackfill.cancel();
    }

    if (removedAccounts.length > 0) {
      const removedAccIds = new Set(removedAccounts.map((a) => a.id));
      const { removedEmailIds } = collectEmailsForRemovedAccounts(emailsRef.current, removedAccIds);
      if (removedEmailIds.length > 0) {
        const removedEmailIdSet = new Set(removedEmailIds);
        setEmails((prev) => prev.filter((e) => !e.accountId || !removedAccIds.has(e.accountId)));
        // Não adiciona em deletedEmailIds para que, se a conta voltar a ser conectada depois, sincronize normalmente
        for (let i = 0; i < removedEmailIds.length; i += 500) {
          void window.electronAPI?.storeRemoveEmails?.(removedEmailIds.slice(i, i + 500));
        }
        setSelectedEmailId((prev) => (prev && removedEmailIdSet.has(prev) ? null : prev));
        setOpenEmailTabIds((prev) => prev.filter((id) => !removedEmailIdSet.has(id)));
        setActiveTabEmailId((prev) => (prev && removedEmailIdSet.has(prev) ? null : prev));
        setReaderModalEmailId((prev) => (prev && removedEmailIdSet.has(prev) ? null : prev));
      }
      setCustomFolders((prev) => prev.filter((f) => !removedAccIds.has(f.accountId)));
      scheduledEmailsRef.current = scheduledEmailsRef.current.filter(
        (s) => !s.payload.fromAccountId || !removedAccIds.has(s.payload.fromAccountId)
      );
      setScheduledEmails((prev) =>
        prev.filter((s) => !s.payload.fromAccountId || !removedAccIds.has(s.payload.fromAccountId))
      );
      setOfflineOutboxQueue((prev) =>
        prev.filter((q) => !q.payload.fromAccountId || !removedAccIds.has(q.payload.fromAccountId))
      );
      const remainingEmailsLower = new Set(
        (newSettings.accounts || []).map((a) => (a.email || '').trim().toLowerCase()).filter(Boolean)
      );
      for (const acc of removedAccounts) {
        const addr = (acc.email || '').trim().toLowerCase();
        if (addr && !remainingEmailsLower.has(addr)) {
          void window.electronAPI?.astroClearLearning?.(acc.email);
        }
      }
    }

    showToast('Configurações salvas! Sincronizando com o servidor...');
    setTimeout(() => {
      handleSyncAll();
    }, 300);
  };

  /**
   * Importação de outro programa (.pst/.mbox/.eml) em SEGUNDO PLANO: cada lote gravado entra na
   * conta na hora, já nas pastas do arquivo (criadas conforme aparecem; pasta de mesmo nome é
   * reaproveitada). O conteúdo já foi gravado no banco pelo processo principal.
   */
  const importFolderMapsRef = useRef(new Map<string, Map<string, string>>());
  const handleImportBatch = useCallback((job: MailImportJob, batch: MailImportBatch) => {
    let idMap = importFolderMapsRef.current.get(job.jobId);
    if (!idMap) {
      idMap = new Map<string, string>();
      importFolderMapsRef.current.set(job.jobId, idMap);
    }
    const accountFolders = customFoldersRef.current.filter((f) => f.accountId === job.accountId);
    const created = mapImportedFolders(batch.folders || [], job.accountId, accountFolders, idMap);
    if (created.length > 0) setCustomFolders((prev) => [...prev, ...created]);
    const incoming = (batch.emails || []) as EmailItem[];
    if (incoming.length === 0) return;
    const folderMap = idMap;
    // O que a conta já tinha (mesmo Message-ID) não entra; o processo principal já gravou no banco, então sai de lá
    const { skippedIds } = mergeImportedBatch(emailsRef.current, incoming, job.accountId, folderMap);
    if (skippedIds.length > 0) void window.electronAPI?.storeRemoveEmails?.(skippedIds);
    setEmails((prev) => mergeImportedBatch(prev, incoming, job.accountId, folderMap).next);
  }, []);

  const handleImportDone = useCallback((job: MailImportJob, result: MailImportResult) => {
    importFolderMapsRef.current.delete(job.jobId);
    const who = job.accountEmail;
    if (result.canceled) {
      showToast(
        `Importação cancelada: ${result.count} e-mail(s) já estão em ${who}. Para continuar, importe o mesmo arquivo de novo — nada é duplicado.`
      );
    } else if (result.count === 0 && !result.success) {
      showToast(`Não foi possível importar para ${who}: ${result.error || 'nenhum e-mail encontrado no arquivo escolhido.'}`);
    } else if (result.error) {
      showToast(`Importação interrompida: ${result.count} e-mail(s) importados para ${who} — ${result.error}`);
    } else {
      showToast(
        `✓ Importação concluída: ${result.count} e-mail(s) para ${who}` +
          (result.duplicates > 0 ? ` (${result.duplicates} repetido(s) ignorado(s))` : '') +
          (result.failed > 0 ? ` · ${result.failed} item(ns) ilegível(eis) pulado(s)` : '')
      );
    }
    // A conta volta a receber e-mails: sincroniza agora
    setTimeout(() => void handleSyncAllRef.current({ background: true }), 800);
  }, []);

  const backgroundImport = useBackgroundMailImport({
    importingAccountIdsRef,
    getKnownMessageIds: (accountId) =>
      emailsRef.current
        .filter((e) => e.accountId === accountId && e.messageIdHeader)
        .map((e) => e.messageIdHeader as string),
    onBatch: handleImportBatch,
    onDone: handleImportDone,
  });

  const handleAccountConnectedFromWizard = (newAccount: AccountSettings) => {
    const existingAccounts = settings.accounts && settings.accounts.length > 0 ? [...settings.accounts] : [];
    const updatedAccounts = mergeWizardConnectedAccount(existingAccounts, newAccount);
    const updatedSettings: AppSettings = {
      ...settings,
      accounts: updatedAccounts,
      activeAccountId: newAccount.id,
      account: newAccount,
    };
    handleSaveSettings(updatedSettings);
    localStorage.setItem('anectta_first_run_done', 'true');
    localStorage.setItem('anectta_setup_completed', 'true');
    window.electronAPI?.setSetupCompleted?.();
    setIsFirstRunSetup(false);
    setIsSetupWizardOpen(false);
    setSelectedEmailId(null);
    setSearchQuery('');
    showToast(
      importingAccountIdsRef.current.has(newAccount.id)
        ? `✓ Conta ${newAccount.email} conectada. A importação continua em segundo plano — os e-mails vão aparecendo na conta.`
        : `✓ Conta ${newAccount.email} conectada com sucesso!`
    );
    soundService.play('send');
  };

  const handleCloseWizard = () => {
    localStorage.setItem('anectta_first_run_done', 'true');
    localStorage.setItem('anectta_setup_completed', 'true');
    window.electronAPI?.setSetupCompleted?.();
    setIsFirstRunSetup(false);
    setIsSetupWizardOpen(false);
    showToast('Pronto! O aplicativo abrirá sempre na Caixa de Entrada.');
  };

  // Switch active account com sincronização estrita de e-mails selecionados
  const handleSelectAccount = (accountId: string) => {
    if (accountId === '__unified__') {
      const updatedSettings: AppSettings = {
        ...settings,
        activeAccountId: '__unified__',
      };
      setSettings(updatedSettings);
      persistSettings(updatedSettings);
      const available = activeAccountEmailsRef.current.filter((e) => e.folder === currentFolder);
      setSelectedEmailId(available.length > 0 ? available[0].id : null);
      setSearchQuery('');
      showToast('Caixa Unificada: exibindo mensagens de todas as contas');
      return;
    }

    const acc = settings.accounts.find((a) => a.id === accountId);
    if (!acc) return;
    const updatedSettings: AppSettings = {
      ...settings,
      activeAccountId: accountId,
      account: acc,
    };
    setSettings(updatedSettings);
    persistSettings(updatedSettings);
    const available = emails.filter((e) => e.folder === currentFolder && isEmailForAccount(e, acc));
    setSelectedEmailId(available.length > 0 ? available[0].id : null);
    setSearchQuery('');
    showToast(
      acc.archiveOnly
        ? `Conta Arquivo (somente consulta): ${acc.email}`
        : `Conta ativa: ${acc.email} (${(acc.incomingServer.protocol || 'imap').toUpperCase()})`
    );
  };

  // Menu da pasta: não lidos, total de itens ou visualização padrão (null) — por conta e pasta
  const handleSetFolderCountChoice = useCallback((accountId: string, folderId: string, choice: 'unread' | 'total' | null) => {
    setSettings((prev) => {
      const overrides = { ...(prev.appearance?.folderCountOverrides ?? {}) };
      const key = `${accountId}:${folderId}`;
      if (choice) overrides[key] = choice;
      else delete overrides[key];
      const updated: AppSettings = {
        ...prev,
        appearance: {
          ...prev.appearance,
          folderCountOverrides: overrides,
        },
      };
      persistSettings(updated);
      return updated;
    });
  }, []);

  // Reordena a posição das contas quando o usuário clica, segura e arrasta com o mouse
  const handleReorderAccounts = useCallback((reorderedAccounts: AccountSettings[]) => {
    setSettings((prev) => {
      const updated: AppSettings = {
        ...prev,
        accounts: reorderedAccounts,
      };
      persistSettings(updated);
      return updated;
    });
  }, []);

  // Unread counters for active account
  const unreadCounts = useMemo(() => {
    const counts: Record<string, number> = {
      inbox: 0,
      sent: 0,
      drafts: 0,
      archive: 0,
      snooze: 0,
      trash: 0,
      junk: 0,
      outbox: 0,
      search_folders: 0,
    };
    emails.forEach((email) => {
      if (isEmailForAccount(email, currentAccount) && !email.isRead && counts[email.folder] !== undefined) {
        counts[email.folder] += 1;
      }
    });
    return counts;
  }, [emails, currentAccount, isEmailForAccount]);

  // Total counters per folder for active account
  const folderTotalCounts = useMemo(() => {
    const counts: Record<string, number> = {
      inbox: 0,
      sent: 0,
      drafts: 0,
      archive: 0,
      snooze: 0,
      trash: 0,
      junk: 0,
      outbox: 0,
      search_folders: 0,
    };
    emails.forEach((email) => {
      if (isEmailForAccount(email, currentAccount) && counts[email.folder] !== undefined) {
        counts[email.folder] += 1;
      }
    });
    return counts;
  }, [emails, currentAccount, isEmailForAccount]);

  const isUnifiedView = settings.activeAccountId === '__unified__';


  // Dashboard Comercial: conversas marcadas à mão como pedido fechado (ganho)
  const [wonIds, setWonIds] = useState<Set<string>>(() => loadWonIds());
  const handleToggleWon = useCallback((id: string) => {
    setWonIds((prev) => {
      const next = new Set(prev);
      const won = !next.has(id);
      if (won) next.add(id);
      else next.delete(id);
      saveWonIds(next);
      showToast(
        won
          ? '✓ Marcado como pedido fechado: a conversa conta como ganho no Dashboard Comercial.'
          : 'Pedido fechado desmarcado.'
      );
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ===== Dashboard de equipe: envio das métricas para a pasta compartilhada da rede local =====
  const [netSyncState, setNetSyncState] = useState<NetSyncState | null>(null);
  useEffect(() => {
    const refresh = () => {
      void window.electronAPI?.netSyncGet?.().then((s) => s && setNetSyncState(s));
    };
    refresh();
    window.addEventListener('allomail:netsync-changed', refresh);
    return () => window.removeEventListener('allomail:netsync-changed', refresh);
  }, []);
  const dashboardNetSync = useMemo(
    () =>
      netSyncState
        ? {
            enabled: netSyncState.config.enabled,
            profile: netSyncState.config.profile,
            operatorName: netSyncState.config.operatorName,
            operatorEmail: netSyncState.config.operatorEmail,
            host: netSyncState.config.host,
            uncPath: netSyncState.config.uncPath,
            lastWriteAt: netSyncState.status.lastWriteAt,
            lastWriteOk: netSyncState.status.lastWriteOk,
            lastError: netSyncState.status.lastError,
          }
        : null,
    [netSyncState]
  );
  const netSyncConfigRef = useRef<NetSyncState['config'] | null>(null);
  netSyncConfigRef.current = netSyncState?.config || null;
  const exportMetricsRef = useRef<() => Promise<void>>(async () => {});
  exportMetricsRef.current = async () => {
    const cfg = netSyncConfigRef.current;
    const api = window.electronAPI;
    if (!cfg?.enabled || !cfg.uncPath || !api?.netSyncPush) return;
    const now = Date.now();
    const accs = settings.accounts.length > 0 ? settings.accounts : [currentAccount];
    const savedBoxes = loadCommercialAccounts();
    const detectedBoxes = detectCommercialAccounts(accs);
    const boxes = savedBoxes ?? (detectedBoxes.length > 0 ? detectedBoxes : accs.map((a) => a.id));
    const local = computeLocalModels({
      emails: activeAccountEmailsRef.current,
      tasks,
      accounts: accs,
      defaultAccountId: astroDefaultAccountId,
      now,
      ranges: [7, 30, 0],
      businessHours: loadBusinessHours(),
      leftInboxAt: loadLeftInboxAt(),
      wonIds,
      commercialAccountIds: new Set(boxes),
      speedTargetMs: loadNumber('anectta_dashboard_speed_target_min', [15, 30, 60, 120, 240], 15) * 60_000,
      sentHereIds: loadSentHere(),
      upcomingEvents: upcomingEventsCount(now),
      operator: { name: cfg.operatorName, email: cfg.operatorEmail, slug: slugify(cfg.operatorName), host: cfg.host },
      withIds: false,
    });
    const snapshot = buildSnapshot(local, { profile: cfg.profile, now });
    const status = await api.netSyncPush(JSON.stringify(snapshot));
    if (status) setNetSyncState((s) => (s ? { ...s, status } : s));
  };
  useEffect(() => {
    const cfg = netSyncState?.config;
    if (!cfg?.enabled || !cfg.uncPath) return;
    const first = window.setTimeout(() => void exportMetricsRef.current().catch(() => {}), 30_000);
    const every = window.setInterval(
      () => void exportMetricsRef.current().catch(() => {}),
      Math.max(1, cfg.intervalMinutes || 5) * 60_000
    );
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [netSyncState?.config.enabled, netSyncState?.config.uncPath, netSyncState?.config.intervalMinutes]);

  // Dashboard (backlog por conversa): registra quando cada e-mail sai da Caixa de Entrada
  const inboxFolderSnapshotRef = useRef<Map<string, MailFolder> | null>(null);
  useEffect(() => {
    const prev = inboxFolderSnapshotRef.current;
    const next = new Map<string, MailFolder>();
    let left: Record<string, number> | null = null;
    const now = Date.now();
    for (const e of emails) {
      next.set(e.id, e.folder);
      if (prev && prev.get(e.id) === 'inbox' && e.folder !== 'inbox' && e.folder !== 'snooze') {
        left = left || loadLeftInboxAt();
        if (!left[e.id]) left[e.id] = now;
      }
    }
    inboxFolderSnapshotRef.current = next;
    if (left) saveLeftInboxAt(left);
  }, [emails]);

  // Dashboard → "clique para agir": a lista mostra só estes e-mails enquanto a pasta, a conta e a
  // busca forem as mesmas de quando o filtro foi aberto (trocar qualquer uma delas desfaz o filtro).
  const [dashboardFocus, setDashboardFocus] = useState<{
    label: string;
    ids: string[];
    folder: MailFolder;
    accountId: string;
  } | null>(null);
  const activeDashboardFocus =
    dashboardFocus &&
    dashboardFocus.folder === currentFolder &&
    dashboardFocus.accountId === settings.activeAccountId &&
    !searchQuery.trim()
      ? dashboardFocus
      : null;

  // Emails na pasta selecionada ou na busca estritamente restrita à conta marcada (ou unificada)
  const currentFolderEmails = useMemo(() => {
    if (activeDashboardFocus) {
      const idSet = new Set(activeDashboardFocus.ids);
      return emails
        .filter((e) => idSet.has(e.id))
        .sort((a, b) => getEmailTimestampMs(b) - getEmailTimestampMs(a));
    }
    const accountEmails = isUnifiedView
      ? activeAccountEmails
      : emails.filter((item) => isEmailForAccount(item, currentAccount));
    const target = searchQuery.trim()
      ? accountEmails
      : accountEmails.filter((item) => isEmailInCurrentView(item));

    // Ordenação estrita: mais recentes primeiro (hora do dia decrescente)
    return [...target].sort((a, b) => getEmailTimestampMs(b) - getEmailTimestampMs(a));
  }, [emails, activeAccountEmails, currentFolder, currentAccount, isEmailForAccount, searchQuery, isUnifiedView, isEmailInCurrentView, activeDashboardFocus]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'anectta_download_external_avatars',
        String(settings.security.downloadExternalAvatars ?? true)
      );
    } catch {}
  }, [settings.security.downloadExternalAvatars]);

  const handleQuickPrivacyChange = useCallback(
    (
      key: 'blockExternalImages' | 'blockTrackingPixels' | 'blockBlockedSenders',
      value: boolean
    ) => {
      soundService.play('click');
      setSettings((prev) => {
        const updated: AppSettings = {
          ...prev,
          security: {
            ...prev.security,
            [key]: value,
          },
        };
        persistSettings(updated);
        return updated;
      });
      const labelMap: Record<typeof key, string> = {
        blockExternalImages: 'Bloqueio de imagens remotas',
        blockTrackingPixels: 'Bloqueio de pixels de rastreamento',
        blockBlockedSenders: 'Bloqueio de remetentes',
      };
      showToast(`🛡️ ${labelMap[key]}: ${value ? 'Ativado' : 'Desativado'}`);
    },
    []
  );

  // Automaticamente move para o Lixo eletrônico mensagens de remetentes bloqueados (ligado por padrão)
  useEffect(() => {
    if (!(settings.security.blockBlockedSenders ?? true)) return;
    const blocked = (settings.security.blockedSenders || []).map((b) => b.trim().toLowerCase()).filter(Boolean);
    if (blocked.length === 0) return;

    setEmails((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.folder === 'junk' || item.folder === 'trash' || isOutgoingMailFolder(item.folder)) {
          return item;
        }
        const sender = (item.senderEmail || '').trim().toLowerCase();
        if (!sender || senderInList(sender, settings.security.trustedSenders)) return item;
        const isBlocked = blocked.some((rule) =>
          rule.startsWith('@') ? sender.endsWith(rule) : sender === rule
        );
        if (isBlocked) {
          changed = true;
          return { ...item, folder: 'junk' as MailFolder };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, [settings.security.blockBlockedSenders, settings.security.blockedSenders, settings.security.trustedSenders, emails]);

  // Active email (estritamente pertencente à conta ativa ou unificada)
  const selectedEmail = useMemo(() => {
    if (!selectedEmailId) return null;
    const item = emails.find((e) => e.id === selectedEmailId);
    if (item && (isUnifiedView || isEmailForAccount(item, currentAccount))) {
      return item;
    }
    return null;
  }, [emails, selectedEmailId, currentAccount, isEmailForAccount, isUnifiedView]);

  const openEmailTabs = useMemo(
    () =>
      openEmailTabIds
        .map((id) => emails.find((e) => e.id === id))
        .filter((e): e is EmailItem => Boolean(e)),
    [openEmailTabIds, emails]
  );

  const displayedEmail = useMemo(() => {
    if (activeTabEmailId) {
      const tabEmail = emails.find((e) => e.id === activeTabEmailId);
      if (tabEmail) return tabEmail;
    }
    return selectedEmail;
  }, [activeTabEmailId, emails, selectedEmail]);

  const accountScopeEmails = useMemo(
    () =>
      isUnifiedView
        ? activeAccountEmails
        : emails.filter((e) => isEmailForAccount(e, currentAccount)),
    [isUnifiedView, activeAccountEmails, emails, currentAccount]
  );

  // Tela de leitura: e-mail e conversa com o conteúdo carregado do banco (só o que está aberto)
  const displayedThreadMessages = useMemo(
    () =>
      groupByThread && displayedEmail
        ? getThreadMessagesForEmail(displayedEmail, emails, threadScope)
        : undefined,
    [groupByThread, displayedEmail, emails, threadScope]
  );
  const hydratedReader = useHydratedEmails([displayedEmail, ...(displayedThreadMessages || [])]);
  const readerEmail = (hydratedReader[0] ?? null) as EmailItem | null;
  const readerThreadMessages = displayedThreadMessages
    ? (hydratedReader.slice(1) as EmailItem[])
    : undefined;

  // Janela flutuante de leitura: hidratada de forma independente da lista/aba principal
  const readerModalBaseEmail = useMemo(
    () => (readerModalEmailId ? emails.find((e) => e.id === readerModalEmailId) || null : null),
    [readerModalEmailId, emails]
  );
  const readerModalRawThread = useMemo(
    () =>
      groupByThread && readerModalBaseEmail
        ? getThreadMessagesForEmail(readerModalBaseEmail, emails, threadScope)
        : undefined,
    [groupByThread, readerModalBaseEmail, emails, threadScope]
  );
  const hydratedModalReader = useHydratedEmails([readerModalBaseEmail, ...(readerModalRawThread || [])]);
  const modalReaderEmail = (hydratedModalReader[0] ?? null) as EmailItem | null;
  const modalReaderThreadMessages = readerModalRawThread
    ? (hydratedModalReader.slice(1) as EmailItem[])
    : undefined;

  /**
   * Abrir um e-mail marca como lido ele e, com conversas agrupadas, todas as mensagens da
   * conversa mostradas no painel de leitura — senão a linha da conversa continuava "não lida"
   * por causa das mensagens anteriores.
   */
  const markOpenedAsRead = useCallback(
    (id: string) => {
      setEmails((prev) => {
        const target = prev.find((e) => e.id === id);
        if (!target) return prev;
        const ids = new Set<string>([id]);
        if (groupByThread) {
          for (const m of getThreadMessagesForEmail(target, prev, threadScope)) ids.add(m.id);
        }
        let changed = false;
        const next = prev.map((e) => {
          if (!ids.has(e.id) || e.isRead) return e;
          changed = true;
          return { ...e, isRead: true };
        });
        return changed ? next : prev;
      });
    },
    [groupByThread, threadScope]
  );

  const handleOpenEmailInTab = useCallback(
    (emailId: string) => {
      if (!emailId) return;
      markOpenedAsRead(emailId);
      setOpenEmailTabIds((prev) => {
        if (prev.includes(emailId)) return prev;
        const next = [...prev, emailId];
        if (next.length > 12) {
          return next.slice(next.length - 12);
        }
        return next;
      });
      setActiveTabEmailId(emailId);
      if (emailLayoutMode === 'fullscreen') {
        setIsFullscreenReading(true);
      }
    },
    [emailLayoutMode, markOpenedAsRead]
  );

  const handleCloseEmailTab = useCallback(
    (emailId: string) => {
      setOpenEmailTabIds((prev) => {
        const idx = prev.indexOf(emailId);
        const next = prev.filter((id) => id !== emailId);
        if (activeTabEmailId === emailId) {
          const fallback = next[Math.min(idx, next.length - 1)] ?? null;
          setActiveTabEmailId(fallback);
        }
        return next;
      });
    },
    [activeTabEmailId]
  );

  const handleCloseAllEmailTabs = useCallback(() => {
    setOpenEmailTabIds([]);
    setActiveTabEmailId(null);
  }, []);

  // Atalhos de abas de e-mail: Ctrl+W (fechar aba ativa) e Ctrl+Tab (alternar abas)
  useEffect(() => {
    const onTabKeyDown = (e: KeyboardEvent) => {
      if (activeModule !== 'mail' || isComposeOpen || isSettingsOpen) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w' && activeTabEmailId) {
        e.preventDefault();
        handleCloseEmailTab(activeTabEmailId);
        return;
      }
      if (e.ctrlKey && e.key === 'Tab' && openEmailTabs.length > 0) {
        e.preventDefault();
        const cycle: Array<string | null> = [null, ...openEmailTabs.map((t) => t.id)];
        const currentIdx = cycle.indexOf(activeTabEmailId);
        const step = e.shiftKey ? -1 : 1;
        const nextIdx = (currentIdx + step + cycle.length) % cycle.length;
        setActiveTabEmailId(cycle[nextIdx]);
      }
    };
    window.addEventListener('keydown', onTabKeyDown);
    return () => window.removeEventListener('keydown', onTabKeyDown);
  }, [activeModule, isComposeOpen, isSettingsOpen, activeTabEmailId, openEmailTabs, handleCloseEmailTab]);

  // Efeito de segurança: garante que selectedEmailId nunca aponte para um e-mail de outra conta
  useEffect(() => {
    if (isUnifiedView) return;
    if (selectedEmailId) {
      const currentSelected = emails.find((e) => e.id === selectedEmailId);
      if (currentSelected && !isEmailForAccount(currentSelected, currentAccount)) {
        const available = emails.filter(
          (e) => e.folder === currentFolder && isEmailForAccount(e, currentAccount)
        );
        setSelectedEmailId(available.length > 0 ? available[0].id : null);
      }
    }
  }, [currentAccount, currentFolder, emails, isEmailForAccount, selectedEmailId, isUnifiedView]);

  const handleSelectFolder = async (folder: MailFolder, accountId?: string) => {
    if (accountId === '__unified__') {
      setCurrentFolder(folder);
      setSelectedEmailIds([]);
      const available = emails.filter((e) => e.folder === folder);
      setSelectedEmailId(available.length > 0 ? available[0].id : null);
      return;
    }
    const targetAcc =
      (accountId && settings.accounts?.find((a) => a.id === accountId)) || currentAccount;

    setCurrentFolder(folder);
    setSelectedEmailIds([]);
    const available = emails.filter((e) => e.folder === folder && isEmailForAccount(e, targetAcc));
    setSelectedEmailId(available.length > 0 ? available[0].id : null);

    const incoming = targetAcc.incomingServer;
    const protocol = (incoming?.protocol || 'imap').toLowerCase();
    const host = incoming?.host;
    const password = incoming?.password || targetAcc.password || '';
    const user = incoming?.username || targetAcc.email;

    const customTarget = customFolders.find(
      (f) => f.id === folder && f.accountId === targetAcc.id
    );
    const isSyncableSystemFolder = ['inbox', 'sent', 'drafts', 'trash', 'junk', 'archive'].includes(folder);

    if (
      !targetAcc.archiveOnly &&
      protocol === 'imap' &&
      host &&
      (password || targetAcc.oauthAccessToken) &&
      window.electronAPI?.fetchRealFolder &&
      (isSyncableSystemFolder || Boolean(customTarget))
    ) {
      const imapMessagesInFolder = emails.filter(
        (e) => e.folder === folder && isEmailForAccount(e, targetAcc)
      );
      if (imapMessagesInFolder.length === 0) {
        try {
          const accessToken = await ensureFreshAccessToken(targetAcc);
          const res = await window.electronAPI.fetchRealFolder(
            {
              protocol: 'imap',
              host: host,
              port: incoming.port || 993,
              secure: incoming.security !== 'none',
              user: user,
              pass: password,
              accessToken,
            },
            folder,
            50,
            customTarget ? customTarget.imapPath || customTarget.name : undefined
          );
          if (res.quota) {
            setAccountQuotas((prev) => ({
              ...prev,
              [targetAcc.id]: res.quota!,
            }));
          }
          if (typeof res.serverTotal === 'number') {
            setServerFolderTotals((prev) => ({
              ...prev,
              [`${targetAcc.id}:${folder}`]: res.serverTotal!,
            }));
          }

          if (res.success && res.emails && res.emails.length > 0) {
            const taggedEmails: EmailItem[] = res.emails.map((m) => ({
              ...m,
              id: m.id.startsWith(`${targetAcc.id}-`) ? m.id : `${targetAcc.id}-${m.id}`,
              accountId: targetAcc.id,
              folder: folder,
            }));
            setEmails((prevState) => {
              const prev = replaceImportedWithServerCopies(prevState, taggedEmails, targetAcc.id).prev;
              const incomingMap = new Map(taggedEmails.map((m) => [m.id, m]));
              const updated = prev.filter((p) => !incomingMap.has(p.id));
              const combined = [...taggedEmails, ...updated];
              combined.sort((a, b) => getEmailTimestampMs(b) - getEmailTimestampMs(a));
              return combined;
            });
            if (taggedEmails.length > 0) {
              setSelectedEmailId(taggedEmails[0].id);
            }
          }
        } catch (err) {
          console.warn(`Erro ao sincronizar pasta ${folder}:`, err);
        }
      }
    }
  };

  const handleSelectEmail = (id: string) => {
    setSelectedEmailId(id);
    markOpenedAsRead(id);
  };

  const handleToggleStar = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEmails((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isStarred: !item.isStarred } : item
      )
    );
  };

  const handleToggleTask = (id: string) => {
    soundService.play('pop');
    setEmails((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = !item.isTask;
        showToast(next ? '✓ Adicionado às Tarefas.' : 'Removido das Tarefas.');
        return { ...item, isTask: next };
      })
    );
  };

  const handleToggleReadingList = (id: string) => {
    soundService.play('pop');
    setEmails((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = !item.isReadingList;
        showToast(next ? '✓ Adicionado à Lista de leitura.' : 'Removido da Lista de leitura.');
        return { ...item, isReadingList: next };
      })
    );
  };

  const handleToggleImportant = (id: string) => {
    soundService.play('pop');
    setEmails((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = !item.isImportant;
        showToast(next ? '✓ Marcado como Importante.' : 'Marcação Importante removida.');
        return { ...item, isImportant: next };
      })
    );
  };

  const handleArchive = useCallback((id?: string) => {
    const targetId = id || selectedEmailId;
    if (!targetId) return;
    setEmails((prev) =>
      prev.map((e) => (e.id === targetId ? { ...e, folder: 'archive' } : e))
    );
    const remaining = currentFolderEmails.filter((e) => e.id !== targetId);
    setSelectedEmailId(remaining.length > 0 ? remaining[0].id : null);
  }, [selectedEmailId, currentFolderEmails]);

  const handleSnooze = useCallback((id?: string) => {
    const targetId = id || selectedEmailId;
    if (!targetId) return;
    setEmails((prev) =>
      prev.map((e) => (e.id === targetId ? { ...e, folder: 'snooze' } : e))
    );
    const remaining = currentFolderEmails.filter((e) => e.id !== targetId);
    setSelectedEmailId(remaining.length > 0 ? remaining[0].id : null);
  }, [selectedEmailId, currentFolderEmails]);

  const handleDeleteSelected = useCallback(
    async (ids: string[]): Promise<boolean> => {
      if (!ids || ids.length === 0) return false;
      const conf = {
        ...DEFAULT_CONFIRMATION_SETTINGS,
        ...(settings.notifications?.confirmations || {}),
      };
      if (currentFolder === 'trash') {
        if (conf.askBeforePermanentDeleteMessages) {
          if (
            !window.confirm(
              `Deseja realmente apagar ${ids.length} ${ids.length === 1 ? 'mensagem' : 'mensagens'} de uma vez por todas?`
            )
          ) {
            return false;
          }
        }
      } else if (conf.askBeforeDeleteMessage || ids.length > 1) {
        if (
          !window.confirm(
            `Deseja realmente excluir ${ids.length} ${ids.length === 1 ? 'mensagem selecionada' : 'mensagens selecionadas'}?`
          )
        ) {
          return false;
        }
      }

      // Envio agendado (ou lote de envio em massa) na Caixa de Saída: excluir cancela o envio
      const scheduledIds = new Set(scheduledEmailsRef.current.map((s) => s.id));
      const cancelIds = ids.filter((id) => scheduledIds.has(id));
      if (cancelIds.length > 0) {
        const cancelSet = new Set(cancelIds);
        scheduledEmailsRef.current = scheduledEmailsRef.current.filter((s) => !cancelSet.has(s.id));
        setScheduledEmails((prev) => prev.filter((s) => !cancelSet.has(s.id)));
        setEmails((prev) => prev.filter((e) => !cancelSet.has(e.id)));
        ids = ids.filter((id) => !cancelSet.has(id));
        showToast(
          cancelIds.length === 1 ? '🕒 Envio agendado cancelado.' : `🕒 ${cancelIds.length} envios agendados cancelados.`
        );
        if (ids.length === 0) return true;
      }

      showToast(
        `🗑️ Excluindo ${ids.length} ${ids.length === 1 ? 'e-mail selecionado' : 'e-mails selecionados'}...`
      );
      await new Promise((resolve) => setTimeout(resolve, 450));

      const idSet = new Set(ids);
      if (currentFolder === 'trash') {
        rememberDeletedEmailIds(ids);
        // IMAP: exclusão definitiva também no servidor
        imapServerSyncRef.current?.queueServerDeletes(emailsRef.current.filter((e) => idSet.has(e.id)));
        setEmails((prev) => prev.filter((e) => !idSet.has(e.id)));
        showToast(
          `✓ ${ids.length} ${ids.length === 1 ? 'e-mail excluído' : 'e-mails excluídos'} permanentemente.`
        );
      } else {
        setEmails((prev) =>
          prev.map((e) => (idSet.has(e.id) ? { ...e, folder: 'trash' } : e))
        );
        showToast(
          `✓ ${ids.length} ${ids.length === 1 ? 'e-mail movido' : 'e-mails movidos'} para a Lixeira.`
        );
      }
      soundService.play('click');
      setSelectedEmailIds([]);
      const remaining = currentFolderEmails.filter((e) => !idSet.has(e.id));
      if (!selectedEmailId || idSet.has(selectedEmailId)) {
        setSelectedEmailId(remaining.length > 0 ? remaining[0].id : null);
      }
      return true;
    },
    [currentFolder, currentFolderEmails, selectedEmailId, settings.notifications?.confirmations]
  );

  const handleToggleSelectId = useCallback((id: string) => {
    setSelectedEmailIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const handleSelectAllVisible = useCallback((visibleIds: string[]) => {
    setSelectedEmailIds((prev) => {
      const allSelected = visibleIds.length > 0 && visibleIds.every((id) => prev.includes(id));
      return allSelected ? [] : visibleIds;
    });
  }, []);

  const handleMoveSelectedToFolder = useCallback(
    (ids: string[], targetFolder: MailFolder) => {
      if (!ids || ids.length === 0) return;
      const idSet = new Set(ids);
      setEmails((prev) =>
        prev.map((e) => (idSet.has(e.id) ? { ...e, folder: targetFolder } : e))
      );
      const folderLabel =
        targetFolder === 'inbox'
          ? 'Caixa de Entrada'
          : targetFolder === 'archive'
          ? 'Arquivados'
          : targetFolder === 'junk'
          ? 'Spam / Lixo'
          : targetFolder === 'trash'
          ? 'Itens Excluídos'
          : targetFolder === 'sent'
          ? 'Itens Enviados'
          : customFolders.find((f) => f.id === targetFolder)?.name || targetFolder;
      soundService.play('click');
      showToast(
        `✓ ${ids.length} ${ids.length === 1 ? 'e-mail movido' : 'e-mails movidos'} para "${folderLabel}".`
      );
      setSelectedEmailIds([]);
      const remaining = currentFolderEmails.filter((e) => !idSet.has(e.id));
      if (!selectedEmailId || idSet.has(selectedEmailId)) {
        setSelectedEmailId(remaining.length > 0 ? remaining[0].id : null);
      }
    },
    [customFolders, currentFolderEmails, selectedEmailId]
  );

  // E-mails arrastados da lista e soltos numa pasta da barra lateral (só dentro da mesma conta).
  const handleDropEmailsOnFolder = useCallback(
    (ids: string[], accountId: string, folder: MailFolder) => {
      // Sem contas cadastradas, a barra lateral mostra só a conta ativa.
      const acc =
        settings.accounts.find((a) => a.id === accountId) ||
        (settings.accounts.length === 0 ? currentAccount : undefined);
      if (!acc) return;
      const idSet = new Set(ids);
      const items = emails.filter((e) => idSet.has(e.id));
      if (items.length === 0) return;
      if (items.some((e) => !isEmailForAccount(e, acc))) {
        soundService.play('error');
        showToast('Mover e-mails para outra conta ainda não é possível. Solte numa pasta da mesma conta.');
        return;
      }
      const toMove = items.filter((e) => e.folder !== folder).map((e) => e.id);
      if (toMove.length === 0) return;
      handleMoveSelectedToFolder(toMove, folder);
    },
    [settings.accounts, currentAccount, emails, isEmailForAccount, handleMoveSelectedToFolder]
  );

  const handleDelete = useCallback(
    (id?: string) => {
      if (!id && selectedEmailIds.length > 0) {
        handleDeleteSelected(selectedEmailIds);
        return;
      }
      const targetId = id || selectedEmailId;
      if (!targetId) return;
      handleDeleteSelected([targetId]);
    },
    [selectedEmailId, selectedEmailIds, handleDeleteSelected]
  );

  const handleMarkSpam = useCallback(
    (ids: string[]) => {
      if (!ids || ids.length === 0) return;
      const conf = {
        ...DEFAULT_CONFIRMATION_SETTINGS,
        ...(settings.notifications?.confirmations || {}),
      };
      const junkAction = conf.junkMoveAction || 'always_ask';
      let shouldBlacklistEmail = true;
      let shouldBlacklistDomain = false;

      if (junkAction === 'always_ask') {
        if (
          !window.confirm(
            `Deseja mover ${ids.length} ${ids.length === 1 ? 'mensagem' : 'mensagens'} para o Lixo Eletrônico?`
          )
        ) {
          return;
        }
      } else if (junkAction === 'move_to_spam') {
        shouldBlacklistEmail = false;
      } else if (junkAction === 'move_and_blacklist_email') {
        shouldBlacklistEmail = true;
      } else if (junkAction === 'move_and_blacklist_domain') {
        shouldBlacklistEmail = false;
        shouldBlacklistDomain = true;
      }

      const idSet = new Set(ids);
      const blockedSenders = Array.from(
        new Set(
          emails
            .filter((e) => idSet.has(e.id) && e.senderEmail)
            .map((e) => {
              const addr = e.senderEmail.trim().toLowerCase();
              if (shouldBlacklistDomain && addr.includes('@')) {
                return `@${addr.split('@')[1]}`;
              }
              return addr;
            })
            .filter(Boolean)
        )
      );

      if ((shouldBlacklistEmail || shouldBlacklistDomain) && blockedSenders.length > 0) {
        addBlockedSenderRules(blockedSenders);
      }

      const blockedSet = new Set(
        shouldBlacklistEmail || shouldBlacklistDomain ? blockedSenders : []
      );
      setEmails((prev) =>
        prev.map((e) => {
          if (idSet.has(e.id)) return { ...e, folder: 'junk' };
          const senderAddr = (e.senderEmail || '').trim().toLowerCase();
          if (!senderAddr) return e;
          const domainKey = senderAddr.includes('@') ? `@${senderAddr.split('@')[1]}` : '';
          if (blockedSet.has(senderAddr) || (domainKey && blockedSet.has(domainKey))) {
            return { ...e, folder: 'junk' };
          }
          return e;
        })
      );

      // Marcou como spam: o remetente deixa de ser confiável (senão voltaria para a Caixa de Entrada)
      const spamSendersNow = emails.filter((e) => idSet.has(e.id)).map((e) => e.senderEmail);
      setSettings((prev) => {
        const list = prev.security.trustedSenders || [];
        const next = list.filter((entry) => !spamSendersNow.some((s) => senderInList(s, [entry])));
        if (next.length === list.length) return prev;
        const updated: AppSettings = { ...prev, security: { ...prev.security, trustedSenders: next } };
        persistSettings(updated);
        return updated;
      });

      soundService.play('click');
      showToast(
        shouldBlacklistEmail || shouldBlacklistDomain
          ? `✓ ${ids.length} ${ids.length === 1 ? 'e-mail movido' : 'e-mails movidos'} para Lixo Eletrônico e remetente(s)/domínio bloqueado(s).`
          : `✓ ${ids.length} ${ids.length === 1 ? 'e-mail movido' : 'e-mails movidos'} para Lixo Eletrônico.`
      );
      setSelectedEmailIds([]);
      const remaining = currentFolderEmails.filter(
        (e) => !idSet.has(e.id) && !(e.senderEmail && blockedSet.has(e.senderEmail.trim().toLowerCase()))
      );
      if (!selectedEmailId || idSet.has(selectedEmailId)) {
        setSelectedEmailId(remaining.length > 0 ? remaining[0].id : null);
      }
    },
    [emails, currentFolderEmails, selectedEmailId, settings.notifications?.confirmations, addBlockedSenderRules]
  );

  const handleUnmarkSpam = useCallback(
    (id: string) => {
      const target = emails.find((e) => e.id === id);
      if (!target) return;
      // Desbloqueia o remetente em todas as regras que o atingem (e-mail ou @domínio).
      const sender = target.senderEmail;
      if ((sender || '').trim()) {
        setSettings((prev) => {
          const list = prev.security.blockedSenders || [];
          const next = list.filter((r) => !senderMatchesRule(sender, r));
          if (next.length === list.length) return prev;
          const updated: AppSettings = { ...prev, security: { ...prev.security, blockedSenders: next } };
          persistSettings(updated);
          return updated;
        });
      }
      setEmails((prev) =>
        prev.map((e) => (e.id === id ? { ...e, folder: 'inbox' } : e))
      );
      soundService.play('pop');
      showToast('✓ E-mail removido do Lixo Eletrônico e retornado para Caixa de Entrada.');
      const remaining = currentFolderEmails.filter((e) => e.id !== id);
      setSelectedEmailId(remaining.length > 0 ? remaining[0].id : null);
    },
    [emails, currentFolderEmails]
  );

  // Escudo Anectta: regra de bloqueio (e-mail exato ou @domínio) que atinge o remetente, se houver.
  const senderMatchesRule = (senderEmail: string | undefined, rule: string) => {
    const s = (senderEmail || '').trim().toLowerCase();
    const r = rule.trim().toLowerCase();
    if (!s || !r) return false;
    return r.startsWith('@') ? s.endsWith(r) : s === r;
  };
  const getSenderBlockRule = useCallback(
    (senderEmail?: string): string | null =>
      (settings.security.blockedSenders || []).find((r) => senderMatchesRule(senderEmail, r)) || null,
    [settings.security.blockedSenders]
  );

  const toOutgoingEmailAttachments = (
    prefixId: string,
    list?: Array<{ name: string; path: string; size: number }>
  ): EmailItem['attachments'] => {
    if (!list || list.length === 0) return undefined;
    return list.map((a, idx) => ({
      id: `att-${prefixId}-${idx + 1}`,
      name: a.name,
      size: a.size,
      path: a.path,
      isSignature: false,
      isInline: false,
    }));
  };

  const handleSaveDraft = (d: {
    id: string;
    recipient: string;
    cc?: string;
    bcc?: string;
    subject: string;
    body: string;
    bodyHtml?: string;
    fromAccountId?: string;
    priority: 'high' | 'medium' | 'low';
    attachments?: Array<{ name: string; path: string; size: number }>;
  }) => {
    const acc =
      (d.fromAccountId && settings.accounts?.find((a) => a.id === d.fromAccountId)) || currentAccount;
    const now = new Date();
    const draft = {
      id: d.id,
      accountId: acc.id,
      sender: acc.displayName || acc.email,
      senderEmail: acc.email,
      avatar: acc.avatar || '',
      recipient: d.recipient,
      cc: d.cc?.trim() || undefined,
      bcc: d.bcc?.trim() || undefined,
      subject: d.subject || '(sem assunto)',
      snippet: (d.body || '').replace(/\s+/g, ' ').trim().slice(0, 90),
      body: d.body,
      bodyHtml: d.bodyHtml || undefined,
      timestamp: now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      dateStr: now.toISOString(),
      period: 'today',
      folder: 'drafts',
      priority: d.priority,
      isRead: true,
      hasAttachment: Boolean(d.attachments && d.attachments.length > 0),
      attachments: toOutgoingEmailAttachments(d.id, d.attachments),
      draftAttachments: d.attachments || [],
    } as EmailItem;
    setEmails((prev) => [draft, ...prev.filter((e) => e.id !== d.id)]);
  };

  const handleDiscardDraft = (id: string) => {
    rememberDeletedEmailIds([id]);
    // IMAP: rascunho vindo do servidor também é apagado lá
    imapServerSyncRef.current?.queueServerDeletes(emailsRef.current.filter((e) => e.id === id));
    setEmails((prev) => prev.filter((e) => e.id !== id));
  };

  const buildReplyThreadingHeaders = (target: EmailItem) => {
    const inReplyTo = target.messageIdHeader?.trim() || undefined;
    const refs: string[] = [];
    const seen = new Set<string>();
    for (const r of target.referencesHeader || []) {
      const clean = r.trim();
      const key = clean.replace(/[<>]/g, '').toLowerCase();
      if (clean && key && !seen.has(key)) {
        seen.add(key);
        refs.push(clean);
      }
    }
    if (inReplyTo) {
      const key = inReplyTo.replace(/[<>]/g, '').toLowerCase();
      if (!seen.has(key)) refs.push(inReplyTo);
    }
    return {
      inReplyTo,
      references: refs.length > 0 ? refs : undefined,
    };
  };

  // ===== Astro Respostas Inteligentes: usar o rascunho e aprender com a sua edição =====
  const astroDraftRef = useRef<{ accountEmail: string; inboundId: string; suggested: string; inReplyTo?: string; subject: string } | null>(null);

  const handleUseAstroDraft = (baseEmail: EmailItem, decision: AstroDecisionView) => {
    const draft = decision.resposta_sugerida;
    if (!draft) return;
    const account = settings.accounts?.find((acc) => isEmailForAccount(baseEmail, acc));
    const { inReplyTo, references } = buildReplyThreadingHeaders(baseEmail);
    soundService.play('click');
    setComposeDraftId(undefined);
    setComposeDefaults({ recipient: draft.para, cc: '', bcc: '', subject: draft.assunto, body: draft.corpo, bodyHtml: '', inReplyTo, references, replyContext: undefined, replyMode: undefined });
    astroDraftRef.current = account?.email
      ? { accountEmail: account.email, inboundId: baseEmail.id, suggested: draft.corpo, inReplyTo, subject: draft.assunto }
      : null;
    openFreshComposeWindow();
  };

  /** Ao enviar a resposta que começou de um rascunho do Astro, registra o sugerido x enviado. */
  const recordAstroFeedback = (emailData: OutgoingEmailPayload) => {
    const ref = astroDraftRef.current;
    if (!ref || !window.electronAPI?.astroRecordFeedback) return;
    const sameThread = ref.inReplyTo ? emailData.inReplyTo === ref.inReplyTo : emailData.subject === ref.subject;
    if (!sameThread) return;
    astroDraftRef.current = null;
    void window.electronAPI
      .astroRecordFeedback({ accountEmail: ref.accountEmail, inboundId: ref.inboundId, suggested: ref.suggested, sent: emailData.body || '' })
      .then((res) => {
        if (res?.approved && res.approvedDrafts === res.minApprovedDrafts) {
          showToast(`Astro: ${res.minApprovedDrafts} rascunhos aprovados — o envio automático já pode ser ativado nas Configurações.`);
        }
      })
      .catch(() => {});
  };

  /**
   * Para quem a resposta vai: o "Responder para" (Reply-To) do e-mail, quando houver.
   * Se ele for suspeito, pergunta antes. Devolve null quando o usuário desiste.
   */
  const resolveReplyAddress = (baseEmail: EmailItem): string | null => {
    const risk = replyToRisk({ sender: baseEmail.sender, senderEmail: baseEmail.senderEmail, replyTo: baseEmail.replyTo });
    if (risk.level === 'warn') {
      const ok = window.confirm(
        `Atenção: a resposta vai para ${risk.replyTo}, e não para ${baseEmail.senderEmail}.\n\n${risk.reason}\n\nDeseja responder mesmo assim?`
      );
      if (!ok) return null;
    }
    return (baseEmail.replyTo || '').trim() || baseEmail.senderEmail;
  };

  const handleReply = async (targetEmail?: EmailItem) => {
    let baseEmail = targetEmail || selectedEmail;
    if (!baseEmail) return;
    if (baseEmail.folder === 'drafts') {
      if (isComposeOpen && composeDraftId === baseEmail.id) {
        setIsComposeMinimized(false);
        setActiveFloatingWindow('compose');
        return;
      }
      // Rascunho: o texto pode estar só no banco — carrega antes de abrir para edição
      baseEmail = await ensureEmailBody(baseEmail);
      const fallbackBody =
        baseEmail.body ||
        (baseEmail.bodyHtml
          ? baseEmail.bodyHtml
              .replace(/<br\s*\/?>/gi, '\n')
              .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
              .replace(/<[^>]*>/g, '')
              .replace(/&nbsp;/gi, ' ')
              .trim()
          : '');
      setComposeDraftId(baseEmail.id);
      setComposeDefaults({
        recipient: baseEmail.recipient || '',
        cc: baseEmail.cc || '',
        bcc: baseEmail.bcc || '',
        subject: baseEmail.subject === '(sem assunto)' ? '' : baseEmail.subject,
        body: fallbackBody,
        bodyHtml: baseEmail.bodyHtml || '',
        inReplyTo: undefined,
        references: undefined,
        replyContext: undefined,
        replyMode: undefined,
      });
      openFreshComposeWindow();
      return;
    }
    const myEmail = (currentAccount?.email || '').trim().toLowerCase();
    const isSentByMe =
      baseEmail.folder === 'sent' ||
      Boolean(myEmail && (baseEmail.senderEmail || '').trim().toLowerCase() === myEmail);
    if (!isSentByMe) {
      const replyAddress = resolveReplyAddress(baseEmail);
      if (!replyAddress) return;
    }
    baseEmail = await ensureEmailBody(baseEmail);
    const { inReplyTo, references } = buildReplyThreadingHeaders(baseEmail);
    const replyContext = buildReplyQuoteContext(baseEmail, { inReplyTo, references });
    const fields = computeComposeFieldsForMode(replyContext, 'reply', currentAccount?.email);
    const replyFromId = resolveReplyFromAccountId(
      baseEmail.accountId,
      settings.accounts || [],
      currentAccount.id
    );
    setComposeAccountId(replyFromId || undefined);
    setComposeDraftId(undefined);
    setComposeDefaults({
      recipient: fields.recipient,
      cc: '',
      bcc: '',
      subject: fields.subject,
      body: '',
      bodyHtml: '',
      inReplyTo: fields.inReplyTo,
      references: fields.references,
      replyContext,
      replyMode: 'reply',
    });
    openFreshComposeWindow();
  };

  const handleDoubleClickEmail = (emailId: string) => {
    if (!emailId) return;
    const target = emailsRef.current.find((e) => e.id === emailId);
    if (!target) return;
    setActiveTabEmailId(null);
    handleSelectEmail(emailId);
    void handleReply(target);
  };

  const handleOpenEmailFloating = useCallback(
    (emailId: string) => {
      if (!emailId) return;
      const target = emailsRef.current.find((e) => e.id === emailId);
      if (target?.folder === 'drafts') {
        setIsComposeMinimized(false);
        setActiveFloatingWindow('compose');
        void handleReply(target);
        return;
      }
      markOpenedAsRead(emailId);
      setReaderModalEmailId(emailId);
      setIsReaderModalOpen(true);
      setIsReaderMinimized(false);
      setActiveFloatingWindow('reader');
    },
    [markOpenedAsRead]
  );

  /** Amoroso: resposta pronta (Confirmar recebimento / Agradecer) — o usuário revisa antes de enviar. */
  const handleAssistantQuickReply = async (baseEmail: EmailItem, kind: 'confirm' | 'thanks') => {
    const replyAddress = resolveReplyAddress(baseEmail);
    if (!replyAddress) return;
    soundService.play('click');
    const hydrated = await ensureEmailBody(baseEmail);
    const { inReplyTo, references } = buildReplyThreadingHeaders(hydrated);
    const replyFromId = resolveReplyFromAccountId(
      hydrated.accountId,
      settings.accounts || [],
      currentAccount.id
    );
    setComposeAccountId(replyFromId || undefined);
    setComposeDraftId(undefined);
    setComposeDefaults({
      recipient: replyAddress,
      subject: hydrated.subject.startsWith('Re:') ? hydrated.subject : `Re: ${hydrated.subject}`,
      body: quickReplyText(kind, hydrated.sender),
      inReplyTo,
      references,
      replyContext: buildReplyQuoteContext(hydrated, { inReplyTo, references }),
      replyMode: 'reply',
    });
    openFreshComposeWindow();
  };

  const handleHideAssistant = () => {
    const updated: AppSettings = {
      ...settings,
      appearance: { ...settings.appearance, showAssistant: false },
    };
    setSettings(updated);
    persistSettings(updated);
    showToast('Astro ocultado. Para mostrar de novo: Configurações → Aparência e Assistente.');
  };

  // Astro — pendências: e-mails aguardando sua resposta e enviados sem resposta
  const astroMyAddresses = useMemo(
    () => {
      const list = settings.accounts && settings.accounts.length > 0
        ? settings.accounts.map((a) => a.email)
        : [settings.account?.email];
      return Array.from(
        new Set(list.filter(Boolean).map((a) => String(a).toLowerCase()))
      );
    },
    [settings.accounts, settings.account?.email]
  );
  // Contas para os painéis do Astro (nome e cor de cada conta, para o filtro e a marcação nos itens)
  const astroAccounts = useMemo<AstroAccount[]>(
    () =>
      (settings.accounts || []).map((a) => ({
        id: a.id,
        label: (a.accountName || '').trim() || a.email,
        color: a.color,
      })),
    [settings.accounts]
  );
  const astroDefaultAccountId =
    settings.accounts?.find((a) => a.id === settings.account?.id)?.id ||
    settings.accounts?.[0]?.id ||
    '';
  // Astro Respostas Inteligentes: atualiza o aprendizado uma vez por dia (só contas com a opção ligada)
  useAstroAutoLearning(astroMyAddresses);
  const astroFollowUpDays = settings.appearance?.astroFollowUpDays ?? 3;
  // Contatos VIP: e-mails vão para o topo dos Prioritários, com selo ⭐ e aviso especial
  const [vips, setVips] = useState<Set<string>>(() => loadVips());
  const [vipDismissed, setVipDismissed] = useState<Set<string>>(() => loadVipDismissed());
  useEffect(() => {
    const reload = () => setVips(loadVips());
    window.addEventListener(VIP_EVENT, reload);
    return () => window.removeEventListener(VIP_EVENT, reload);
  }, []);
  const vipsRef = useRef(vips);
  vipsRef.current = vips;

  const {
    agenda: astroAgenda,
    dismiss: dismissAstroItem,
    cleanup: astroCleanup,
    keepSender: keepAstroSender,
    snoozeSender: snoozeAstroSender,
    daily: astroDaily,
  } = useAstroAgenda(activeAccountEmails, {
    enabled: settings.appearance?.astroAgendaEnabled ?? true,
    cleanupEnabled: settings.appearance?.astroCleanupEnabled ?? true,
    myAddresses: astroMyAddresses,
    followUpAfterDays: astroFollowUpDays,
    dailyEnabled: settings.appearance?.astroDailyEnabled ?? true,
    vips,
  });
  const [isAstroPanelOpen, setIsAstroPanelOpen] = useState(false);
  const [isAstroDailyOpen, setIsAstroDailyOpen] = useState(false);

  const handleToggleVip = (senderEmail: string) => {
    const key = (senderEmail || '').trim().toLowerCase();
    if (!key) return;
    const next = new Set(vips);
    const adding = !next.has(key);
    if (adding) next.add(key);
    else next.delete(key);
    saveVips(next);
    setVips(next);
    showToast(adding ? `⭐ ${key} agora é VIP: os e-mails vão para o topo dos Prioritários.` : `${key} não é mais VIP.`);
  };
  const handleDismissVipSuggestion = (email: string) => {
    const next = new Set(vipDismissed);
    next.add(email.toLowerCase());
    saveVipDismissed(next);
    setVipDismissed(next);
  };
  const vipSuggestions = useMemo(
    () =>
      (settings.appearance?.astroVipEnabled ?? true)
        ? computeVipSuggestions(activeAccountEmails, { myAddresses: astroMyAddresses, vips, dismissed: vipDismissed })
        : [],
    [activeAccountEmails, astroMyAddresses, vips, vipDismissed, settings.appearance?.astroVipEnabled]
  );

  // Astro — sugestões de limpeza (sempre com confirmação)
  const handleAstroArchiveSender = (s: CleanupSuggestion) => {
    const n = s.inboxIds.length;
    if (!window.confirm(`Arquivar ${n === 1 ? 'o e-mail' : `os ${n} e-mails`} de ${s.senderName} (${s.senderEmail})?\n\nEles saem da Caixa de Entrada e ficam em Arquivados.`)) return;
    handleMoveSelectedToFolder(s.inboxIds, 'archive');
  };

  const handleAstroUnsubscribeSender = async (s: CleanupSuggestion) => {
    if (!window.confirm(`Cancelar a inscrição de ${s.senderName}?\n\nO alloM@il envia o pedido de descadastro ao remetente (${s.senderEmail}).`)) return;
    const full = await ensureEmailBody(s.latest);
    await handleUnsubscribeEmail(full);
  };

  /** "os 12 e-mails" / "o e-mail" */
  const astroEmailsLabel = (n: number) => (n === 1 ? 'o e-mail' : `os ${n} e-mails`);

  const handleAstroRuleForSender = (s: CleanupSuggestion, target: CleanupRuleTarget) => {
    const folderId: MailFolder = target.kind === 'folder' ? target.folder.id : target.kind;
    const where =
      target.kind === 'archive' ? 'Arquivados' : target.kind === 'trash' ? 'Itens Excluídos' : `a pasta "${target.folder.name}"`;
    const verb = target.kind === 'archive' ? 'arquivar' : target.kind === 'trash' ? 'excluir' : 'mover';
    // Na pasta de uma conta, só entram os e-mails dessa conta
    const ids =
      target.kind === 'folder'
        ? s.inboxIds.filter((id) => {
            const e = emailsRef.current.find((m) => m.id === id);
            return e && (e.accountId || astroDefaultAccountId) === target.folder.accountId;
          })
        : s.inboxIds;
    if (
      !window.confirm(
        `Criar uma regra para mandar os e-mails de ${s.senderEmail} direto para ${where}?\n\n` +
          (ids.length > 0
            ? `${ids.length === 1 ? 'O e-mail que já está' : `Os ${ids.length} e-mails que já estão`} na Caixa de Entrada também ${ids.length === 1 ? 'vai' : 'vão'} para lá. `
            : '') +
          'Você pode editar ou apagar a regra em "Regras de e-mails".'
      )
    )
      return;
    const rule: MailRule = {
      id: `rule-astro-${Date.now()}`,
      name: `Astro: ${verb} e-mails de ${s.senderName}`,
      enabled: true,
      matchMode: 'all',
      conditions: [{ id: `cond-${Date.now()}`, field: 'sender', operator: 'equals', value: s.senderEmail }],
      actions: { moveToFolder: folderId },
      createdAt: new Date().toISOString(),
    };
    setRules((prev) => {
      const next = [...prev, rule];
      rulesRef.current = next;
      saveMailRules(next);
      return next;
    });
    if (ids.length > 0) handleMoveSelectedToFolder(ids, folderId);
    showToast(`✓ Regra criada: os próximos e-mails de ${s.senderName} vão direto para ${where}.`);
  };

  const handleAstroViewSender = (s: CleanupSuggestion) => {
    setIsAstroPanelOpen(false);
    setActiveModule('mail');
    const accId = s.latest.accountId;
    if (
      settings.activeAccountId !== '__unified__' &&
      accId &&
      accId !== settings.activeAccountId &&
      settings.accounts.some((a) => a.id === accId)
    ) {
      handleSelectAccount(accId);
    }
    setCurrentFolder('inbox');
    setSelectedEmailIds([]);
    setSearchQuery(s.senderEmail);
  };

  const handleAstroDeleteSender = (s: CleanupSuggestion) => {
    const n = s.inboxIds.length;
    if (!window.confirm(`Excluir ${astroEmailsLabel(n)} de ${s.senderName} (${s.senderEmail})?\n\n${n === 1 ? 'Ele vai' : 'Eles vão'} para Itens Excluídos.`)) return;
    handleMoveSelectedToFolder(s.inboxIds, 'trash');
  };

  const handleAstroMarkSenderRead = (s: CleanupSuggestion) => {
    const n = s.unreadIds.length;
    if (n === 0) return;
    const idSet = new Set(s.unreadIds);
    setEmails((prev) => prev.map((e) => (idSet.has(e.id) && !e.isRead ? { ...e, isRead: true } : e)));
    soundService.play('click');
    showToast(`✓ ${n === 1 ? '1 e-mail marcado como lido' : `${n} e-mails marcados como lidos`} (${s.senderName}).`);
  };

  const handleAstroMoveSender = (s: CleanupSuggestion, folder: CustomFolder) => {
    const ids = s.inboxIds.filter((id) => {
      const e = emailsRef.current.find((m) => m.id === id);
      return e && (e.accountId || astroDefaultAccountId) === folder.accountId;
    });
    if (ids.length === 0) {
      showToast(`Nenhum e-mail de ${s.senderName} nesta conta para mover para "${folder.name}".`);
      return;
    }
    if (!window.confirm(`Mover ${astroEmailsLabel(ids.length)} de ${s.senderName} para a pasta "${folder.name}"?`)) return;
    handleMoveSelectedToFolder(ids, folder.id);
  };

  const handleAstroBlockSender = (s: CleanupSuggestion) => {
    const n = s.inboxIds.length;
    if (
      !window.confirm(
        `Bloquear ${s.senderEmail}?\n\n` +
          `${n === 1 ? 'O e-mail que está' : `Os ${n} e-mails que estão`} na Caixa de Entrada e os próximos deste remetente vão para o Lixo eletrônico.`
      )
    )
      return;
    const sender = s.senderEmail.trim().toLowerCase();
    addBlockedSenderRules([sender]);
    // Bloqueado deixa de ser confiável (senão voltaria para a Caixa de Entrada)
    setSettings((prev) => {
      const list = prev.security.trustedSenders || [];
      const next = list.filter((entry) => !senderInList(sender, [entry]));
      if (next.length === list.length) return prev;
      const updated: AppSettings = { ...prev, security: { ...prev.security, trustedSenders: next } };
      persistSettings(updated);
      return updated;
    });
    const idSet = new Set(s.inboxIds);
    setEmails((prev) => prev.map((e) => (idSet.has(e.id) ? { ...e, folder: 'junk' } : e)));
    soundService.play('click');
    showToast(`✓ ${s.senderEmail} bloqueado: ${n === 1 ? '1 e-mail movido' : `${n} e-mails movidos`} para o Lixo eletrônico.`);
  };

  const handleAstroSnoozeSender = (s: CleanupSuggestion) => {
    snoozeAstroSender(s.senderEmail);
    showToast(`Tudo bem: o Astro volta a sugerir ${s.senderName} daqui a 30 dias.`);
  };

  const handleAstroArchiveSenders = (list: CleanupSuggestion[]) => {
    const ids = list.flatMap((s) => s.inboxIds);
    if (ids.length === 0) return;
    const names = list.map((s) => `• ${s.senderName} (${s.inboxIds.length})`).join('\n');
    if (
      !window.confirm(
        `Arquivar ${astroEmailsLabel(ids.length)} de ${list.length === 1 ? '1 remetente' : `${list.length} remetentes`}?\n\n${names}\n\nEles saem da Caixa de Entrada e ficam em Arquivados.`
      )
    )
      return;
    handleMoveSelectedToFolder(ids, 'archive');
  };

  // ===== Astro → "Aguardando sua resposta": os mesmos ícones das Sugestões de limpeza =====
  /** E-mails de cada remetente na Caixa de Entrada, por conta (o número embaixo dos ícones). */
  const astroInboxBySender = useMemo(() => {
    const map = new Map<string, { ids: string[]; unreadIds: string[] }>();
    for (const m of activeAccountEmails) {
      if (m.folder !== 'inbox') continue;
      const from = (m.senderEmail || '').trim().toLowerCase();
      if (!from) continue;
      const key = `${m.accountId || astroDefaultAccountId}|${from}`;
      let g = map.get(key);
      if (!g) {
        g = { ids: [], unreadIds: [] };
        map.set(key, g);
      }
      g.ids.push(m.id);
      if (!m.isRead) g.unreadIds.push(m.id);
    }
    return map;
  }, [activeAccountEmails, astroDefaultAccountId]);
  const astroSenderInbox = (e: EmailItem) =>
    astroInboxBySender.get(`${e.accountId || astroDefaultAccountId}|${(e.senderEmail || '').trim().toLowerCase()}`) || {
      ids: [e.id],
      unreadIds: e.isRead ? [] : [e.id],
    };

  /** O remetente da pendência no formato da limpeza (para reaproveitar regra, bloqueio e descadastro). */
  const astroSuggestionFromEmail = (e: EmailItem): CleanupSuggestion => {
    const from = (e.senderEmail || '').trim().toLowerCase();
    const inbox = astroSenderInbox(e);
    return {
      senderEmail: from,
      senderName: e.sender || from,
      count: inbox.ids.length,
      opened: 0,
      inboxIds: inbox.ids,
      unreadIds: inbox.unreadIds,
      latest: e,
      canUnsubscribe: Boolean(e.listUnsubscribe),
    };
  };
  const astroPendingActions: PendingActionHandlers = {
    senderInbox: astroSenderInbox,
    // Só este e-mail ou todos os do remetente na Caixa (a escolha é feita no cartão)
    onArchive: (e, scope) => handleMoveSelectedToFolder(scope === 'all' ? astroSenderInbox(e).ids : [e.id], 'archive'),
    onDelete: (e, scope) => void handleDeleteSelected(scope === 'all' ? astroSenderInbox(e).ids : [e.id]),
    onMarkRead: (e, scope) => {
      const ids = new Set(scope === 'all' ? astroSenderInbox(e).unreadIds : [e.id]);
      setEmails((prev) => prev.map((m) => (ids.has(m.id) && !m.isRead ? { ...m, isRead: true } : m)));
      soundService.play('click');
      showToast(ids.size > 1 ? `✓ ${ids.size} e-mails marcados como lidos.` : '✓ Marcado como lido.');
    },
    onMove: (e, folder, scope) => handleMoveSelectedToFolder(scope === 'all' ? astroSenderInbox(e).ids : [e.id], folder.id),
    onSnooze: (e) => {
      const at = new Date();
      at.setDate(at.getDate() + 1);
      at.setHours(9, 0, 0, 0);
      handleSnoozeWithTime(e.id, at.getTime(), 'amanhã às 9h');
    },
    // O remetente (com confirmação, como na limpeza)
    onUnsubscribe: (e) => void handleAstroUnsubscribeSender(astroSuggestionFromEmail(e)),
    onRule: (e, target) => handleAstroRuleForSender(astroSuggestionFromEmail(e), target),
    onBlock: (e) => handleAstroBlockSender(astroSuggestionFromEmail(e)),
  };

  /** Remetentes confiáveis: adiciona a partir do e-mail aberto ("Sempre exibir deste remetente"). */
  const handleTrustSender = (senderEmail: string) => {
    const entry = normalizeSenderEntry(senderEmail);
    if (!entry) return;
    setSettings((prev) => {
      const list = prev.security.trustedSenders || [];
      if (list.includes(entry)) return prev;
      const updated: AppSettings = { ...prev, security: { ...prev.security, trustedSenders: [...list, entry] } };
      persistSettings(updated);
      return updated;
    });
    showToast(`✓ ${entry} agora é um remetente confiável: imagens sempre visíveis e nunca vai para o Lixo eletrônico.`);
  };

  // Limpeza automática: apaga de vez o que está há mais de N dias na Lixeira e no Lixo eletrônico.
  // O tempo conta a partir de quando o e-mail ENTROU lá (não pela data do e-mail).
  const purgeClockRef = useRef(loadPurgeClock());
  useEffect(() => {
    const next = updatePurgeClock(purgeClockRef.current, emails, Date.now());
    if (next !== purgeClockRef.current) {
      purgeClockRef.current = next;
      savePurgeClock(next);
    }
  }, [emails]);
  const autoPurgeEnabled = settings.security.autoPurgeEnabled ?? false;
  const autoPurgeDays = settings.security.autoPurgeDays ?? 30;
  useEffect(() => {
    if (!autoPurgeEnabled) return;
    const run = () => {
      const ids = expiredForPurge(purgeClockRef.current, emailsRef.current, autoPurgeDays, Date.now());
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      rememberDeletedEmailIds(ids);
      // IMAP: exclusão definitiva também no servidor
      imapServerSyncRef.current?.queueServerDeletes(emailsRef.current.filter((e) => idSet.has(e.id)));
      setEmails((prev) => prev.filter((e) => !idSet.has(e.id)));
      showToast(
        `🧹 Limpeza automática: ${ids.length} ${ids.length === 1 ? 'e-mail apagado' : 'e-mails apagados'} da Lixeira e do Lixo eletrônico (mais de ${autoPurgeDays} dias lá).`
      );
    };
    const first = setTimeout(run, 60_000);
    const timer = setInterval(run, 60 * 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [autoPurgeEnabled, autoPurgeDays]);

  /** Astro: "Cobrar resposta" de um e-mail enviado — abre a resposta pronta para revisar. */
  const handleAstroFollowUp = (sentEmail: EmailItem) => {
    soundService.play('click');
    const { inReplyTo, references } = buildReplyThreadingHeaders(sentEmail);
    const firstRecipient = (sentEmail.recipient || '').split(/[,;]/)[0].replace(/<[^>]*>/, '').replace(/"/g, '').trim();
    setComposeDraftId(undefined);
    setComposeDefaults({
      recipient: sentEmail.recipient || '',
      cc: '',
      bcc: '',
      subject: /^re:/i.test(sentEmail.subject) ? sentEmail.subject : `Re: ${sentEmail.subject}`,
      body: followUpText(firstRecipient),
      bodyHtml: '',
      inReplyTo,
      references,
      replyContext: undefined,
      replyMode: undefined,
    });
    openFreshComposeWindow();
  };

  const handleReplyAll = async (targetEmail?: EmailItem) => {
    let baseEmail = targetEmail || selectedEmail;
    if (!baseEmail) return;
    const myEmail = (currentAccount?.email || '').trim().toLowerCase();
    const isMeSender = (baseEmail.senderEmail || '').trim().toLowerCase() === myEmail;
    // Quem recebe a resposta é o "Responder para" (Reply-To), quando houver
    const senderAddr = isMeSender ? (baseEmail.senderEmail || '').trim() : resolveReplyAddress(baseEmail);
    if (!senderAddr) return;

    baseEmail = await ensureEmailBody(baseEmail);

    const toCandidates = isMeSender
      ? (baseEmail.recipient || '').split(/[;,]+/)
      : [senderAddr];
    const ccCandidates = [
      ...(isMeSender ? [] : (baseEmail.recipient || '').split(/[;,]+/)),
      ...(baseEmail.cc || '').split(/[;,]+/),
    ];

    const seen = new Set<string>();
    const extractAddr = (token: string) => {
      const m = token.match(/<([^>]+)>/);
      return (m ? m[1] : token).trim().toLowerCase();
    };

    const primaryTo: string[] = [];
    for (const raw of toCandidates) {
      const t = raw.trim();
      const addr = extractAddr(t);
      if (!addr || (!isMeSender && addr === myEmail) || seen.has(addr)) continue;
      seen.add(addr);
      primaryTo.push(t);
    }

    const ccList: string[] = [];
    for (const raw of ccCandidates) {
      const t = raw.trim();
      const addr = extractAddr(t);
      if (!addr || addr === myEmail || seen.has(addr)) continue;
      seen.add(addr);
      ccList.push(t);
    }

    const { inReplyTo, references } = buildReplyThreadingHeaders(baseEmail);
    const replyFromId = resolveReplyFromAccountId(
      baseEmail.accountId,
      settings.accounts || [],
      currentAccount.id
    );
    setComposeAccountId(replyFromId || undefined);
    setComposeDraftId(undefined);
    setComposeDefaults({
      recipient: primaryTo.length > 0 ? primaryTo.join(', ') : baseEmail.senderEmail,
      cc: ccList.join(', '),
      bcc: '',
      subject: baseEmail.subject.startsWith('Re:')
        ? baseEmail.subject
        : `Re: ${baseEmail.subject}`,
      body: '',
      bodyHtml: '',
      inReplyTo,
      references,
      replyContext: buildReplyQuoteContext(baseEmail, { inReplyTo, references }),
      replyMode: 'replyAll',
    });
    openFreshComposeWindow();
  };

  const handleForward = async (targetEmail?: EmailItem) => {
    let baseEmail = targetEmail || selectedEmail;
    if (!baseEmail) return;
    baseEmail = await ensureEmailBody(baseEmail);
    const { inReplyTo, references } = buildReplyThreadingHeaders(baseEmail);
    const replyContext = buildReplyQuoteContext(baseEmail, { inReplyTo, references });
    const fields = computeComposeFieldsForMode(replyContext, 'forward', currentAccount?.email);
    const replyFromId = resolveReplyFromAccountId(
      baseEmail.accountId,
      settings.accounts || [],
      currentAccount.id
    );
    setComposeAccountId(replyFromId || undefined);
    setComposeDraftId(undefined);
    setComposeDefaults({
      recipient: '',
      cc: '',
      bcc: '',
      subject: fields.subject,
      body: '',
      bodyHtml: '',
      inReplyTo: undefined,
      references: undefined,
      replyContext,
      replyMode: 'forward',
    });
    openFreshComposeWindow();
  };

  const isLikelyNetworkError = (msg?: string): boolean => {
    if (!msg) return false;
    return /(enotfound|econnrefused|etimedout|econnreset|eai_again|enetunreach|ehostunreach|socket|network|offline|timed?\s*out|getaddrinfo|connection\s+closed)/i.test(
      msg
    );
  };

  const enqueueOfflineOutbox = useCallback(
    (emailData: OutgoingEmailPayload, reason?: string) => {
      const queueId = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const sendingAccount =
        (emailData.fromAccountId && settings.accounts?.find((a) => a.id === emailData.fromAccountId)) ||
        currentAccount;

      const queuedItem: OfflineOutboxItem = {
        id: queueId,
        queuedAt: Date.now(),
        retries: 0,
        lastError: reason,
        payload: emailData,
      };

      setOfflineOutboxQueue((prev) => [...prev, queuedItem]);
      setEmails((prev) => [
        {
          id: queueId,
          accountId: sendingAccount.id,
          sender: sendingAccount.displayName || sendingAccount.email,
          senderEmail: sendingAccount.email,
          avatar: sendingAccount.avatar || '',
          recipient: emailData.recipient,
          cc: emailData.cc || undefined,
          bcc: emailData.bcc || undefined,
          subject: `[Fila Offline] ${emailData.subject}`,
          snippet: emailData.body.slice(0, 90),
          body: emailData.body,
          bodyHtml: emailData.html,
          timestamp: 'Aguardando rede',
          dateStr: new Date().toISOString(),
          period: 'today',
          folder: 'outbox',
          priority: emailData.priority,
          isRead: true,
          hasAttachment: Boolean(emailData.attachments && emailData.attachments.length > 0),
          attachments: toOutgoingEmailAttachments(queueId, emailData.attachments),
          tags: ['Fila Offline', 'Aguardando conexão'],
        },
        ...prev,
      ]);
      soundService.play('pop');
      showToast('📡 Sem internet — e-mail salvo na Caixa de Saída (envio automático ao reconectar).');
    },
    [settings.accounts, currentAccount]
  );

  const dispatchEmailNow = async (
    emailData: OutgoingEmailPayload,
    options?: { skipOfflineQueue?: boolean }
  ) => {
    const sendingAccount =
      (emailData.fromAccountId && settings.accounts?.find((a) => a.id === emailData.fromAccountId)) ||
      currentAccount;
    if (sendingAccount.archiveOnly) {
      throw new Error('Contas Arquivo operam somente para consulta e não podem enviar e-mails.');
    }

    const effectiveSignature =
      emailData.signature !== undefined ? emailData.signature : sendingAccount.signature;
    const plainSignature = effectiveSignature
      ? effectiveSignature
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
          .replace(/<[^>]*>/g, '')
          .replace(/&nbsp;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .replace(/&lt;/gi, '<')
          .replace(/&gt;/gi, '>')
          .replace(/\n{3,}/g, '\n\n')
          .trim()
      : '';
    const signatureToAppend = plainSignature ? `\n\n--\n${plainSignature}` : '';
    const fullBody = `${emailData.body}${signatureToAppend}`;

    const outgoing = sendingAccount.outgoingServer;
    const incoming = sendingAccount.incomingServer;
    const useCustomSmtpAuth = outgoing?.authMode === 'custom_credentials';
    const smtpPassword = useCustomSmtpAuth
      ? outgoing?.password || incoming?.password || sendingAccount.password || ''
      : incoming?.password || sendingAccount.password || outgoing?.password || '';
    const smtpUser = useCustomSmtpAuth
      ? outgoing?.username || incoming?.username || sendingAccount.email
      : incoming?.username || sendingAccount.email || outgoing?.username;
    const smtpHost =
      outgoing?.host &&
      !(outgoing.host === 'email-ssl.com.br' && incoming?.host && !incoming.host.includes('email-ssl.com.br'))
        ? outgoing.host
        : incoming?.host
        ? incoming.host.replace(/^(pop3?|imap4?)\./i, 'smtp.')
        : outgoing?.host || '';

    // Se estiver offline e houver SMTP configurado, guarda na Fila Offline Persistente
    if (
      !options?.skipOfflineQueue &&
      typeof navigator !== 'undefined' &&
      !navigator.onLine &&
      window.electronAPI?.sendRealEmail &&
      smtpHost
    ) {
      enqueueOfflineOutbox(emailData, 'Dispositivo offline');
      return;
    }

    const smtpAccessToken = await ensureFreshAccessToken(sendingAccount);
    // Id da cópia em Enviados (também vai para o registro de envios, para não contar duas vezes)
    const localSentId = `${sendingAccount.id}-msg-${Date.now()}`;

    let sentMessageIdHeader: string | undefined = undefined;
    let sentCopyLocation: { folderKey: string; uid: number } | undefined = undefined;

    // Conta IMAP: a cópia do e-mail enviado vai também para a pasta Enviados do servidor
    const isImapSendingAccount = (incoming?.protocol || 'imap').toLowerCase() === 'imap' && Boolean(incoming?.host);
    const sentCopyConfig = isImapSendingAccount
      ? {
          protocol: 'imap',
          host: incoming!.host,
          port: incoming!.port || 993,
          secure: incoming!.security !== 'none',
          user: incoming!.username || sendingAccount.email,
          pass: incoming!.password || sendingAccount.password || '',
          accessToken: smtpAccessToken,
        }
      : undefined;

    // Disparo Real via Servidor SMTP Corporativo se configurado
    if (window.electronAPI?.sendRealEmail && smtpHost && (smtpPassword || smtpAccessToken)) {
      showToast(`Enviando mensagem via SMTP (${smtpHost})...`);
      try {
        const result = await window.electronAPI.sendRealEmail(
          {
            host: smtpHost,
            incomingHost: incoming?.host || '',
            port: outgoing?.port || 465,
            secure: (outgoing?.port || 465) === 465,
            user: smtpUser,
            pass: smtpPassword,
            accessToken: smtpAccessToken,
          },
          {
            sender: sendingAccount.displayName || sendingAccount.email,
            recipient: emailData.recipient,
            cc: emailData.cc,
            bcc: emailData.bcc,
            subject: emailData.subject,
            body: fullBody,
            html: emailData.html,
            attachments: emailData.attachments,
            trackingEnabled: Boolean(emailData.trackingEnabled),
            requestReadReceipt: Boolean(emailData.requestReadReceipt),
            inReplyTo: emailData.inReplyTo,
            references: emailData.references,
            icalEvent: emailData.icalEvent,
          },
          sentCopyConfig
        );

        if (result.success && typeof result.sentCopy?.uid === 'number') {
          sentCopyLocation = { folderKey: 'sent', uid: result.sentCopy.uid };
        }

        if (!result.success) {
          if (!options?.skipOfflineQueue && isLikelyNetworkError(result.error)) {
            enqueueOfflineOutbox(emailData, result.error);
            return;
          }
          throw new Error(result.error || 'Falha ao despachar e-mail via SMTP');
        }
        sentMessageIdHeader = result.messageId;
        soundService.play('send');
        showToast('✓ E-mail enviado com sucesso pelo servidor corporativo!');
      } catch (err: any) {
        const errMsg = err?.message || 'Verifique as credenciais da conta';
        if (!options?.skipOfflineQueue && isLikelyNetworkError(errMsg)) {
          enqueueOfflineOutbox(emailData, errMsg);
          return;
        }
        soundService.play('error');
        try {
          const failedDraft = buildFailedSendDraft({
            id: `failed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            accountId: sendingAccount.id,
            sender: sendingAccount.displayName || sendingAccount.email,
            senderEmail: sendingAccount.email,
            avatar: sendingAccount.avatar || '',
            recipient: emailData.recipient,
            cc: emailData.cc,
            bcc: emailData.bcc,
            subject: emailData.subject,
            body: fullBody,
            bodyHtml: emailData.html,
            priority: emailData.priority,
            attachments: toOutgoingEmailAttachments(localSentId, emailData.attachments),
            rawAttachments: emailData.attachments,
            errorMessage: errMsg,
          });
          setEmails((prev) => [failedDraft, ...prev]);
          const strippedDraft = stripEmailBody(failedDraft as any);
          void window.electronAPI?.storeUpsertEmails?.([
            {
              meta: strippedDraft.meta,
              body: strippedDraft.body,
              bodyHtml: strippedDraft.bodyHtml,
              hasBody: strippedDraft.hasBody,
              accountEmail: sendingAccount.email,
            },
          ]);
        } catch (draftErr) {
          console.warn('[SEND] Falha ao salvar rascunho de recuperação:', draftErr);
        }
        if (!maybeNotifyGmailRateLimit(sendingAccount, errMsg, 'send')) {
          showToast(`❌ Falha no envio SMTP (salvo em Rascunhos): ${errMsg}`, 10000);
        }
        throw err;
      }
      // Registra estatística fora do try/catch SMTP para nunca bloquear a gravação em Itens Enviados
      try {
        recordSend({
          accountId: sendingAccount.id,
          at: Date.now(),
          count: recipientsInMessage(emailData),
          messageId: sentMessageIdHeader,
          localId: localSentId,
        });
      } catch (recErr) {
        console.warn('[SEND] Falha ao registrar contador de envio:', recErr);
      }
    } else {
      soundService.play('send');
      showToast('✉️ E-mail registrado nos Itens Enviados (Modo Local)');
    }

    const isReadReceiptEnabled = Boolean(emailData.trackingEnabled || emailData.requestReadReceipt);

    let parsedRecipients: EmailItem['recipientTracking'];
    try {
      parsedRecipients = isReadReceiptEnabled
        ? [emailData.recipient, emailData.cc]
            .filter(Boolean)
            .join(',')
            .split(/[;,]/)
            .map((r) => r.trim())
            .filter(Boolean)
            .map((raw) => {
              const emailMatch = raw.match(/<([^>]+)>/) || raw.match(/([^\s<>]+@[^\s<>]+)/);
              const addr = (emailMatch ? emailMatch[1] : raw).trim();
              const cleanName = raw.replace(/<[^>]+>/g, '').replace(/["']/g, '').trim();
              const contactMatch = contacts.find((c) => c.email.trim().toLowerCase() === addr.toLowerCase());
              return {
                name: contactMatch?.name || (cleanName && cleanName !== addr ? cleanName : addr.split('@')[0] || addr),
                email: addr,
                status: 'delivered' as const,
              };
            })
        : undefined;
    } catch (rcptErr) {
      console.warn('[SEND] Falha ao interpretar destinatários de confirmação:', rcptErr);
    }

    // Arquiva cópia dos anexos enviados na pasta do app para abrir e conferir em Itens Enviados
    let sentAttachments = toOutgoingEmailAttachments(localSentId, emailData.attachments);
    if (emailData.attachments && emailData.attachments.length > 0) {
      try {
        const archivedRes = await window.electronAPI?.archiveSentAttachments?.({
          messageId: localSentId,
          attachments: emailData.attachments,
        });
        if (archivedRes?.success && archivedRes.attachments.length > 0) {
          sentAttachments = archivedRes.attachments;
        }
      } catch {}
    }

    // Dashboard de equipe: este envio foi feito neste computador (atribui ao operador da máquina)
    try {
      recordSentHere({ messageId: sentMessageIdHeader, localId: localSentId });
    } catch (sentHereErr) {
      console.warn('[SEND] Falha ao marcar envio local:', sentHereErr);
    }
    const newMail: EmailItem = {
      id: localSentId,
      accountId: sendingAccount.id,
      messageIdHeader: sentMessageIdHeader,
      sentHere: true,
      // Cópia gravada em Enviados no servidor: vincula para a sincronização não duplicar
      imapLocation: sentCopyLocation,
      inReplyToHeader: emailData.inReplyTo,
      referencesHeader: emailData.references,
      sender: sendingAccount.displayName || sendingAccount.email,
      senderEmail: sendingAccount.email,
      avatar: sendingAccount.avatar || '',
      recipient: emailData.recipient,
      cc: emailData.cc || undefined,
      bcc: emailData.bcc || undefined,
      subject: emailData.subject,
      snippet: emailData.body.slice(0, 90),
      body: fullBody,
      bodyHtml: emailData.html,
      stationery: emailData.stationery,
      timestamp: 'Agora',
      dateStr: new Date().toISOString(),
      period: 'today',
      folder: 'sent',
      priority: emailData.priority,
      isRead: true,
      hasAttachment: Boolean(sentAttachments && sentAttachments.length > 0),
      attachments: sentAttachments && sentAttachments.length > 0 ? sentAttachments : undefined,
      tags: ['Enviado'],
      trackingEnabled: isReadReceiptEnabled,
      requestReadReceipt: isReadReceiptEnabled,
      recipientTracking: parsedRecipients,
    };

    try {
      const strippedSent = stripEmailBody(newMail as any);
      void window.electronAPI?.storeUpsertEmails?.([
        {
          meta: strippedSent.meta,
          body: strippedSent.body,
          bodyHtml: strippedSent.bodyHtml,
          hasBody: strippedSent.hasBody,
          accountEmail: sendingAccount.email,
        },
      ]);
    } catch (persistErr) {
      console.warn('[SEND] Falha ao gravar envio imediatamente no banco:', persistErr);
    }

    setEmails((prev) => [newMail, ...prev]);
  };

  const handleRespondCalendarInvite = useCallback(
    async (targetEmail: EmailItem, status: RsvpStatus) => {
      const invite = targetEmail?.calendarInvite;
      if (!invite) return;

      // 1. Atualiza status RSVP localmente no e-mail e sincroniza com o Calendário local
      setEmails((prev) =>
        prev.map((e) =>
          e.id === targetEmail.id && e.calendarInvite
            ? { ...e, calendarInvite: { ...e.calendarInvite, rsvpStatus: status } }
            : e
        )
      );
      syncInviteToLocalCalendar(invite, status);

      // 2. Envia resposta RFC 5546 (METHOD:REPLY) via SMTP ao organizador
      const organizerAddr = extractCleanEmail(invite.organizerEmail || targetEmail.senderEmail || '');
      const statusLabel = getRsvpLabel(status);
      if (organizerAddr && organizerAddr.includes('@')) {
        const replyAccount =
          (targetEmail.accountId && settings.accounts?.find((a) => a.id === targetEmail.accountId)) ||
          currentAccount;
        const replyIcs = buildIcsRsvpReply({
          invite,
          attendeeEmail: replyAccount.email,
          attendeeName: replyAccount.displayName || replyAccount.email,
          status,
        });
        try {
          await dispatchEmailNow({
            recipient: organizerAddr,
            subject: `${statusLabel}: ${invite.summary}`,
            body: `${replyAccount.displayName || replyAccount.email} respondeu "${statusLabel}" ao convite "${invite.summary}" (${invite.date.split('-').reverse().join('/')} ${invite.startTime}).`,
            priority: 'medium',
            fromAccountId: replyAccount.id,
            inReplyTo: targetEmail.messageIdHeader,
            icalEvent: {
              method: 'REPLY',
              filename: 'reply.ics',
              content: replyIcs,
            },
          });
          soundService.play('pop');
          showToast(
            status === 'DECLINED'
              ? `✓ Convite recusado e resposta enviada a ${organizerAddr}.`
              : `✓ Convite marcado como "${statusLabel}", salvo no Calendário e resposta enviada!`
          );
          return;
        } catch {
          // Mantém atualização local mesmo se SMTP offline
        }
      }

      soundService.play('pop');
      showToast(
        status === 'DECLINED'
          ? '✓ Convite marcado como Recusado.'
          : `✓ Convite marcado como "${statusLabel}" e adicionado ao Calendário!`
      );
    },
    [currentAccount, settings.accounts]
  );

  const handleSendReadReceipt = useCallback(
    async (targetEmail: EmailItem) => {
      if (!targetEmail || !targetEmail.readReceiptRequestedBy) return;
      const extractValidAddr = (raw?: string): string | undefined => {
        if (!raw) return undefined;
        const cleaned = raw.replace(/^mailto:/i, '').trim();
        const bracketMatch = cleaned.match(/<([^\s<>'"]+@[^\s<>'"]+\.[^\s<>'"]+)>/);
        const match = bracketMatch?.[1] || cleaned.match(/([^\s,;<>'"]+@[^\s,;<>'"]+\.[^\s,;<>'"]+)/)?.[1];
        return match && /^[^\s@<>'"]+@[^\s@<>'"]+\.[^\s@<>'"]+$/.test(match) ? match : undefined;
      };
      const receiptRecipient =
        extractValidAddr(targetEmail.readReceiptRequestedBy) || extractValidAddr(targetEmail.senderEmail);
      if (!receiptRecipient) {
        showToast('❌ Não foi possível enviar a confirmação de leitura: endereço do solicitante inválido.');
        return;
      }
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      try {
        await dispatchEmailNow({
          recipient: receiptRecipient,
          subject: `Lida: ${targetEmail.subject}`,
          body: `Sua mensagem\n\n  Para: ${currentAccount.displayName || currentAccount.email}\n  Assunto: ${targetEmail.subject}\n\nfoi lida em ${new Date().toLocaleDateString('pt-BR')} às ${nowTime}.`,
          priority: 'medium',
          fromAccountId: targetEmail.accountId || currentAccount.id,
          trackingEnabled: false,
          requestReadReceipt: false,
        });
        setEmails((prev) =>
          prev.map((m) => (m.id === targetEmail.id ? { ...m, readReceiptSent: true } : m))
        );
        soundService.play('pop');
        showToast(`✓ Confirmação de leitura enviada para ${receiptRecipient}.`);
      } catch {}
    },
    [currentAccount]
  );

  // Correlaciona automaticamente confirmações de leitura (MDN / "Lida:" / "Read:") e respostas com os e-mails enviados
  useEffect(() => {
    const incomingList = emails.filter((e) => e.folder !== 'sent' && e.folder !== 'drafts' && e.folder !== 'outbox');
    if (incomingList.length === 0) return;

    setEmails((prev) => {
      let updatedAny = false;
      const next = prev.map((msg) => {
        if (msg.folder !== 'sent' || (!msg.trackingEnabled && !msg.requestReadReceipt)) return msg;

        const baseTracking =
          msg.recipientTracking && msg.recipientTracking.length > 0
            ? msg.recipientTracking
            : String(msg.recipient || '')
                .split(/[;,]/)
                .map((r) => r.trim())
                .filter(Boolean)
                .map((raw) => {
                  const emailMatch = raw.match(/<([^>]+)>/) || raw.match(/([^\s<>]+@[^\s<>]+)/);
                  const addr = (emailMatch ? emailMatch[1] : raw).trim();
                  const cleanName = raw.replace(/<[^>]+>/g, '').replace(/["']/g, '').trim();
                  return {
                    name: cleanName && cleanName !== addr ? cleanName : addr.split('@')[0] || addr,
                    email: addr,
                    status: 'delivered' as const,
                  };
                });

        if (baseTracking.length === 0) return msg;

        const cleanSentSubject = String(msg.subject || '')
          .replace(/^(re|enc|fw|fwd|lida|read|confirmac[aã]o de leitura):\s*/gi, '')
          .trim()
          .toLowerCase();
        const sentTimeMs = msg.dateStr ? new Date(msg.dateStr).getTime() : 0;

        let changedRecipient = false;
        const nextTracking = baseTracking.map((rec) => {
          if (rec.status === 'opened') return rec;
          const recAddr = (rec.email || '').trim().toLowerCase();
          if (!recAddr) return rec;

          const matchingIncoming = incomingList.find((inc) => {
            const incSender = (inc.senderEmail || '').trim().toLowerCase();
            if (incSender !== recAddr) return false;

            const incTimeMs = inc.dateStr ? new Date(inc.dateStr).getTime() : 0;
            if (sentTimeMs > 0 && incTimeMs > 0 && incTimeMs < sentTimeMs - 60000) {
              return false;
            }

            if (msg.messageIdHeader && inc.inReplyToHeader && msg.messageIdHeader === inc.inReplyToHeader) {
              return true;
            }

            const incSubjLower = String(inc.subject || '').trim().toLowerCase();
            const isMdnOrReplySubject =
              /^(lida|read|confirmac[aã]o de leitura|re|res):/i.test(incSubjLower) &&
              cleanSentSubject.length > 0 &&
              incSubjLower.includes(cleanSentSubject);

            const isMdnBody =
              /disposition-notification|foi lida em|was displayed on|read receipt/i.test(inc.body || '') &&
              cleanSentSubject.length > 0 &&
              String(inc.body || '').toLowerCase().includes(cleanSentSubject);

            return isMdnOrReplySubject || isMdnBody;
          });

          if (matchingIncoming) {
            changedRecipient = true;
            const openedTime =
              matchingIncoming.dateStr
                ? new Date(matchingIncoming.dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : matchingIncoming.timestamp || 'Lido';
            return {
              ...rec,
              status: 'opened' as const,
              openedAt: openedTime,
              openedDateStr: matchingIncoming.dateStr,
            };
          }
          return rec;
        });

        if (changedRecipient) {
          updatedAny = true;
          return {
            ...msg,
            recipientTracking: nextTracking,
          };
        }
        return msg;
      });

      return updatedAny ? next : prev;
    });
  }, [emails.length]);

  const dispatchEmailNowRef = useRef(dispatchEmailNow);
  dispatchEmailNowRef.current = dispatchEmailNow;

  const flushOfflineOutbox = useCallback(async () => {
    const queue = offlineOutboxRef.current;
    if (queue.length === 0) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    setIsFlushingOutbox(true);
    let sentCount = 0;
    try {
      for (const item of queue) {
        try {
          await dispatchEmailNowRef.current(item.payload, { skipOfflineQueue: true });
          sentCount++;
          setOfflineOutboxQueue((prev) => prev.filter((q) => q.id !== item.id));
          setEmails((prev) => prev.filter((e) => e.id !== item.id));
        } catch (err: any) {
          setOfflineOutboxQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, retries: q.retries + 1, lastError: err?.message || 'Erro de rede' }
                : q
            )
          );
        }
      }
      if (sentCount > 0) {
        showToast(`✓ Fila Offline: ${sentCount} e-mail(s) enviado(s) automaticamente!`);
      }
    } finally {
      setIsFlushingOutbox(false);
    }
  }, []);

  // Monitora conectividade (online/offline) e reenvia Fila Offline automaticamente ao reconectar
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (offlineOutboxRef.current.length > 0) {
        showToast('🌐 Conexão restabelecida — enviando fila da Caixa de Saída...');
        void flushOfflineOutbox();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      showToast('📡 Modo Offline detectado — novos envios serão guardados na Caixa de Saída.');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const retryTimer = window.setInterval(() => {
      if (
        typeof navigator !== 'undefined' &&
        navigator.onLine &&
        offlineOutboxRef.current.some((q) => q.retries < 10)
      ) {
        void flushOfflineOutbox();
      }
    }, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(retryTimer);
    };
  }, [flushOfflineOutbox]);
  const pendingUndoSendRef = useRef(pendingUndoSend);
  pendingUndoSendRef.current = pendingUndoSend;
  const scheduledEmailsRef = useRef(scheduledEmails);
  scheduledEmailsRef.current = scheduledEmails;
  const handleSyncAllRef = useRef(handleSyncAll);
  handleSyncAllRef.current = handleSyncAll;

  // ==========================================
  // Bloqueio do Anectta com PIN (opcional — desligado por padrão)
  // ==========================================
  const [appLock, setAppLock] = useState<AppLockConfig>(() => loadAppLock());
  const [isLocked, setIsLocked] = useState<boolean>(() => loadAppLock().enabled);
  const isLockedRef = useRef(isLocked);
  isLockedRef.current = isLocked;
  const lastActivityRef = useRef(Date.now());

  useEffect(() => {
    const reload = () => {
      const cfg = loadAppLock();
      setAppLock(cfg);
      if (!cfg.enabled) setIsLocked(false);
    };
    const lockNow = () => {
      if (loadAppLock().enabled) setIsLocked(true);
    };
    window.addEventListener(APP_LOCK_EVENT, reload);
    window.addEventListener('anectta:lock-now', lockNow);
    return () => {
      window.removeEventListener(APP_LOCK_EVENT, reload);
      window.removeEventListener('anectta:lock-now', lockNow);
    };
  }, []);

  // Bloqueia depois de X minutos parado, ao minimizar (se escolhido) e pelo atalho Ctrl+Shift+L
  useEffect(() => {
    if (!appLock.enabled) return;
    /** Passou do tempo parado? Confere ANTES de registrar a nova atividade. */
    const idleExpired = () =>
      appLock.idleMinutes > 0 &&
      !isLockedRef.current &&
      Date.now() - lastActivityRef.current >= appLock.idleMinutes * 60_000;
    const checkIdle = () => {
      if (idleExpired()) setIsLocked(true);
    };
    const touch = () => {
      // Quem volta depois do limite e mexe o mouse não pode "zerar" o tempo sem passar pelo bloqueio
      if (idleExpired()) setIsLocked(true);
      lastActivityRef.current = Date.now();
    };
    const onKey = (e: KeyboardEvent) => {
      touch();
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setIsLocked(true);
      }
    };
    // Janela minimizada/oculta e depois restaurada: o relógio interno pode ter atrasado,
    // então confere na hora em que ela volta (e tranca ao minimizar, se escolhido).
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (appLock.lockOnMinimize) setIsLocked(true);
      } else {
        checkIdle();
      }
    };
    window.addEventListener('mousemove', touch, { passive: true });
    window.addEventListener('mousedown', touch, { passive: true });
    window.addEventListener('wheel', touch, { passive: true });
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('focus', checkIdle);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = setInterval(checkIdle, 15_000);
    return () => {
      window.removeEventListener('mousemove', touch);
      window.removeEventListener('mousedown', touch);
      window.removeEventListener('wheel', touch);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('focus', checkIdle);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
    };
  }, [appLock.enabled, appLock.idleMinutes, appLock.lockOnMinimize]);

  /** Saída 3: confere a senha de uma conta de e-mail direto no servidor. */
  const handleLockTestPassword = async (accountId: string, password: string) => {
    const acc =
      (settings.accounts || []).find((a) => a.id === accountId) ||
      (settings.account?.id === accountId ? settings.account : undefined);
    if (!acc) return { ok: false, message: 'Conta não encontrada.' };
    if (!window.electronAPI?.testImapConnection) {
      return { ok: false, message: 'Disponível no aplicativo instalado (no navegador não há conexão com o servidor).' };
    }
    const inc = acc.incomingServer;
    try {
      const res = await window.electronAPI.testImapConnection({
        protocol: inc.protocol || 'imap',
        host: inc.host,
        port: inc.port,
        secure: inc.security !== 'none',
        user: inc.username || acc.email,
        pass: password,
      });
      return res.success ? { ok: true } : { ok: false, message: 'Senha incorreta ou servidor indisponível.' };
    } catch {
      return { ok: false, message: 'Não foi possível falar com o servidor de e-mail. Verifique a internet.' };
    }
  };

  /** Saída 4: envia o código de liberação ao gestor (pela conta do próprio usuário) e avisa o usuário. */
  const handleLockSendManagerCode = async (code: string) => {
    const managerEmail = loadAppLock().managerEmail;
    if (!managerEmail) return { ok: false, message: 'Nenhum e-mail de gestor configurado.' };
    const me = currentAccount?.email || settings.account?.email || '';
    const when = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    try {
      await dispatchEmailNowRef.current(
        {
          recipient: managerEmail,
          subject: 'alloM@il: pedido de liberação do bloqueio',
          body:
            `Olá,\n\n${me || 'Um colaborador'} pediu um código para liberar o bloqueio do alloM@il em ${when}.\n\n` +
            `Código de liberação: ${code}\n(válido por 15 minutos, uso único)\n\n` +
            `IMPORTANTE: só repasse este código se você confirmou com ${me || 'o colaborador'} que foi realmente essa pessoa ` +
            'quem pediu (por telefone, Teams ou pessoalmente). Se não foi, ignore este e-mail e avise o TI.\n\nalloM@il',
          priority: 'high',
          signature: '',
        },
        { skipOfflineQueue: true }
      );
      if (me) {
        void dispatchEmailNowRef
          .current(
            {
              recipient: me,
              subject: 'alloM@il: pedido de liberação enviado ao gestor',
              body:
                `Foi pedido ao gestor (${managerEmail}) um código para liberar o bloqueio do alloM@il em ${when}.\n\n` +
                'Se não foi você, avise o seu gestor e o TI.',
              priority: 'medium',
              signature: '',
            },
            { skipOfflineQueue: true }
          )
          .catch(() => {});
      }
      return { ok: true };
    } catch {
      return { ok: false, message: 'Não foi possível enviar o pedido ao gestor. Verifique a internet e tente de novo.' };
    }
  };

  // Astro — Resumo do dia: abre sozinho uma vez por dia, se houver algo (e o app não estiver bloqueado)
  const astroDailyHasContent =
    astroAgenda.needsReply.length +
      astroAgenda.awaitingAnswer.length +
      astroDaily.payments.length +
      astroDaily.meetings.length +
      astroDaily.vipUnread.length >
    0;
  useEffect(() => {
    if (!(settings.appearance?.astroDailyEnabled ?? true) || isLocked || dailyShownToday()) return;
    if (!astroDailyHasContent) return;
    const t = setTimeout(() => {
      if (dailyShownToday()) return;
      markDailyShown();
      setIsAstroDailyOpen(true);
    }, 4000);
    return () => clearTimeout(t);
  }, [astroDailyHasContent, isLocked, settings.appearance?.astroDailyEnabled]);

  // ==========================================
  // Aviso de novo e-mail (janela no canto da tela + som escolhido nas Configurações)
  // ==========================================
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const notifyNewMailRef = useRef<(list: EmailItem[]) => void>(() => {});
  notifyNewMailRef.current = (list: EmailItem[]) => {
    const conf = settings.notifications;
    if (conf && conf.notificationsEnabled === false) return;
    if (isQuietNow(conf?.quietHours)) return;
    // Confere de novo no estado atual: regras/filtro de spam podem ter tirado da Entrada,
    // e o usuário pode já ter lido
    const ids = new Set(list.map((e) => e.id));
    const still = emailsRef.current.filter((e) => ids.has(e.id) && e.folder === 'inbox' && !e.isRead);
    const built = buildNewMailNotice(still);
    if (!built) return;
    // App bloqueado: o aviso não mostra remetente, assunto nem trecho
    const notice = isLockedRef.current
      ? { ...built, sender: 'alloM@il', senderEmail: undefined, avatar: undefined, subject: built.count > 1 ? `${built.count} novos e-mails` : 'Novo e-mail', snippet: undefined }
      : built.count === 1 && built.senderEmail && vipsRef.current.has(built.senderEmail.trim().toLowerCase())
      ? { ...built, sender: `⭐ VIP · ${built.sender}` }
      : built;
    // "Silencioso" não toca nada; "Padrão do Tema" usa o som do tema
    soundService.playNotificationPreset(conf?.notificationSound || 'theme');
    void window.electronAPI?.showNotifier?.(notice);
  };

  // Clique no aviso: abre o app já no e-mail (trocando de conta, se preciso)
  const handleSelectAccountRef = useRef(handleSelectAccount);
  handleSelectAccountRef.current = handleSelectAccount;
  const notificationTargetRef = useRef<string | null>(null);
  useEffect(() => {
    const off = window.electronAPI?.onNotificationEmailClicked?.((emailId: string) => {
      const target = emailsRef.current.find((e) => e.id === emailId);
      if (!target) return;
      setActiveModule('mail');
      const unified = settingsRef.current.activeAccountId === '__unified__';
      if (!unified && target.accountId && target.accountId !== settingsRef.current.activeAccountId) {
        handleSelectAccountRef.current(target.accountId);
      }
      setCurrentFolder(target.folder);
      notificationTargetRef.current = emailId;
    });
    return () => off?.();
  }, []);
  // Seleciona o e-mail depois que a troca de conta/pasta foi aplicada
  useEffect(() => {
    const id = notificationTargetRef.current;
    if (!id) return;
    notificationTargetRef.current = null;
    setSelectedEmailId(id);
    setEmails((prev) => prev.map((e) => (e.id === id && !e.isRead ? { ...e, isRead: true } : e)));
  });

  // Download completo automático de todas as pastas (substitui "Carregar +150" / "Baixar todas")
  // Contas marcadas como Arquivo (`archiveOnly`) nunca participam do download nem da sincronização IMAP.
  const mailBackfill = useMailBackfill({
    accounts: (settings.accounts && settings.accounts.length > 0 ? settings.accounts : [currentAccount]).filter(
      (a) => !a.archiveOnly
    ),
    customFolders,
    emailsRef,
    setEmails,
    serverFolderTotals,
    setServerFolderTotals,
    ensureFreshAccessToken,
    loadDeletedEmailIds,
    rememberDeletedEmailIds,
    isAccountPaused: (accountId) => importingAccountIdsRef.current.has(accountId),
  });
  startBackfillRef.current = () => void mailBackfill.start();

  // IMAP: o que o usuário faz no app (mover, excluir, lido, estrela) é refletido no servidor
  const imapServerSync = useImapServerSync({
    emails,
    setEmails,
    accounts: (settings.accounts && settings.accounts.length > 0 ? settings.accounts : [currentAccount]).filter(
      (a) => !a.archiveOnly
    ),
    customFolders,
    getImapConfig: async (acc) => {
      if (acc.archiveOnly) return null;
      const incoming = acc.incomingServer;
      if ((incoming?.protocol || 'imap').toLowerCase() !== 'imap' || !incoming?.host) return null;
      const user = incoming.username || acc.email;
      const pass = incoming.password || acc.password || '';
      const accessToken = await ensureFreshAccessToken(acc);
      if (!user || (!pass && !accessToken)) return null;
      return {
        protocol: 'imap',
        host: incoming.host,
        port: incoming.port || 993,
        secure: incoming.security !== 'none',
        user,
        pass,
        accessToken,
      };
    },
    showToast,
    requestBackgroundSync: () => {
      setTimeout(() => {
        void handleSyncAllRef.current({ background: true });
      }, 1500);
    },
  });
  imapServerSyncRef.current = imapServerSync;

  // Ao fechar o aplicativo: executa envio e recebimento antes de encerrar totalmente (inclusive da bandeja)
  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.onPrepareClose) return;

    const off = api.onPrepareClose(async () => {
      if (closingInProgressRef.current) return;
      closingInProgressRef.current = true;
      setIsClosingSync(true);

      const timeoutPromise = new Promise<void>((resolve) => setTimeout(resolve, 15000));

      const performSendAndReceive = async () => {
        try {
          // 1. Dispara imediatamente qualquer e-mail na contagem de "Desfazer Envio"
          if (pendingUndoSendRef.current) {
            if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
            const payloadToSend = pendingUndoSendRef.current.payload;
            setPendingUndoSend(null);
            await dispatchEmailNowRef.current(payloadToSend).catch((err) => {
              console.warn('[SEND] Falha no despacho ao encerrar (Desfazer Envio):', err);
            });
          }

          // 2. Dispara e-mails agendados que já venceram (de um envio em lotes, só um lote por vez)
          const { due } = takeDueScheduledRef.current();
          for (const item of due) {
            await dispatchEmailNowRef.current(item.payload).catch((err) => {
              console.warn('[SEND] Falha no despacho ao encerrar (Agendado):', err);
            });
          }

          // 3. Executa envio/recebimento completo das contas
          if (syncPromiseRef.current) {
            await syncPromiseRef.current.catch(() => {});
          } else {
            await handleSyncAllRef.current({ silent: true });
          }
        } catch (err) {
          console.warn('[APP] Erro durante envio/recebimento ao fechar:', err);
        }
      };

      await Promise.race([performSendAndReceive(), timeoutPromise]);
      // Grava o que estiver pendente (cache, índice, cópias .pst/.mbox) antes de encerrar
      await Promise.race([
        mailPersistenceRef.current.flushAll(),
        new Promise<void>((resolve) => setTimeout(resolve, 4000)),
      ]);
      // Dashboard de equipe: último envio das métricas para a pasta da rede (se estiver ligado)
      await Promise.race([
        exportMetricsRef.current().catch(() => {}),
        new Promise<void>((resolve) => setTimeout(resolve, 6000)),
      ]);
      api.confirmAppClose?.();
    });

    return () => {
      off?.();
    };
  }, []);

  // Timer do Undo Send (contagem regressiva de 8 segundos)
  useEffect(() => {
    if (!pendingUndoSend) return;
    if (pendingUndoSend.secondsLeft <= 0) {
      const payloadToSend = pendingUndoSend.payload;
      setPendingUndoSend(null);
      dispatchEmailNowRef.current(payloadToSend).catch((err) => {
        console.warn('[SEND] Falha no despacho após contagem:', err);
      });
      return;
    }
    undoTimerRef.current = window.setTimeout(() => {
      setPendingUndoSend((prev) =>
        prev ? { ...prev, secondsLeft: prev.secondsLeft - 1 } : null
      );
    }, 1000);
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, [pendingUndoSend]);

  /** Item da Caixa de Saída de um envio agendado (comum ou lote de envio em massa). */
  const outboxItemFor = (id: string, payload: OutgoingEmailPayload, when: number, batch?: BatchMeta): EmailItem => {
    const sendingAccount =
      (payload.fromAccountId && settings.accounts?.find((a) => a.id === payload.fromAccountId)) || currentAccount;
    const whenStr = new Date(when).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    const label = batch ? batchLabel(batch, when) : `Agendado ${whenStr}`;
    return {
      id,
      accountId: sendingAccount.id,
      sender: sendingAccount.displayName || sendingAccount.email,
      senderEmail: sendingAccount.email,
      avatar: sendingAccount.avatar || '',
      recipient: payload.recipient,
      cc: payload.cc || undefined,
      bcc: payload.bcc || undefined,
      subject: `[${label}] ${payload.subject}`,
      snippet: payload.body.slice(0, 90),
      body: payload.body,
      bodyHtml: payload.html,
      timestamp: whenStr,
      period: 'today',
      folder: 'outbox',
      priority: payload.priority,
      isRead: true,
      hasAttachment: Boolean(payload.attachments && payload.attachments.length > 0),
      attachments: toOutgoingEmailAttachments(id, payload.attachments),
      tags: [label],
    };
  };

  /**
   * Tira da fila os agendados que podem sair agora. De um envio em lotes sai um lote por vez;
   * os seguintes são reagendados para manter o intervalo (e o horário na Caixa de Saída acompanha).
   */
  /** Uso e limites de envio da conta (últimas 24 h / última hora; IMAP inclui a pasta Enviados do servidor). */
  const getSendUsage = (accountId?: string): SendUsageInfo | null => {
    const account = (accountId && settings.accounts?.find((a) => a.id === accountId)) || currentAccount;
    if (!account?.email) return null;
    return sendUsageFor(account, settings.sending, sendLogRef.current, emailsRef.current);
  };
  const getSendUsageRef = useRef(getSendUsage);
  getSendUsageRef.current = getSendUsage;

  const takeDueScheduledNow = () => {
    const now = Date.now();
    const taken = takeDueScheduled(scheduledEmailsRef.current, now);
    let remaining = taken.remaining;
    const rescheduled = [...taken.rescheduled];
    // Lotes: só saem se couberem no limite da conta agora (outros envios podem ter acontecido nesse meio-tempo)
    const due: ScheduledEmailItem[] = [];
    const sendingNow = new Map<string, Array<{ at: number; count: number }>>();
    for (const item of taken.due) {
      const accId = item.payload.fromAccountId || currentAccount.id;
      const usage = item.batch ? getSendUsageRef.current(accId) : null;
      const count = recipientsInMessage(item.payload);
      if (!item.batch || !usage || !usage.limitsEnabled) {
        due.push(item);
        continue;
      }
      const extra = sendingNow.get(accId) || [];
      const at = earliestFit([...usage.entries, ...extra], count, now, limitWindows(usage));
      if (at <= now) {
        due.push(item);
        sendingNow.set(accId, [...extra, { at: now, count }]);
        continue;
      }
      // Não cabe agora: este lote e os seguintes do mesmo envio esperam a vez
      const groupId = item.batch.groupId;
      const group = [item, ...remaining.filter((r) => r.batch?.groupId === groupId && r.batch.index > item.batch!.index)].sort(
        (a, b) => a.batch!.index - b.batch!.index
      );
      const shifted = group.map((g, k) => ({
        ...g,
        scheduledAt: Math.max(g.scheduledAt, at + k * g.batch!.intervalMs),
        batch: { ...g.batch!, waitingLimit: true },
      }));
      const shiftedIds = new Set(shifted.map((g) => g.id));
      remaining = [...remaining.filter((r) => !shiftedIds.has(r.id)), ...shifted];
      rescheduled.push(...shifted);
    }
    if (due.length === 0 && rescheduled.length === 0) return { due };
    scheduledEmailsRef.current = remaining;
    setScheduledEmails(remaining);
    const dueIds = new Set(due.map((d) => d.id));
    const moved = new Map(rescheduled.map((r) => [r.id, r]));
    setEmails((prev) =>
      prev
        .filter((e) => !dueIds.has(e.id))
        .map((e) => {
          const r = moved.get(e.id);
          return r ? outboxItemFor(r.id, r.payload, r.scheduledAt, r.batch) : e;
        })
    );
    return { due };
  };
  const takeDueScheduledRef = useRef(takeDueScheduledNow);
  takeDueScheduledRef.current = takeDueScheduledNow;

  // Todo envio agendado (ou lote) aparece na Caixa de Saída, mesmo se o item visível se perdeu
  // (ex.: o app fechou antes de gravar): assim dá para ver e cancelar
  useEffect(() => {
    if (scheduledEmails.length === 0) return;
    const ids = new Set(emails.map((e) => e.id));
    const missing = scheduledEmails.filter((s) => !ids.has(s.id));
    if (missing.length === 0) return;
    setEmails((prev) => {
      const have = new Set(prev.map((e) => e.id));
      const add = missing
        .filter((m) => !have.has(m.id))
        .map((m) => outboxItemFor(m.id, m.payload, m.scheduledAt, m.batch));
      return add.length > 0 ? [...add, ...prev] : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduledEmails, emails]);

  // Processador da fila de e-mails agendados (Send Later e lotes de envio em massa)
  useEffect(() => {
    if (scheduledEmails.length === 0) return;
    const interval = window.setInterval(() => {
      const { due } = takeDueScheduledRef.current();
      for (const item of due) {
        dispatchEmailNowRef.current(item.payload).catch((err) => {
          console.warn('[SEND] Falha no despacho de item agendado:', err);
        });
      }
    }, 5000);
    return () => window.clearInterval(interval);
  }, [scheduledEmails]);

  /** Cancela todos os lotes ainda não enviados de um envio em massa. */
  const cancelBatchGroup = (groupId: string) => {
    const ids = new Set(scheduledEmailsRef.current.filter((s) => s.batch?.groupId === groupId).map((s) => s.id));
    if (ids.size === 0) return 0;
    scheduledEmailsRef.current = scheduledEmailsRef.current.filter((s) => !ids.has(s.id));
    setScheduledEmails((prev) => prev.filter((s) => !ids.has(s.id)));
    setEmails((prev) => prev.filter((e) => !ids.has(e.id)));
    return ids.size;
  };

  const handleUndoSend = () => {
    if (!pendingUndoSend) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    // Envio em lotes: cancela também os lotes seguintes e devolve a mensagem com todos os destinatários
    if (pendingUndoSend.batchGroupId) cancelBatchGroup(pendingUndoSend.batchGroupId);
    const payload = pendingUndoSend.fullPayload || pendingUndoSend.payload;
    setPendingUndoSend(null);
    setComposeDraftId(undefined);
    setComposeDefaults({
      recipient: payload.recipient,
      cc: payload.cc || '',
      bcc: payload.bcc || '',
      subject: payload.subject,
      body: payload.body,
      bodyHtml: payload.editorHtml || '',
      attachments: payload.attachments ? [...payload.attachments] : undefined,
      inReplyTo: payload.inReplyTo,
      references: payload.references,
      replyContext: undefined,
      replyMode: undefined,
    });
    openFreshComposeWindow();
    soundService.play('pop');
    showToast('↩️ Envio cancelado! Mensagem restaurada para edição.');
  };

  const handleSendNowFromUndo = () => {
    if (!pendingUndoSend) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const { payload } = pendingUndoSend;
    setPendingUndoSend(null);
    dispatchEmailNowRef.current(payload).catch((err) => {
      console.warn('[SEND] Falha no despacho imediato do Undo:', err);
    });
  };

  const handleSendEmail = async (incoming: OutgoingEmailPayload) => {
    const targetSenderAcc =
      (incoming.fromAccountId && settings.accounts?.find((a) => a.id === incoming.fromAccountId)) ||
      currentAccount;
    if (targetSenderAcc.archiveOnly) {
      throw new Error('Contas Arquivo operam somente para consulta e não podem enviar e-mails.');
    }
    // Astro: aprende com a diferença entre o rascunho sugerido e o que você enviou
    recordAstroFeedback(incoming);
    const { massBatch, ...emailData } = incoming;
    const undoSecondsRaw = Math.min(30, Math.max(0, Number(settings.sending?.undoSendSeconds ?? 8)));
    const undoSeconds = Number.isFinite(undoSecondsRaw) ? undoSecondsRaw : 8;
    const isScheduled = Boolean(emailData.scheduledAt && emailData.scheduledAt > Date.now());

    /** Se já houver outro "Desfazer envio" pendente, despacha o anterior imediatamente. */
    const flushPendingUndo = () => {
      if (!pendingUndoSend) return;
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      const prevPayload = pendingUndoSend.payload;
      setPendingUndoSend(null);
      dispatchEmailNowRef.current(prevPayload).catch((err) => {
        console.warn('[SEND] Falha ao despachar envio pendente:', err);
      });
    };

    // 0. Envio em massa em lotes: cada lote é uma mensagem separada, um a cada X segundos
    if (massBatch) {
      const usage = getSendUsage(emailData.fromAccountId || currentAccount.id);
      // Lote nunca maior que o máximo de destinatários por mensagem do provedor
      const batchSize = Math.max(1, Math.min(massBatch.batchSize, usage?.perMessage ?? Number.MAX_SAFE_INTEGER));
      const plan = planBatches(
        { to: emailData.recipient, cc: emailData.cc || '', bcc: emailData.bcc || '' },
        batchSize
      );
      const intervalMs = massBatch.intervalSeconds * 1000;
      const startAt = isScheduled ? emailData.scheduledAt! : Date.now() + undoSeconds * 1000;
      // Horário de cada lote: um a cada intervalo, mas nenhum antes de caber no limite da conta
      const times = planBatchTimes(
        plan.map((p) => recipientsInMessage({ recipient: p.to, cc: p.cc, bcc: p.bcc })),
        startAt,
        intervalMs,
        usage?.entries ?? [],
        usage && usage.limitsEnabled ? limitWindows(usage) : []
      );
      const firstDelayed = times.length > 0 && times[0] > startAt;
      if (plan.length > 1 || firstDelayed) {
        const groupId = `mass-${Date.now()}`;
        const total = plan.length;
        const payloads: OutgoingEmailPayload[] = plan.map((p) => ({
          ...emailData,
          recipient: p.to,
          cc: p.cc || undefined,
          bcc: p.bcc || undefined,
          scheduledAt: undefined,
        }));
        // O 1º lote sai pelo envio normal (com "Desfazer"), a não ser que a mensagem seja agendada
        // ou que ele tenha de esperar o limite da conta
        const firstScheduled = isScheduled || firstDelayed ? 0 : 1;
        const items: ScheduledEmailItem[] = payloads.slice(firstScheduled).map((payload, k) => {
          const index = firstScheduled + k + 1;
          const at = times[index - 1];
          const waitingLimit = at > startAt + (index - 1) * intervalMs + 1000;
          return {
            id: `sched-${groupId}-${index}`,
            scheduledAt: at,
            payload,
            batch: { groupId, index, total, intervalMs, waitingLimit },
          };
        });
        scheduledEmailsRef.current = [...scheduledEmailsRef.current, ...items];
        setScheduledEmails((prev) => [...prev, ...items]);
        setEmails((prev) => [...items.map((s) => outboxItemFor(s.id, s.payload, s.scheduledAt, s.batch)), ...prev]);
        soundService.play('pop');
        if (firstScheduled === 1) {
          flushPendingUndo();
          setPendingUndoSend({ payload: payloads[0], secondsLeft: undoSeconds, batchGroupId: groupId, fullPayload: emailData });
        }
        const waiting = items.filter((i) => i.batch?.waitingLimit);
        if (waiting.length > 0) {
          const first = new Date(waiting[0].scheduledAt).toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          });
          showToast(
            `📦 ${total > 1 ? `${total} lotes` : 'Envio'}: ${waiting.length} ${waiting.length === 1 ? 'espera' : 'esperam'} o limite de envio da conta (a partir de ${first}). Acompanhe na Caixa de Saída.`
          );
          return;
        }
        const every = massBatch.intervalSeconds >= 120 ? `${Math.round(massBatch.intervalSeconds / 60)} min` : `${massBatch.intervalSeconds} s`;
        showToast(
          `📦 Envio em ${total} lotes de até ${batchSize} destinatários, um a cada ${every}${
            isScheduled ? ', a partir do horário agendado' : ''
          }. Acompanhe na Caixa de Saída.`
        );
        return;
      }
      // Coube em um lote só: segue como envio normal
    }

    // 1. Se for envio agendado (Send Later)
    if (isScheduled) {
      const schedId = `sched-${Date.now()}`;
      const item: ScheduledEmailItem = { id: schedId, scheduledAt: emailData.scheduledAt!, payload: emailData };
      setScheduledEmails((prev) => [...prev, item]);
      const outboxMail = outboxItemFor(schedId, emailData, emailData.scheduledAt!);
      setEmails((prev) => [outboxMail, ...prev]);
      soundService.play('pop');
      showToast(`🕒 E-mail agendado para ${outboxMail.timestamp} (Caixa de Saída)`);
      return;
    }

    // 2. Se já houver outro Undo Send pendente, despacha o anterior imediatamente
    flushPendingUndo();

    // 3. Inicia contagem de Undo Send (configurável em Configurações; 0 envia na hora)
    soundService.play('pop');
    setPendingUndoSend({
      payload: emailData,
      secondsLeft: undoSeconds,
    });
  };

  // Atalho F9: enviar/receber todas as pastas
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F9' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        e.preventDefault();
        void handleSyncAll();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSyncAll]);

  // Keyboard navigation
  const handleNextEmail = useCallback(() => {
    if (!currentFolderEmails.length) return;
    const currentIndex = currentFolderEmails.findIndex(
      (e) => e.id === selectedEmailId
    );
    if (currentIndex < currentFolderEmails.length - 1) {
      handleSelectEmail(currentFolderEmails[currentIndex + 1].id);
    }
  }, [currentFolderEmails, selectedEmailId]);

  const handlePrevEmail = useCallback(() => {
    if (!currentFolderEmails.length) return;
    const currentIndex = currentFolderEmails.findIndex(
      (e) => e.id === selectedEmailId
    );
    if (currentIndex > 0) {
      handleSelectEmail(currentFolderEmails[currentIndex - 1].id);
    }
  }, [currentFolderEmails, selectedEmailId]);

  useEffect(() => {
    if (isComposeOpen) {
      setIsComposeMinimized(false);
      setActiveFloatingWindow('compose');
    }
  }, [isComposeOpen]);

  /** Botões de ação dos artigos da Central de Ajuda (o painel continua aberto para o usuário voltar). */
  const handleHelpAction = (action: HelpAction) => {
    if (action.kind === 'settings') {
      if (isSettingsOpen) {
        // Já aberto: só troca de aba, sem descartar o que a pessoa estava editando.
        setSettingsNavigate({ tab: action.tab, nonce: Date.now() });
      } else {
        setSettingsInitialTab(action.tab);
        setIsSettingsOpen(true);
      }
    } else if (action.kind === 'wizard') {
      setIsSetupWizardOpen(true);
    } else if (action.kind === 'rules') {
      setIsRulesModalOpen(true);
    }
  };

  /** "Falar com o suporte" da Central de Ajuda: e-mail já endereçado, com o tema pesquisado/lido. */
  const handleHelpContactSupport = (topic?: string) => {
    const subject = topic ? `[Ajuda] alloM@il — ${topic}` : '[Ajuda] alloM@il';
    const body =
      'Olá equipe de suporte,\n\n' +
      (topic ? `Procurei ajuda sobre: ${topic}\n\n` : '') +
      'Descreva sua dúvida abaixo:\n\n';
    setComposeDraftId(undefined);
    setComposeAccountId(undefined);
    setComposeDefaults({ recipient: 'suporte@anectta.com.br', cc: '', bcc: '', subject, body, bodyHtml: '', inReplyTo: undefined, references: undefined, replyContext: undefined, replyMode: undefined });
    openFreshComposeWindow();
  };

  useKeyboardShortcuts({
    disabled: isSettingsOpen || (isComposeOpen && !isComposeMinimized) || isLocked,
    onOpenCommandPalette: () => {
      emailListRef.current?.focusSearch();
    },
    onOpenSkins: () => {
      setSettingsInitialTab('appearance');
      setIsSettingsOpen(true);
    },
    onCompose: () => {
      setComposeDraftId(undefined);
      setComposeAccountId(undefined);
      setComposeDefaults({ recipient: '', cc: '', bcc: '', subject: '', body: '', bodyHtml: '', inReplyTo: undefined, references: undefined, replyContext: undefined, replyMode: undefined });
      openFreshComposeWindow();
    },
    onArchive: () => handleArchive(),
    onSnooze: () => handleSnooze(),
    onDelete: () => handleDelete(),
    onFocusSearch: () => emailListRef.current?.focusSearch(),
    onNextEmail: handleNextEmail,
    onPrevEmail: handlePrevEmail,
    onExtendSelectionDown: () => emailListRef.current?.extendSelectionDown(),
    onExtendSelectionUp: () => emailListRef.current?.extendSelectionUp(),
    onToggleMinimalLayout: handleToggleMinimalLayout,
    onToggleHelp: () => {
      if (isLocked) return;
      if (isHelpOpen) {
        setIsHelpOpen(false);
        return;
      }
      // F1 abre a ajuda da tela em uso (sem fechar o que está aberto).
      const target = resolveContextualHelp({
        isSetupWizardOpen,
        isRulesOpen: isRulesModalOpen,
        settingsTab: isSettingsOpen ? settingsActiveTabRef.current : null,
        isComposeOpen: isComposeOpen && !isComposeMinimized,
        activeModule,
        currentFolder,
      });
      openHelp(target || undefined);
    },
    onEscape: () => {
      setIsCommandPaletteOpen(false);
      if (!isComposeMinimized) setIsComposeOpen(false);
      setIsSettingsOpen(false);
      setSearchQuery('');
      if (selectedEmailIds.length > 0) setSelectedEmailIds([]);
    },
  });

  const activeFolderTitle = useMemo(() => {
    if (activeModule === 'calendar') return 'Calendário';
    if (activeModule === 'contacts') return 'Contatos';
    if (activeModule === 'tasks') return 'Tarefas';
    if (activeModule === 'stats') return 'Estatísticas & Produtividade';
    if (activeModule === 'webapp' && activeWebApp) return activeWebApp.name;
    if (isUnifiedView && currentFolder === 'inbox') return 'Caixa de Entrada Unificada';
    const map: Record<string, string> = {
      inbox: 'Caixa de Entrada',
      favorites: 'Favoritos',
      tasks: 'Tarefas',
      reading_list: 'Lista de leitura',
      important: 'Importante',
      sent: 'Itens Enviados',
      junk: 'Lixo eletrônico',
      outbox: 'Caixa de Saída',
      trash: 'Itens Excluídos',
      drafts: 'Rascunhos',
      archive: 'Arquivados',
      snooze: 'Snoozed (Adiados)',
      search_folders: 'Pastas de Pesquisa',
    };
    return (
      map[currentFolder] ||
      customFolders.find((f) => f.id === currentFolder)?.name ||
      'Caixa de Entrada'
    );
  }, [activeModule, activeWebApp, currentFolder, customFolders, isUnifiedView]);

  return (
    <HelpContext.Provider value={helpContextValue}>
    <div className="h-screen w-screen flex overflow-hidden font-sans bg-[#162231] text-slate-100">
      {/* Left Full-Height Dark Navy Sidebar (Mockup Style) */}
      {!isMinimalLayout && (
        <>
          <Sidebar
        currentFolder={currentFolder}
        onSelectFolder={(folder, accId) => {
          setActiveModule('mail');
          handleSelectFolder(folder, accId);
        }}
        onOpenAccountSettings={() => {
          setSettingsInitialTab('account');
          setIsSettingsOpen(true);
        }}
        onOpenSetupWizard={() => setIsSetupWizardOpen(true)}
        onCompose={() => {
          setComposeDraftId(undefined);
          setComposeAccountId(undefined);
          setComposeDefaults({ recipient: '', cc: '', bcc: '', subject: '', body: '', bodyHtml: '', inReplyTo: undefined, references: undefined, replyContext: undefined, replyMode: undefined });
          openFreshComposeWindow();
        }}
        unreadCounts={unreadCounts}
        folderCounts={folderTotalCounts}
        activeAccount={activeAccount}
        accountProtocol={currentAccount.incomingServer?.protocol || 'imap'}
        accounts={settings.accounts}
        activeAccountId={settings.activeAccountId}
        onSelectAccount={handleSelectAccount}
        onReorderAccounts={handleReorderAccounts}
        emails={emails}
        cloudQuota={accountQuotas[currentAccount.id]}
        width={sidebarWidth}
        customFolders={customFolders}
        favoriteFolders={favoriteFolders}
        onCreateFolder={handleCreateFolder}
        onDropEmails={handleDropEmailsOnFolder}
        onRenameFolder={handleRenameFolder}
        onCopyFolder={handleCopyFolder}
        onMoveFolder={handleMoveFolder}
        onDeleteFolder={handleDeleteFolder}
        onMarkAllAsRead={handleMarkAllAsRead}
        onEmptyFolder={handleEmptyFolder}
        onSortSubfolders={handleSortSubfolders}
        onReorderFolder={handleReorderFolder}
        onToggleFavoriteFolder={handleToggleFavoriteFolder}
        folderCreateRequest={folderCreateRequest}
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        appsSettings={settings.apps}
        activeWebAppId={activeWebApp?.id ?? null}
        onSelectWebApp={(app) => {
          setActiveWebApp(app);
          setActiveModule('webapp');
        }}
        isWhatsAppOpen={isWhatsAppOpen}
        onToggleWhatsApp={() => setIsWhatsAppOpen((prev) => !prev)}
        onOpenSettings={() => {
          // Configurações gerais sempre abrem no 1º item da ordem alfabética das abas
          setSettingsInitialTab('appearance');
          setIsSettingsOpen(true);
        }}
        onOpenPrivacyCenter={() => {
          setSettingsInitialTab('security');
          setIsSettingsOpen(true);
        }}
        onToggleHelp={() => setIsHelpOpen((prev) => !prev)}
        isHelpOpen={isHelpOpen}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        showUnifiedInbox={settings.appearance?.showUnifiedInbox ?? true}
        folderCountMode={settings.appearance?.folderCountMode}
        folderCountOverrides={settings.appearance?.folderCountOverrides}
        onSetFolderCountChoice={handleSetFolderCountChoice}
        onToggleUnifiedInbox={(show) => {
          soundService.play('click');
          const nextAccountId =
            !show && settings.activeAccountId === '__unified__'
              ? settings.accounts[0]?.id || settings.account.id
              : settings.activeAccountId;
          const updated: AppSettings = {
            ...settings,
            activeAccountId: nextAccountId,
            appearance: {
              ...settings.appearance,
              showUnifiedInbox: show,
            },
          };
          setSettings(updated);
          persistSettings(updated);
          showToast(show ? 'Caixa Unificada exibida' : 'Caixa Unificada ocultada');
        }}
      />

      {/* Divisor Redimensionável: Pastas <-> Área Principal */}
      <div
        role="separator"
        aria-orientation="vertical"
        onMouseDown={(e) => startResize('sidebar', e)}
        onDoubleClick={() => {
          setIsSidebarCollapsed(false);
          setSidebarWidth(240);
        }}
        title="Arraste para redimensionar as pastas (duplo clique para restaurar)"
        className={`w-1.5 -ml-[3px] -mr-[2px] z-20 shrink-0 cursor-col-resize transition-colors flex items-center justify-center group ${
          resizingPane === 'sidebar'
            ? 'bg-brand-500/70'
            : 'bg-transparent hover:bg-brand-500/40'
        }`}
      >
        <div className="w-[2px] h-8 rounded-full bg-transparent group-hover:bg-brand-400/80 transition-colors" />
      </div>
        </>
      )}

      {/* Right Column: Blue Header + Clean White Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden bg-white">
        {/* Barra superior: cor de destaque do tema ativo (estilos em index.css → .mockup-header) */}
        <header className="mockup-header px-5 pt-2.5 pb-3 shrink-0 app-drag-region shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-xl font-bold tracking-tight truncate shrink-0 max-w-[45%]">
              {activeFolderTitle}
            </h1>

            {/* Frase motivacional na linha do título (o espaço vazio continua arrastando a janela) */}
            {activeModule === 'mail' && (
              <div className="flex-1 min-w-0 flex justify-center">
                <div className="app-no-drag min-w-0">
                  <MotivationalBanner />
                </div>
              </div>
            )}

            <div className="flex items-center space-x-2 app-no-drag shrink-0">
              {activeModule !== 'mail' && toastMessage && (
                <div className="header-ghost px-3 py-1 border rounded-full text-[11px] font-medium truncate max-w-md">
                  {toastMessage}
                </div>
              )}

              {/* Zoom, tela cheia e botões da janela: mesmo tamanho e lugar em qualquer zoom (.zoom-stable) */}
              <div className="zoom-stable flex items-center space-x-2">
                <ZoomControls />

                {/* Window Controls */}
                <div className="flex items-center space-x-0.5 pl-2">
                  <button
                    type="button"
                    onClick={() => window.electronAPI?.minimizeWindow?.()}
                    className="header-icon-btn p-1.5 rounded transition-colors"
                    title="Minimizar"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => window.electronAPI?.maximizeWindow?.()}
                    className="header-icon-btn p-1.5 rounded transition-colors"
                    title="Maximizar"
                  >
                    <Square className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => window.electronAPI?.closeWindow?.()}
                    className="header-icon-btn header-close-btn p-1.5 rounded transition-colors"
                    title="Fechar"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Action Row inside Blue Header (apenas no módulo E-mails) */}
          {activeModule === 'mail' && (
            <div className="mt-2 flex items-center justify-between gap-3 app-no-drag">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => handleSyncAll()}
                  className="header-solid flex items-center space-x-1.5 px-3 py-1 rounded-md text-xs font-semibold shadow-sm transition-colors shrink-0"
                >
                  <RotateCw
                    className={`header-accent-icon w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`}
                    style={{ width: '14px', height: '14px', transformOrigin: 'center' }}
                  />
                  <span>Sincronizar / Enviar e Receber</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setComposeDraftId(undefined);
                    setComposeAccountId(undefined);
                    setComposeDefaults({ recipient: '', cc: '', bcc: '', subject: '', body: '', bodyHtml: '', inReplyTo: undefined, references: undefined, replyContext: undefined, replyMode: undefined });
                    openFreshComposeWindow();
                  }}
                  className="header-ghost flex items-center space-x-1.5 px-3 py-1 border rounded-md text-xs font-semibold transition-colors shrink-0"
                >
                  <MailPlus className="w-3.5 h-3.5" />
                  <span>Novo E-mail</span>
                </button>

                {/* Atalho: Regras de e-mails (a pesquisa fica no topo da lista de e-mails) */}
                {(() => {
                  const activeRules = rules.filter((r) => r.enabled).length;
                  return (
                    <button
                      type="button"
                      onClick={() => setIsRulesModalOpen(true)}
                      title="Configurar Motor de Regras Automáticas"
                      className="header-ghost flex items-center space-x-1.5 px-3 py-1 border rounded-md text-xs font-semibold transition-colors shrink-0"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Regras de e-mails</span>
                      {activeRules > 0 && (
                        <span
                          className="ml-0.5 px-1.5 rounded-full text-[10px] font-bold"
                          style={{ background: 'color-mix(in srgb, currentColor 20%, transparent)' }}
                        >
                          {activeRules}
                        </span>
                      )}
                    </button>
                  );
                })()}

                {/* Atalhos fixos do Astro: Resumo do dia e Pendências */}
                {(settings.appearance?.showAssistant ?? true) &&
                  (settings.appearance?.astroDailyEnabled ?? true) && (() => {
                    const dailyCount =
                      astroDaily.payments.length +
                      astroDaily.meetings.length +
                      astroDaily.vipUnread.length;
                    return (
                      <button
                        type="button"
                        onClick={() => setIsAstroDailyOpen(true)}
                        title="Abrir Resumo do dia do Astro"
                        className="header-ghost flex items-center space-x-1.5 px-3 py-1 border rounded-md text-xs font-semibold transition-colors shrink-0"
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>Resumo do dia</span>
                        {dailyCount > 0 && (
                          <span
                            className="ml-0.5 px-1.5 rounded-full text-[10px] font-bold"
                            style={{ background: 'color-mix(in srgb, currentColor 20%, transparent)' }}
                          >
                            {dailyCount}
                          </span>
                        )}
                      </button>
                    );
                  })()}

                {(settings.appearance?.showAssistant ?? true) &&
                  (settings.appearance?.astroAgendaEnabled ?? true) && (() => {
                    const pendingCount =
                      astroAgenda.needsReply.length +
                      astroAgenda.awaitingAnswer.length +
                      astroCleanup.length +
                      vipSuggestions.length;
                    return (
                      <button
                        type="button"
                        onClick={() => setIsAstroPanelOpen(true)}
                        title="Abrir Pendências do Astro"
                        className="header-ghost flex items-center space-x-1.5 px-3 py-1 border rounded-md text-xs font-semibold transition-colors shrink-0"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>Pendências</span>
                        {pendingCount > 0 && (
                          <span
                            className="ml-0.5 px-1.5 rounded-full text-[10px] font-bold"
                            style={{ background: 'color-mix(in srgb, currentColor 20%, transparent)' }}
                          >
                            {pendingCount}
                          </span>
                        )}
                      </button>
                    );
                  })()}
              </div>

              {(toastMessage || isSyncing) && (
                <div
                  className={`px-3 py-1 border rounded-full text-[11px] font-medium truncate max-w-md ${
                    toastMessage?.startsWith('❌')
                      ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                      : 'header-ghost'
                  }`}
                  title={toastMessage || 'Sincronizando contas de e-mails...'}
                >
                  {toastMessage || 'Sincronizando contas de e-mails...'}
                </div>
              )}
            </div>
          )}
        </header>

        {/* Barra de Status: Modo Offline / Fila Offline Persistente (Outbox) */}
        {(!isOnline || offlineOutboxQueue.length > 0) && (
          <div
            className={`px-4 py-1.5 text-xs flex items-center justify-between gap-3 shrink-0 border-b ${
              !isOnline
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-900 dark:text-amber-200'
                : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-900 dark:text-indigo-200'
            }`}
          >
            <div className="flex items-center gap-2 font-medium truncate">
              <span>{!isOnline ? '📡 Modo Offline' : '📤 Fila Offline (Caixa de Saída)'}</span>
              <span className="opacity-80">
                {!isOnline
                  ? offlineOutboxQueue.length > 0
                    ? `— ${offlineOutboxQueue.length} mensagem(ns) aguardando conexão para envio automático.`
                    : '— Novos envios serão guardados automaticamente na Caixa de Saída.'
                  : `— ${offlineOutboxQueue.length} mensagem(ns) pendente(s) de envio.`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {offlineOutboxQueue.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveModule('mail');
                    setCurrentFolder('outbox');
                  }}
                  className="px-2.5 py-0.5 rounded-md bg-white/80 hover:bg-white text-slate-800 text-[11px] font-semibold border border-slate-300 transition-colors"
                >
                  Ver Caixa de Saída
                </button>
              )}
              {isOnline && offlineOutboxQueue.length > 0 && (
                <button
                  type="button"
                  disabled={isFlushingOutbox}
                  onClick={() => void flushOfflineOutbox()}
                  className="px-2.5 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-semibold transition-colors"
                >
                  {isFlushingOutbox ? 'Enviando...' : 'Enviar agora'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Workspace (Clean White or Dark Mode) */}
        <div
          className={`flex-1 flex overflow-hidden ${
            themeMode === 'clean' ? 'clean-white bg-white text-slate-800' : 'bg-slate-950 text-slate-100'
          }`}
        >
          {activeModule === 'mail' && (
            <div
              className={`flex-1 flex overflow-hidden ${
                emailLayoutMode === 'horizontal' ? 'flex-col' : 'flex-row'
              }`}
            >

              {/* Column 2: Email List Grouped by Period */}
              {(emailLayoutMode !== 'fullscreen' || !isFullscreenReading || !selectedEmail) && (
                <EmailList
                  ref={emailListRef}
                  emails={currentFolderEmails}
                  selectedEmailId={selectedEmailId}
                  onSelectEmail={(id) => {
                    setActiveTabEmailId(null);
                    handleSelectEmail(id);
                    if (emailLayoutMode === 'fullscreen') {
                      setIsFullscreenReading(true);
                    }
                  }}
                  onDoubleClickEmail={(id) => {
                    handleDoubleClickEmail(id);
                  }}
                  onOpenInNewTab={handleOpenEmailInTab}
                  onToggleStar={handleToggleStar}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  activeAccountEmail={isUnifiedView ? undefined : currentAccount.email}
                  width={emailListWidth}
                  selectedIds={selectedEmailIds}
                  onToggleSelectId={handleToggleSelectId}
                  onSetSelectedIds={setSelectedEmailIds}
                  onSelectAllVisible={handleSelectAllVisible}
                  onClearSelection={() => setSelectedEmailIds([])}
                  onDeleteSelected={handleDeleteSelected}
                  onMarkSpamSelected={handleMarkSpam}
                  customFolders={customFolders.filter((f) => isUnifiedView || f.accountId === currentAccount.id)}
                  onMoveSelectedToFolder={handleMoveSelectedToFolder}
                  onAddContactsFromSelected={handleAddContactsFromEmailIds}
                  peopleOnly={peopleOnly}
                  onTogglePeopleOnly={() => setPeopleOnly((v) => !v)}
                  domainOnly={domainOnly}
                  onToggleDomainOnly={() => setDomainOnly((v) => !v)}
                  activeDomain={
                    currentAccount.email && currentAccount.email.includes('@')
                      ? currentAccount.email.split('@')[1].trim().toLowerCase()
                      : ''
                  }
                  attachmentsOnly={attachmentsOnly}
                  onToggleAttachmentsOnly={() => setAttachmentsOnly((v) => !v)}
                  isUnifiedView={isUnifiedView}
                  savedContactEmails={contacts.map((c) => c.email)}
                  accounts={settings.accounts.map((a) => ({ id: a.id, email: a.email, color: a.color }))}
                  onMarkAllAsRead={handleMarkCurrentFolderAllAsRead}
                  layoutMode={emailLayoutMode}
                  onChangeLayoutMode={handleChangeLayoutMode}
                  isMinimalLayout={isMinimalLayout}
                  onToggleMinimalLayout={handleToggleMinimalLayout}
                  groupByThread={groupByThread}
                  onToggleGroupByThread={handleToggleGroupByThread}
                  threadScope={threadScope}
                  onToggleThreadScope={handleToggleThreadScope}
                  autoExpandThreads={autoExpandThreads}
                  onToggleAutoExpandThreads={handleToggleAutoExpandThreads}
                  listHeaderOrder={listHeaderOrder}
                  onToggleListHeaderOrder={handleToggleListHeaderOrder}
                  indentThreadReplies={indentThreadReplies}
                  onToggleIndentThreadReplies={handleToggleIndentThreadReplies}
                  allAccountEmails={accountScopeEmails}
                  backfillProgress={mailBackfill.isRunning ? mailBackfill.progress : null}
                  isCancellingBackfill={mailBackfill.isCancelling}
                  onCancelBackfill={mailBackfill.cancel}
                  importJobs={backgroundImport.jobs}
                  onCancelImport={backgroundImport.cancel}
                  astroSummary={{
                    needsReply: astroAgenda.needsReply.length,
                    awaitingAnswer: astroAgenda.awaitingAnswer.length,
                    cleanup: astroCleanup.length,
                    vip: vipSuggestions.length,
                  }}
                  vipEmails={vips}
                  onOpenAstro={() => setIsAstroPanelOpen(true)}
                  focusFilter={
                    activeDashboardFocus
                      ? { label: activeDashboardFocus.label, onClear: () => setDashboardFocus(null) }
                      : undefined
                  }
                  localAiSettings={settings.localAi}
                  ragEmails={accountScopeEmails}
                  onOpenRagSourceEmail={handleOpenEmailInTab}
                />
              )}

              {/* Divisor Redimensionável: Lista de E-mails <-> Leitura (apenas no layout compacto) */}
              {emailLayoutMode === 'compact' && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  onMouseDown={(e) => startResize('emaillist', e)}
                  onDoubleClick={() => setEmailListWidth(360)}
                  title="Arraste para redimensionar a lista de e-mails (duplo clique para restaurar)"
                  className={`w-1.5 -ml-[3px] -mr-[2px] z-20 shrink-0 cursor-col-resize transition-colors flex items-center justify-center group ${
                    resizingPane === 'emaillist'
                      ? 'bg-brand-500/70'
                      : 'bg-transparent hover:bg-brand-500/40'
                  }`}
                >
                  <div className="w-[2px] h-8 rounded-full bg-transparent group-hover:bg-brand-400/80 transition-colors" />
                </div>
              )}

              {/* Overlay transparente durante arraste para WebView/iframes não roubarem o mouse */}
              {resizingPane && (
                <div className="fixed inset-0 z-50 cursor-col-resize" />
              )}

            {/* Column 3: Email Reading View + Abas de E-mail */}
            {(emailLayoutMode !== 'fullscreen' || (isFullscreenReading && displayedEmail)) && (
              <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
                <EmailTabsBar
                  tabs={openEmailTabs}
                  activeTabId={activeTabEmailId}
                  onSelectTab={(tabId) => setActiveTabEmailId(tabId)}
                  onCloseTab={handleCloseEmailTab}
                  onCloseAllTabs={handleCloseAllEmailTabs}
                />
                <ErrorBoundary name="leitura do e-mail" variant="pane" resetKey={readerEmail?.id}>
                <EmailView
                  email={readerEmail}
                  threadMessages={readerThreadMessages}
                  autoExpandThreads={autoExpandThreads}
                  indentThreadReplies={indentThreadReplies}
                  onArchive={handleArchive}
                  onSnooze={handleSnooze}
                  onDelete={handleDelete}
                  bulkSelectedCount={selectedEmailIds.length}
                  onDeleteBulk={() => handleDelete()}
                  onReply={handleReply}
                  onReplyAll={handleReplyAll}
                  onForward={handleForward}
                  onExpandModal={() => {
                    if (displayedEmail) handleOpenEmailFloating(displayedEmail.id);
                  }}
                  onOpenInNewTab={handleOpenEmailInTab}
                  isInTab={Boolean(activeTabEmailId && displayedEmail?.id === activeTabEmailId)}
                  customFolders={customFolders.filter((f) => f.accountId === currentAccount.id)}
                  onMoveToFolder={handleMoveToFolder}
                  onMarkSpam={(id) => handleMarkSpam([id])}
                  onUnmarkSpam={handleUnmarkSpam}
                  onAddContact={handleAddContact}
                  isSenderSaved={isEmailSavedAsContact(displayedEmail?.senderEmail)}
                  isVipSender={vips.has((displayedEmail?.senderEmail || '').trim().toLowerCase())}
                  onToggleVip={handleToggleVip}
                  onToggleTask={handleToggleTask}
                  onToggleReadingList={handleToggleReadingList}
                  onToggleImportant={handleToggleImportant}
                  blockExternalImages={settings.security.blockExternalImages}
                  blockTrackingPixels={settings.security.blockTrackingPixels ?? true}
                  blockBlockedSenders={settings.security.blockBlockedSenders ?? true}
                  phishingProtection={settings.security.phishingProtection ?? true}
                  confirmExternalLinks={settings.security.confirmExternalLinks ?? true}
                  warnOnForwardOrReplyDecryptedText={
                    settings.notifications?.confirmations?.warnOnForwardOrReplyDecryptedText ?? true
                  }
                  trustedSenders={settings.security.trustedSenders}
                  onTrustSender={handleTrustSender}
                  onChangePrivacySetting={handleQuickPrivacyChange}
                  getSenderBlockRule={getSenderBlockRule}
                  onSendReadReceipt={handleSendReadReceipt}
                  onRespondCalendarInvite={handleRespondCalendarInvite}
                  onSnoozeWithTime={handleSnoozeWithTime}
                  onSetFollowUp={handleSetFollowUp}
                  onCreateTaskFromEmail={handleCreateTaskFromEmail}
                  isWon={Boolean(readerEmail && wonIds.has(readerEmail.id))}
                  onToggleWon={handleToggleWon}
                  onUnsubscribe={handleUnsubscribeEmail}
                  onToggleContactContext={handleToggleContactContext}
                  isContactContextOpen={isContactContextOpen}
                  showAssistant={settings.appearance?.showAssistant ?? true}
                  smartDarkEmails={(settings.appearance?.smartDarkEmails ?? false) && themeMode === 'dark'}
                  onAssistantQuickReply={handleAssistantQuickReply}
                  onAssistantCreateEvent={handleAssistantCreateEvent}
                  onAssistantCreateReminder={handleAssistantCreateReminder}
                  onHideAssistant={handleHideAssistant}
                  astroAccountEmail={
                    readerEmail ? settings.accounts?.find((acc) => isEmailForAccount(readerEmail, acc))?.email : undefined
                  }
                  astroMyAddresses={astroMyAddresses}
                  onUseAstroDraft={handleUseAstroDraft}
                  onOpenEmailById={handleOpenEmailInTab}
                  localAiSettings={settings.localAi}
                  onComposeNewEmail={() => {
                    const defaultAcc =
                      settings.accounts?.find((a) => a.isDefault) ||
                      settings.accounts?.[0] ||
                      currentAccount;
                    setComposeDraftId(undefined);
                    setComposeDefaults({ recipient: '', cc: '', bcc: '', subject: '', body: '', bodyHtml: '', inReplyTo: undefined, references: undefined, replyContext: undefined, replyMode: undefined });
                    setComposeAccountId(defaultAcc?.id);
                    openFreshComposeWindow();
                  }}
                  onBackToList={
                    emailLayoutMode === 'fullscreen'
                      ? () => setIsFullscreenReading(false)
                      : undefined
                  }
                />
                </ErrorBoundary>
              </div>
            )}
            {isContactContextOpen && displayedEmail && (
              <ErrorBoundary name="painel de contato" variant="pane" resetKey={displayedEmail.id}>
              <Suspense fallback={null}>
                <ContactContextSidebar
                  email={displayedEmail}
                  allEmails={emails}
                  contacts={contacts}
                  contactGroups={contactGroups}
                  onClose={handleToggleContactContext}
                  onSelectEmail={(id) => handleSelectEmail(id)}
                  onAddContact={(c) => {
                    handleAddContact({
                      name: c.name,
                      email: c.email,
                      role: 'Contato',
                      company: '',
                    });
                  }}
                  onComposeToContact={(addr) => {
                    setComposeDraftId(undefined);
                    setComposeAccountId(undefined);
                    setComposeDefaults({ recipient: addr, cc: '', bcc: '', subject: '', body: '', bodyHtml: '', inReplyTo: undefined, references: undefined, replyContext: undefined, replyMode: undefined });
                    openFreshComposeWindow();
                  }}
                />
              </Suspense>
              </ErrorBoundary>
            )}
          </div>
        )}

        {/* Module: Calendário */}
        {activeModule === 'calendar' && (
          <Suspense fallback={<LazyModuleFallback />}>
            <CalendarView
              calendarSettings={settings.calendar}
              defaultOrganizer={currentAccount?.displayName || currentAccount?.email}
              accounts={settings.accounts}
              onSyncCloudCalendar={handleSyncCloudCalendar}
              onPushEventToCloud={handlePushCalendarEventToCloud}
              onUpdateEventInCloud={handleUpdateCalendarEventInCloud}
              onDeleteEventInCloud={handleDeleteCalendarEventInCloud}
              askBeforeDeleteAppointment={
                settings.notifications?.confirmations?.askBeforeDeleteAppointment ?? true
              }
            />
          </Suspense>
        )}

        {/* Module: Contatos */}
        {activeModule === 'contacts' && (
          <Suspense fallback={<LazyModuleFallback />}>
            <ContactsView
              contacts={contacts}
              onAddContact={handleAddContact}
              onImportContacts={handleImportContacts}
              onSyncCloudContacts={handleSyncCloudContacts}
              onUpdateContact={handleUpdateContact}
              onDeleteContact={handleDeleteContact}
              groups={contactGroups}
              onGroupsChange={setContactGroups}
              onComposeToContact={(email) => {
                setComposeDraftId(undefined);
                setComposeAccountId(undefined);
                setComposeDefaults({ recipient: email, cc: '', bcc: '', subject: '', body: '', bodyHtml: '', inReplyTo: undefined, references: undefined, replyContext: undefined, replyMode: undefined });
                openFreshComposeWindow();
              }}
              onComposeToGroup={(groupEmails, groupName) => {
                setComposeDraftId(undefined);
                setComposeAccountId(undefined);
                setComposeDefaults({
                  recipient: groupEmails.join(', '),
                  cc: '',
                  bcc: '',
                  subject: '',
                  body: '',
                  bodyHtml: '',
                  inReplyTo: undefined,
                  references: undefined,
                  replyContext: undefined,
                  replyMode: undefined,
                });
                openFreshComposeWindow();
                showToast(`✉️ Compondo mensagem para o grupo "${groupName}" (${groupEmails.length} contatos).`);
              }}
            />
          </Suspense>
        )}

        {/* Module: Tarefas */}
        {activeModule === 'tasks' && (
          <Suspense fallback={<LazyModuleFallback />}>
            <TasksView
              tasks={tasks}
              onAddTask={handleAddTask}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              onSyncTaskToCalendar={handleSyncTaskToCalendar}
              onOpenSourceEmail={(emailId) => {
                setActiveModule('mail');
                handleSelectEmail(emailId);
              }}
            />
          </Suspense>
        )}

        {/* Module: Estatísticas & Produtividade */}
        {activeModule === 'stats' && (
          <Suspense fallback={<LazyModuleFallback />}>
            <ProductivityDashboardView
              emails={emails}
              tasks={tasks}
              accounts={settings.accounts || []}
              offlineQueueCount={offlineOutboxQueue.length}
              defaultAccountId={astroDefaultAccountId}
              wonIds={wonIds}
              netSync={dashboardNetSync}
              onFilterBySender={(senderEmail) => {
                setActiveModule('mail');
                setCurrentFolder('inbox');
                setSearchQuery(senderEmail);
              }}
              onDrillDown={(label, ids) => {
                setActiveModule('mail');
                setCurrentFolder('inbox');
                setSearchQuery('');
                setSelectedEmailIds([]);
                setSelectedEmailId(null);
                setDashboardFocus({ label, ids, folder: 'inbox', accountId: settings.activeAccountId });
              }}
              onOpenModule={(mod) => setActiveModule(mod)}
            />
          </Suspense>
        )}

        {/* Module: Aplicativo Web Integrado */}
        {activeModule === 'webapp' && activeWebApp && (
          <WebAppPanel name={activeWebApp.name} url={activeWebApp.url} />
        )}
        </div>
      </div>

      {/* Painel lateral direito do WhatsApp Web (QR Code -> Lateral Direita) */}
      {settings.apps?.enableWhatsAppApp && (
        <WhatsAppPanel
          isOpen={isWhatsAppOpen}
          onClose={() => setIsWhatsAppOpen(false)}
        />
      )}

      {/* Central de Ajuda (painel lateral direito; ícone "?" na barra lateral ou F1) */}
      <HelpCenter
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        onAction={handleHelpAction}
        onContactSupport={handleHelpContactSupport}
        request={helpRequest}
        elevated={isSettingsOpen || isRulesModalOpen || isSetupWizardOpen || (isComposeOpen && !isComposeMinimized)}
      />

      {/* Janela Flutuante de Leitura do E-mail (duplo clique na mensagem) */}
      {isReaderModalOpen && (
        <Suspense fallback={null}>
          <EmailReaderModal
            isOpen={isReaderModalOpen}
            email={modalReaderEmail}
            threadMessages={modalReaderThreadMessages}
            autoExpandThreads={autoExpandThreads}
            indentThreadReplies={indentThreadReplies}
            onClose={() => {
              setIsReaderModalOpen(false);
              setIsReaderMinimized(false);
              setReaderModalEmailId(null);
            }}
            isMinimized={isReaderMinimized}
            onMinimizedChange={setIsReaderMinimized}
            onFocus={() => setActiveFloatingWindow('reader')}
            zIndex={activeFloatingWindow === 'reader' ? 55 : 52}
            minimizedOffsetRight={16}
            onArchive={handleArchive}
            onSnooze={handleSnooze}
            onDelete={handleDelete}
            onReply={handleReply}
            onReplyAll={handleReplyAll}
            onForward={handleForward}
            onAddContact={handleAddContact}
            isSenderSaved={isEmailSavedAsContact(modalReaderEmail?.senderEmail)}
            onSendReadReceipt={handleSendReadReceipt}
            onRespondCalendarInvite={handleRespondCalendarInvite}
            blockExternalImages={settings.security.blockExternalImages}
            blockTrackingPixels={settings.security.blockTrackingPixels ?? true}
            blockBlockedSenders={settings.security.blockBlockedSenders ?? true}
                  phishingProtection={settings.security.phishingProtection ?? true}
                  confirmExternalLinks={settings.security.confirmExternalLinks ?? true}
                  warnOnForwardOrReplyDecryptedText={
                    settings.notifications?.confirmations?.warnOnForwardOrReplyDecryptedText ?? true
                  }
                  trustedSenders={settings.security.trustedSenders}
                  onTrustSender={handleTrustSender}
            onChangePrivacySetting={handleQuickPrivacyChange}
            getSenderBlockRule={getSenderBlockRule}
          />
        </Suspense>
      )}

      {/* Bloqueio do Anectta (PIN) */}
      {isLocked && appLock.enabled && (
        <LockScreen
          config={appLock}
          accounts={(settings.accounts?.length ? settings.accounts : [settings.account])
            .filter((a) => a && a.email)
            .map((a) => ({ id: a.id, email: a.email }))}
          onUnlock={() => {
            lastActivityRef.current = Date.now();
            setIsLocked(false);
          }}
          testAccountPassword={handleLockTestPassword}
          sendManagerCode={handleLockSendManagerCode}
        />
      )}

      {/* Astro — Resumo do dia */}
      {isAstroDailyOpen && !isLocked && (
        <AstroDailyPanel
          digest={astroDaily}
          needsReply={astroAgenda.needsReply.map((i) => i.email)}
          awaitingAnswer={astroAgenda.awaitingAnswer.map((i) => i.email)}
          accounts={astroAccounts}
          defaultAccountId={astroDefaultAccountId}
          onClose={() => setIsAstroDailyOpen(false)}
          onOpenEmail={(e) => {
            setIsAstroDailyOpen(false);
            handleOpenEmailInTab(e.id);
          }}
          onOpenPending={() => {
            setIsAstroDailyOpen(false);
            setIsAstroPanelOpen(true);
          }}
        />
      )}

      {/* Astro — pendências */}
      {isAstroPanelOpen && (
        <AstroAgendaPanel
          agenda={astroAgenda}
          accounts={astroAccounts}
          defaultAccountId={astroDefaultAccountId}
          followUpAfterDays={astroFollowUpDays}
          cleanup={astroCleanup}
          vipSuggestions={vipSuggestions}
          onOpenDaily={() => {
            setIsAstroPanelOpen(false);
            setIsAstroDailyOpen(true);
          }}
          vipList={[...vips]}
          onMakeVip={handleToggleVip}
          onDismissVip={handleDismissVipSuggestion}
          customFolders={customFolders}
          onViewSender={handleAstroViewSender}
          onArchiveSender={handleAstroArchiveSender}
          onDeleteSender={handleAstroDeleteSender}
          onMarkSenderRead={handleAstroMarkSenderRead}
          onMoveSender={handleAstroMoveSender}
          onUnsubscribeSender={(s) => void handleAstroUnsubscribeSender(s)}
          onRuleForSender={handleAstroRuleForSender}
          onBlockSender={handleAstroBlockSender}
          onSnoozeSender={handleAstroSnoozeSender}
          onKeepSender={(s) => keepAstroSender(s.senderEmail)}
          onArchiveSenders={handleAstroArchiveSenders}
          pendingActions={astroPendingActions}
          onClose={() => setIsAstroPanelOpen(false)}
          onOpen={(e) => {
            setIsAstroPanelOpen(false);
            handleOpenEmailInTab(e.id);
          }}
          onReply={(e) => {
            setIsAstroPanelOpen(false);
            void handleReply(e);
          }}
          onFollowUp={(e) => {
            setIsAstroPanelOpen(false);
            handleAstroFollowUp(e);
          }}
          onDismiss={dismissAstroItem}
        />
      )}

      {/* Productivity Command Palette (Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigateFolder={handleSelectFolder}
        onCompose={() => {
          setComposeDraftId(undefined);
          setComposeAccountId(undefined);
          setComposeDefaults({ recipient: '', cc: '', bcc: '', subject: '', body: '', bodyHtml: '', inReplyTo: undefined, references: undefined, replyContext: undefined, replyMode: undefined });
          openFreshComposeWindow();
        }}
        onArchiveCurrent={() => handleArchive()}
        onSnoozeCurrent={() => handleSnooze()}
        onExportCurrentEml={async () => {
          if (selectedEmail && window.electronAPI?.exportEmailToEml) {
            soundService.play('click');
            const res = await window.electronAPI.exportEmailToEml(selectedEmail);
            if (res.success && res.filePath) {
              soundService.play('pop');
              showToast(`✓ Mensagem exportada com sucesso em .EML!`);
            }
          }
        }}
        onToggleTheme={() => {}}
        onRefresh={() => handleSyncAll()}
        onOpenAnimationPreview={() => setIsAnimationPreviewOpen(true)}
        onOpenSetupWizard={() => setIsSetupWizardOpen(true)}
        onOpenSkins={() => {
          setSettingsInitialTab('appearance');
          setIsSettingsOpen(true);
        }}
        isDark={true}
      />

      {/* Preview Modal para os Ícones Animados (SVG + CSS Puro) */}
      <EmailAnimationPreviewModal
        isOpen={isAnimationPreviewOpen}
        onClose={() => setIsAnimationPreviewOpen(false)}
      />

      {/* Compose Modal */}
      {isComposeOpen && (
        <Suspense fallback={null}>
          <ComposeModal
            key={composeSessionKey}
            isOpen={isComposeOpen}
            onClose={() => {
              setIsComposeOpen(false);
              setIsComposeMinimized(false);
              setComposeDraftId(undefined);
              setComposeAccountId(undefined);
              setComposeDefaults((prev) =>
                prev.replyContext || prev.replyMode || prev.attachments
                  ? { ...prev, replyContext: undefined, replyMode: undefined, attachments: undefined }
                  : prev
              );
            }}
            isMinimized={isComposeMinimized}
            onMinimizedChange={setIsComposeMinimized}
            onFocus={() => setActiveFloatingWindow('compose')}
            zIndex={activeFloatingWindow === 'compose' ? 55 : 52}
            minimizedOffsetRight={isReaderModalOpen && isReaderMinimized ? 298 : 16}
            onSend={handleSendEmail}
            draftId={composeDraftId}
            draftAttachments={
              composeDraftId
                ? emails.find((e) => e.id === composeDraftId)?.draftAttachments
                : composeDefaults.attachments
            }
            onSaveDraft={handleSaveDraft}
            onDiscardDraft={handleDiscardDraft}
            defaultRecipient={composeDefaults.recipient}
            defaultCc={composeDefaults.cc}
            defaultBcc={composeDefaults.bcc}
            defaultSubject={composeDefaults.subject}
            defaultBody={composeDefaults.body}
            defaultBodyHtml={composeDefaults.bodyHtml}
            defaultInReplyTo={composeDefaults.inReplyTo}
            defaultReferences={composeDefaults.references}
            replyContext={composeDefaults.replyContext}
            defaultReplyMode={composeDefaults.replyMode}
            accounts={resolveSendableAccounts(settings.accounts || [])}
            activeAccountId={
              composeAccountId ||
              resolveReplyFromAccountId(currentAccount.id, settings.accounts || [], currentAccount.id)
            }
            signatures={settings.signatures || []}
            contacts={contacts}
            contactGroups={contactGroups}
            massSend={massSendConfig(settings.sending)}
            getSendUsage={getSendUsage}
            draftAutoSaveEnabled={settings.drafts?.autoSaveEnabled ?? true}
            draftAutoSaveMinutes={settings.drafts?.autoSaveMinutes ?? 3}
            spellCheckEnabled={(settings.spellcheck?.enabled ?? true) && (settings.spellcheck?.checkEmailCompose ?? true)}
            outgoingAnimation={normalizeOutgoingAnimation(settings.sending?.outgoingAnimation)}
            confirmations={settings.notifications?.confirmations}
            localAiSettings={settings.localAi}
          />
        </Suspense>
      )}

      {/* Undo Send Floating Toast (8s) */}
      {pendingUndoSend && (
        <div className="fixed bottom-5 right-5 z-[70] bg-slate-900 border border-slate-700 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center space-x-3 animate-in fade-in">
          <div className="text-xs min-w-0 max-w-[420px]">
            {(() => {
              // Lista curta: os 3 primeiros endereços e quantos mais (envios em massa não cobrem a tela)
              const p = pendingUndoSend.payload;
              const all = [p.recipient, p.cc, p.bcc].flatMap((f) => splitRecipientTokens(f || ''));
              const shown = all.slice(0, 3).join(', ');
              const more = all.length - 3;
              const batchTotal = pendingUndoSend.batchGroupId
                ? scheduledEmails.filter((s) => s.batch?.groupId === pendingUndoSend.batchGroupId).length + 1
                : 0;
              return (
                <div className="font-bold truncate" title={all.join(', ')}>
                  {batchTotal > 1 ? `Enviando o lote 1 de ${batchTotal} (${all.length} destinatários): ` : 'Enviando para '}
                  <span className="text-sky-400">{shown}</span>
                  {more > 0 ? ` e mais ${more}` : ''}...
                </div>
              );
            })()}
            <div className="text-[11px] text-slate-400">
              Disparo automático em <strong className="text-amber-400">{pendingUndoSend.secondsLeft}s</strong>
            </div>
          </div>
          <button
            type="button"
            onClick={handleUndoSend}
            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors"
          >
            Desfazer
          </button>
          <button
            type="button"
            onClick={handleSendNowFromUndo}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-lg border border-slate-700 transition-colors"
          >
            Enviar agora
          </button>
        </div>
      )}

      {/* Configurações Internas Modal */}
      {isSettingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            isOpen={isSettingsOpen}
            getSendUsage={getSendUsage}
            initialTab={settingsInitialTab}
            onStartBackgroundImport={backgroundImport.start}
            isAccountImporting={backgroundImport.isImporting}
            onClose={() => setIsSettingsOpen(false)}
            settings={settings}
            onSaveSettings={handleSaveSettings}
            onOpenRules={() => {
              setIsSettingsOpen(false);
              setIsRulesModalOpen(true);
            }}
            activeRulesCount={rules.filter((r) => r.enabled).length}
            onOpenSetupWizard={() => {
              setIsSettingsOpen(false);
              setIsSetupWizardOpen(true);
            }}
            onComposeSupport={(recipient, subject, body) => {
              setComposeDraftId(undefined);
              setComposeAccountId(undefined);
              setComposeDefaults({ recipient, cc: '', bcc: '', subject, body, bodyHtml: '', inReplyTo: undefined, references: undefined, replyContext: undefined, replyMode: undefined });
              openFreshComposeWindow();
            }}
            onOpenHelpCenter={() => openHelp()}
            onActiveTabChange={(tab) => {
              settingsActiveTabRef.current = tab;
            }}
            navigateToTab={settingsNavigate}
            emails={emails}
            onImportEmails={(imported) => {
              setEmails((prev) => [...imported, ...prev]);
              showToast(`✓ ${imported.length} mensagem(ns) importada(s)!`);
            }}
          />
        </Suspense>
      )}

      {/* Motor de Regras Automáticas */}
      {isRulesModalOpen && (
        <Suspense fallback={null}>
          <RulesModal
            isOpen={isRulesModalOpen}
            onClose={() => setIsRulesModalOpen(false)}
            rules={rules}
            emails={emails}
            onSaveRules={handleSaveRules}
            onRunRulesNow={handleRunRulesNow}
            customFolders={customFolders}
            accounts={settings.accounts}
            askBeforeDeleteRule={
              settings.notifications?.confirmations?.askBeforeDeleteRule ?? true
            }
            localAiSettings={settings.localAi}
          />
        </Suspense>
      )}

      {/* Assistente de Conexão de Contas (Primeiro Acesso ou ao Adicionar Nova Conta) */}
      {isSetupWizardOpen && (
        <Suspense fallback={null}>
          <AccountSetupWizardView
            currentSettings={settings}
            onAccountConnected={handleAccountConnectedFromWizard}
            onStartBackgroundImport={backgroundImport.start}
            onClose={handleCloseWizard}
            isFirstRun={isFirstRunSetup}
          />
        </Suspense>
      )}

      {/* Modal de Atualização Obrigatória (Auto-Update) */}
      <ForceUpdateModal />

      {/* Canal de resgate: versão bloqueada remotamente ou falha de instalação detectada */}
      <RescueUpdateBanner />

      {/* Overlay de Envio e Recebimento ao Fechar o Aplicativo */}
      {isClosingSync && (
        <div className="fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-[#0f1d32] border border-sky-500/30 rounded-2xl px-8 py-6 shadow-2xl flex flex-col items-center text-center max-w-sm">
            <div className="w-10 h-10 rounded-full border-2 border-sky-400/30 border-t-sky-400 animate-spin mb-4" />
            <h3 className="text-sm font-semibold text-white">
              Enviando e recebendo e-mails...
            </h3>
            <p className="text-xs text-slate-300 mt-1.5">
              Sincronizando suas contas antes de encerrar o alloM@il.
            </p>
          </div>
        </div>
      )}
    </div>
    </HelpContext.Provider>
  );
};
