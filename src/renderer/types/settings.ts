import type { OutgoingAnimationType } from '../services/stationeryCompiler';

export interface AccountSettings {
  id: string;
  accountName: string;
  color: string;
  isDefault: boolean;
  displayName: string;
  email: string;
  role: string;
  avatar?: string;
  /** Conta Arquivo (somente consulta offline): não envia, não recebe e pode coexistir com conta ativa do mesmo e-mail. */
  archiveOnly?: boolean;
  replyTo?: string;
  organization?: string;
  signature: string;
  signatureUseHtml?: boolean;
  attachVCard?: boolean;
  password?: string;
  provider?: string;
  serverType: 'exchange' | 'm365' | 'google' | 'imap_smtp';
  authType?: 'password' | 'oauth2';
  oauthProvider?: 'microsoft' | 'google';
  oauthAccessToken?: string;
  oauthRefreshToken?: string;
  oauthExpiresAt?: number;
  oauthClientId?: string;
  incomingServer: {
    protocol: 'imap' | 'pop3';
    host: string;
    port: number;
    security: 'ssl' | 'tls' | 'starttls' | 'auto' | 'none';
    requireSpa?: boolean;
    rememberPassword?: boolean;
    username: string;
    password?: string;
    checkEveryMinutes?: number;
    checkOnStartup?: boolean;
    leaveOnServer?: boolean;
    removeAfterDaysEnabled?: boolean;
    deleteAfterDays?: number;
    removeWhenDeletedFromTrash?: boolean;
    timeoutSeconds?: number;
  };
  outgoingServer: {
    host: string;
    port: number;
    security: 'ssl' | 'tls' | 'starttls' | 'auto' | 'none';
    requiresAuth?: boolean;
    authMode?: 'same_as_incoming' | 'custom_credentials' | 'logon_incoming_first';
    requireSpa?: boolean;
    rememberPassword?: boolean;
    username: string;
    password?: string;
  };
}

export interface AISettings {
  apiKey: string;
  model: 'gemini-1.5-pro' | 'gemini-1.5-flash' | 'gemini-2.0-flash';
  autoSummarize: boolean;
  suggestReplies: boolean;
  tone: 'executive' | 'formal' | 'concise' | 'friendly';
  language: string;
}

export interface LocalAiSettings {
  enabled: boolean;
  useInCompose: boolean;
  useInEmailView: boolean;
  useOfflineTranslation: boolean;
  useInSearch?: boolean;
  useInRules?: boolean;
  useInDashboard: boolean;
  defaultTone: 'corporate' | 'formal' | 'concise' | 'friendly';
  defaultLength: 'short' | 'medium' | 'detailed';
  autoUnloadMinutes: 0 | 2 | 5 | 10;
  cpuProfile: 'eco' | 'balanced' | 'max';
  gpuMode: 'auto' | 'cpu';
  contextSize: 2048 | 4096;
}

export interface AppearanceSettings {
  theme: 'dark' | 'light' | 'system';
  ribbonStyle: 'full' | 'compact' | 'minimal';
  density: 'compact' | 'normal' | 'spacious';
  fontFamily: string;
  accentColor: string;
  minimizeToTray?: boolean;
  showUnifiedInbox?: boolean;
  /** Números ao lado das pastas: só Caixa de Entrada (padrão), não lidos em todas ou totais. */
  folderCountMode?: 'inbox-only' | 'unread-all' | 'totals';
  /** Escolha por pasta (menu da pasta): chave idDaConta:idDaPasta. Vale sobre olderCountMode. */
  folderCountOverrides?: Record<string, 'unread' | 'total'>;
  /** Amoroso — Assistente Anectta no topo do e-mail aberto (padrão: ligado). */
  showAssistant?: boolean;
  /** Modo escuro inteligente: e-mails simples na cor do tema escuro (padrão: desligado). */
  smartDarkEmails?: boolean;
  /** Astro: pendências "Aguardando sua resposta" / "Sem resposta" (padrão: ligado). */
  astroAgendaEnabled?: boolean;
  /** Astro: avisar de e-mails enviados sem resposta após N dias (padrão: 3). */
  astroFollowUpDays?: number;
  /** Astro: sugestões de limpeza de remetentes que você não abre (padrão: ligado). */
  astroCleanupEnabled?: boolean;
  /** Astro: sugerir contatos VIP (padrão: ligado). */
  astroVipEnabled?: boolean;
  /** Astro: Resumo do dia ao abrir o app (padrão: ligado). */
  astroDailyEnabled?: boolean;
}

export interface SecuritySettings {
  blockExternalImages: boolean;
  requirePasswordOnResume: boolean;
  enableEncryption: boolean;
  clearCacheOnExit: boolean;
  soc2ComplianceMode: boolean;
  privacyMode?: boolean;
  blockTrackingPixels?: boolean;
  blockBlockedSenders?: boolean;
  /** Escudo Anectta: avisar quando o e-mail parece golpe (padrão: ligado). */
  phishingProtection?: boolean;
  /** Mover automaticamente para Lixo Eletrônico e-mails com nível de phishing 'danger' (padrão: ligado). */
  autoJunkPhishing?: boolean;
  /** Mostrar o endereço real e confirmar antes de abrir links do e-mail (padrão: ligado). */
  confirmExternalLinks?: boolean;
  /** Remetentes confiáveis (e-mail ou @domínio): nunca vão ao Lixo eletrônico e sempre mostram imagens. */
  trustedSenders?: string[];
  /** Apagar de vez o que está há mais de N dias na Lixeira e no Lixo eletrônico (padrão: desligado). */
  autoPurgeEnabled?: boolean;
  autoPurgeDays?: number;
  trackSentEmails?: boolean;
  shareDiagnostics?: boolean;
  downloadExternalAvatars?: boolean;
  blockedSenders?: string[];
}

export type NotificationSoundPreset =
  | 'theme'
  | 'chirp'
  | 'chime'
  | 'pulse'
  | 'bell'
  | 'none';

export type ConversationDeleteArchiveAction =
  | 'always_ask'
  | 'current_folder_only'
  | 'all_messages';

export type JunkMoveAction =
  | 'always_ask'
  | 'move_to_spam'
  | 'move_and_blacklist_email'
  | 'move_and_blacklist_domain';

export type DefaultFilterRulesApplyTarget =
  | 'always_ask'
  | 'local_accounts'
  | 'server';

export type DefaultRuleCreationMode =
  | 'always_ask'
  | 'from_library'
  | 'custom_rule';

export type RecipientVariableSubstitutionMode =
  | 'always_ask'
  | 'replace'
  | 'do_not_replace';

export interface ConfirmationSettings {
  // Perguntar antes de...
  askBeforeDeleteFolder: boolean;
  askBeforeDragDropFolder: boolean;
  askBeforeDeleteMessage: boolean;
  askBeforePermanentDeleteMessages: boolean;
  askBeforeDeleteAppointment: boolean;
  askBeforeDeleteContact: boolean;
  askBeforeDeleteTask: boolean;
  askBeforeDeleteNote: boolean;
  askBeforeDeleteAttachment: boolean;
  askBeforeDeleteRule: boolean;
  askBeforeDeleteQuickActions: boolean;
  askBeforeDeleteTextTemplate: boolean;
  askBeforeDeleteSignature: boolean;
  askBeforeDeleteTemplates: boolean;
  askBeforeEmptyTrash: boolean;
  askBeforeApplyRuleOnMessages: boolean;
  askBeforeModifyMessageProperties: boolean;
  askBeforeChangeMessageCategory: boolean;
  askBeforeSendOnCtrlEnter: boolean;
  askBeforeDeleteOperationalLogFile: boolean;

  // Avisar / Notificar...
  warnIfBlankSubjectOnSend: boolean;
  warnOnGroupHeaderSelectedForProcessing: boolean;
  warnOnForwardOrReplyDecryptedText: boolean;
  warnOnSendMessageLargerThanEnabled: boolean;
  warnOnSendMessageLargerThanMb: number;
  warnOnMissingAttachmentKeyword: boolean;
  notifyOnGmailRateLimit: boolean;

  // Ações padrão (Dropdowns)
  conversationDeleteArchiveAction: ConversationDeleteArchiveAction;
  junkMoveAction: JunkMoveAction;
  defaultFilterRulesApplyTarget: DefaultFilterRulesApplyTarget;
  defaultRuleCreationMode: DefaultRuleCreationMode;
  recipientVariableSubstitutionMode: RecipientVariableSubstitutionMode;
}

export const DEFAULT_CONFIRMATION_SETTINGS: ConfirmationSettings = {
  askBeforeDeleteFolder: true,
  askBeforeDragDropFolder: true,
  askBeforeDeleteMessage: true,
  askBeforePermanentDeleteMessages: true,
  askBeforeDeleteAppointment: true,
  askBeforeDeleteContact: true,
  askBeforeDeleteTask: true,
  askBeforeDeleteNote: true,
  askBeforeDeleteAttachment: true,
  askBeforeDeleteRule: true,
  askBeforeDeleteQuickActions: true,
  askBeforeDeleteTextTemplate: true,
  askBeforeDeleteSignature: true,
  askBeforeDeleteTemplates: true,
  askBeforeEmptyTrash: true,
  askBeforeApplyRuleOnMessages: true,
  askBeforeModifyMessageProperties: true,
  askBeforeChangeMessageCategory: true,
  askBeforeSendOnCtrlEnter: true,
  askBeforeDeleteOperationalLogFile: true,

  warnIfBlankSubjectOnSend: true,
  warnOnGroupHeaderSelectedForProcessing: true,
  warnOnForwardOrReplyDecryptedText: true,
  warnOnSendMessageLargerThanEnabled: true,
  warnOnSendMessageLargerThanMb: 10,
  warnOnMissingAttachmentKeyword: true,
  notifyOnGmailRateLimit: true,

  conversationDeleteArchiveAction: 'always_ask',
  junkMoveAction: 'always_ask',
  defaultFilterRulesApplyTarget: 'always_ask',
  defaultRuleCreationMode: 'always_ask',
  recipientVariableSubstitutionMode: 'always_ask',
};

export interface NotificationSettings {
  notificationsEnabled: boolean;
  notificationSound: NotificationSoundPreset;
  unreadBadgeEnabled: boolean;
  confirmations?: ConfirmationSettings;
  /** Horário silencioso: sem som nem aviso de e-mail novo nesse período. */
  quietHours?: { enabled: boolean; start: string; end: string; weekends: boolean };
}

export interface DavSyncSource {
  id: string;
  name: string;
  provider: 'caldav' | 'carddav' | 'dav_both';
  caldavUrl?: string;
  carddavUrl?: string;
  username: string;
  password: string;
  syncCalendar: boolean;
  syncContacts: boolean;
  lastSyncedAt?: string;
}

export interface CalendarSettings {
  connectedAccountIds: string[];
  use24HourFormat: boolean;
  showWeekNumbers: boolean;
  weekStartsOn: 'sunday' | 'monday' | 'saturday';
  defaultEventDurationMinutes: 15 | 30 | 60 | 90 | 120;
  davSources?: DavSyncSource[];
  autoSyncCloudEnabled?: boolean;
  autoSyncCloudIntervalMinutes?: 5 | 15 | 30 | 60;
  syncCloudContactsAuto?: boolean;
  lastCloudSyncAt?: string;
}

export interface CustomWebApp {
  id: string;
  name: string;
  url: string;
  description?: string;
  enabled: boolean;
  color?: string;
}

export interface AppsSettings {
  enableCalendarApp: boolean;
  enableContactsApp: boolean;
  enableWhatsAppApp: boolean;
  /** Dropbox (app web pronto, em painel isolado). Padrão: desligado. */
  enableDropboxApp?: boolean;
  /** OneDrive (app web pronto). Padrão: desligado. */
  enableOneDriveApp?: boolean;
  /** Google Drive (app web pronto). Padrão: desligado. */
  enableGoogleDriveApp?: boolean;
  /** iCloud Drive (app web pronto). Padrão: desligado. */
  enableICloudApp?: boolean;
  /** Atalho "Escudo de Privacidade" na barra lateral. Padrão: visível. */
  enablePrivacyShieldApp?: boolean;
  customApps: CustomWebApp[];
}

export interface EmailSignature {
  id: string;
  name: string;
  defaultAccountId: string;
  html: string;
}

export interface SpellcheckSettings {
  enabled: boolean;
  checkEmailCompose: boolean;
  checkQuickRepliesAndSignatures: boolean;
  languages: string[];
}

export interface BackupSettings {
  enabled: boolean;
  destinationDir: string;
  frequencyDays: 1 | 3 | 7 | 14 | 30;
  keepLastCount: number;
  lastBackupAt?: string;
  lastBackupFile?: string;
  lastBackupSizeBytes?: number;
}

export interface ProxySettings {
  mode: 'system' | 'direct' | 'manual';
  host?: string;
  port?: number;
  bypassList?: string;
  requiresAuth: boolean;
  username: string;
  password?: string;
}

export const DEFAULT_PROXY_SETTINGS: ProxySettings = {
  mode: 'system',
  host: '',
  port: 8080,
  bypassList: 'localhost,127.0.0.1,<local>',
  requiresAuth: false,
  username: '',
  password: '',
};

export interface AppSettings {
  /**
   * Quando estas configurações foram salvas (ms). Ao abrir, o app usa a versão mais nova entre a
   * cópia interna e o settings.json (a cópia interna pode ter ficado para trás se não coube).
   */
  savedAt?: number;
  accounts: AccountSettings[];
  activeAccountId: string;
  account: AccountSettings; // Shortcut to currently active account
  ai: AISettings;
  appearance: AppearanceSettings;
  security: SecuritySettings;
  notifications?: NotificationSettings;
  calendar?: CalendarSettings;
  apps?: AppsSettings;
  signatures?: EmailSignature[];
  isPremium?: boolean;
  drafts?: DraftSettings;
  sending?: SendingSettings;
  spellcheck?: SpellcheckSettings;
  backup?: BackupSettings;
  proxy?: ProxySettings;
  localAi?: LocalAiSettings;
}

export interface SendingSettings {
  /** Tempo, em segundos, para desfazer um envio antes de ele sair de fato (0 a 30). */
  undoSendSeconds: number;
  /** Animação cinematográfica exibida ao despachar uma mensagem. */
  outgoingAnimation?: OutgoingAnimationType;
  /** Envio em massa: avisar antes de enviar para muitos destinatários (padrão: ligado). */
  massWarnEnabled?: boolean;
  /** A partir de quantos destinatários o aviso aparece (padrão 50). */
  massWarnThreshold?: number;
  /** Envio em lotes: destinatários por lote (padrão 50). */
  massBatchSize?: number;
  /** Envio em lotes: intervalo entre os lotes, em segundos (padrão 60). */
  massBatchIntervalSeconds?: number;
  /** Respeitar o limite de envio de cada conta (por dia e por hora; padrão: ligado). */
  limitsEnabled?: boolean;
  /** Limites ajustados por conta (id → destinatários por dia / por hora; perHour 0 = sem limite por hora). */
  accountLimits?: Record<string, { perDay?: number; perHour?: number }>;
}

export interface DraftSettings {
  /** Guarda automaticamente, neste computador, a mensagem que está sendo escrita. */
  autoSaveEnabled: boolean;
  /** Intervalo do salvamento automático, em minutos (1 a 60). */
  autoSaveMinutes: number;
}

const DEFAULT_MAIN_ACCOUNT: AccountSettings = {
  id: 'acc-default',
  accountName: '',
  color: '#2563eb',
  isDefault: true,
  displayName: '',
  email: '',
  role: 'Usuário',
  replyTo: '',
  organization: '',
  signature: '',
  signatureUseHtml: false,
  attachVCard: false,
  serverType: 'imap_smtp',
  incomingServer: {
    protocol: 'imap',
    host: '',
    port: 993,
    security: 'ssl',
    username: '',
    checkEveryMinutes: 10,
    checkOnStartup: true,
    leaveOnServer: true,
    deleteAfterDays: 14,
  },
  outgoingServer: {
    host: '',
    port: 465,
    security: 'ssl',
    username: '',
  },
};

export const DEFAULT_SETTINGS: AppSettings = {
  accounts: [],
  activeAccountId: '',
  account: DEFAULT_MAIN_ACCOUNT,
  ai: {
    apiKey: '',
    model: 'gemini-1.5-pro',
    autoSummarize: true,
    suggestReplies: true,
    tone: 'executive',
    language: 'pt-BR',
  },
  appearance: {
    theme: 'dark',
    ribbonStyle: 'full',
    density: 'normal',
    fontFamily: 'Inter',
    accentColor: '#2563eb',
    showUnifiedInbox: true,
  },
  security: {
    blockExternalImages: true,
    requirePasswordOnResume: false,
    enableEncryption: true,
    clearCacheOnExit: false,
    soc2ComplianceMode: true,
    privacyMode: true,
    blockTrackingPixels: true,
    blockBlockedSenders: true,
    phishingProtection: true,
    autoJunkPhishing: true,
    trackSentEmails: false,
    shareDiagnostics: false,
    downloadExternalAvatars: true,
    blockedSenders: [],
  },
  notifications: {
    notificationsEnabled: true,
    notificationSound: 'theme',
    unreadBadgeEnabled: true,
    confirmations: DEFAULT_CONFIRMATION_SETTINGS,
  },
  calendar: {
    connectedAccountIds: [],
    use24HourFormat: true,
    showWeekNumbers: false,
    weekStartsOn: 'monday',
    defaultEventDurationMinutes: 60,
  },
  apps: {
    enableCalendarApp: true,
    enableContactsApp: true,
    enableWhatsAppApp: false,
    enablePrivacyShieldApp: true,
    customApps: [],
  },
  drafts: {
    autoSaveEnabled: true,
    autoSaveMinutes: 3,
  },
  sending: {
    undoSendSeconds: 8,
    outgoingAnimation: 'airplane',
    massWarnEnabled: true,
    massWarnThreshold: 50,
    massBatchSize: 50,
    massBatchIntervalSeconds: 60,
    limitsEnabled: true,
  },
  spellcheck: {
    enabled: true,
    checkEmailCompose: true,
    checkQuickRepliesAndSignatures: true,
    languages: ['pt-BR', 'en-US'],
  },
  backup: {
    enabled: false,
    destinationDir: '',
    frequencyDays: 14,
    keepLastCount: 3,
  },
  proxy: DEFAULT_PROXY_SETTINGS,
  localAi: {
    enabled: false,
    useInCompose: true,
    useInEmailView: true,
    useOfflineTranslation: true,
    useInSearch: true,
    useInRules: true,
    useInDashboard: true,
    defaultTone: 'corporate',
    defaultLength: 'short',
    autoUnloadMinutes: 5,
    cpuProfile: 'balanced',
    gpuMode: 'auto',
    contextSize: 4096,
  },
  isPremium: false,
};
