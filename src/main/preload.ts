import { contextBridge, ipcRenderer, webUtils } from 'electron';

// Exposed secure API bridge
const electronAPI = {
  // Corporate AI Assistant
  summarizeEmailWithAI: async (content: string, subject?: string) => {
    return ipcRenderer.invoke('ai:summarize', { content, subject });
  },

  suggestRepliesWithAI: async (content: string) => {
    return ipcRenderer.invoke('ai:suggest-replies', { content });
  },

  // Real IMAP / SMTP integration
  testImapConnection: (config: any) => ipcRenderer.invoke('mail:test-imap', config),
  // Assistente de conta: descoberta automática e teste completo (entrada + saída)
  discoverMailSettings: (email: string) => ipcRenderer.invoke('mail:autodiscover', email),
  testMailAccount: (payload: any) => ipcRenderer.invoke('mail:test-account', payload),
  fetchRealInbox: (config: any) => ipcRenderer.invoke('mail:fetch-inbox', config),
  fetchRealFolder: (config: any, folder: string, limit?: number, imapPath?: string) =>
    ipcRenderer.invoke('mail:fetch-folder', { config, folder, limit, imapPath }),
  syncAllRealFolders: (config: any, limitPerFolder?: number) =>
    ipcRenderer.invoke('mail:sync-all-folders', { config, limitPerFolder }),
  fetchOlderFolderMessages: (payload: {
    config: any;
    folder: string;
    offset?: number;
    batchSize?: number;
    imapPath?: string;
    knownUids?: number[];
    missingOnly?: boolean;
  }) => ipcRenderer.invoke('mail:fetch-older-folder', payload),
  startImapIdle: (config: any) => ipcRenderer.invoke('mail:start-idle', { config }),
  stopImapIdleAll: () => ipcRenderer.invoke('mail:stop-idle'),
  onNewMail: (callback: (accountKey: string) => void) => {
    const listener = (_event: any, key: string) => callback(key);
    ipcRenderer.on('mail:new-mail', listener);
    return () => ipcRenderer.removeListener('mail:new-mail', listener);
  },
  createImapFolder: (config: any, folderName: string, parentFolderOrPath?: string) =>
    ipcRenderer.invoke('mail:create-folder', { config, folderName, parentFolderOrPath }),
  renameImapFolder: (config: any, oldImapPath: string, newName: string) =>
    ipcRenderer.invoke('mail:rename-folder', { config, oldImapPath, newName }),
  deleteImapFolder: (config: any, imapPath: string) =>
    ipcRenderer.invoke('mail:delete-folder', { config, imapPath }),
  sendRealEmail: (config: any, emailData: any, sentCopyConfig?: any) =>
    ipcRenderer.invoke('mail:send-smtp', { config, emailData, sentCopyConfig }),
  // Registro de diagnóstico da sincronização (imap-sync.log)
  logImapSync: (message: string) => ipcRenderer.send('mail:imap-sync-log', String(message || '').slice(0, 2000)),
  applyImapServerActions: (config: any, actions: any[]) =>
    ipcRenderer.invoke('mail:imap-server-actions', { config, actions }),

  getAppVersion: () => ipcRenderer.invoke('app:version'),

  // Local PST / MBOX Storage Management (Outlook-style local data files)
  getLocalStorageInfo: (accountEmail: string) => ipcRenderer.invoke('storage:get-info', accountEmail),
  saveLocalMailbox: (payload: { accountEmail: string; protocol?: string; emails: any[] }) =>
    ipcRenderer.invoke('storage:save-mailbox', payload),
  loadLocalMailbox: (accountEmail: string) => ipcRenderer.invoke('storage:load-mailbox', accountEmail),
  openLocalStorageFolder: (accountEmail?: string) => ipcRenderer.invoke('storage:open-folder', accountEmail),

  // Instant SQLite + FTS5 Local Search (< 15ms)
  searchEmailsFts: (payload: { query: string; accountEmail?: string; folder?: string; limit?: number }) =>
    ipcRenderer.invoke('search:query', payload),
  indexEmailsFts: (payload: { emails: any[]; accountEmail?: string }) =>
    ipcRenderer.invoke('search:index-emails', payload),
  getUnindexedEmailIds: (ids: string[]) => ipcRenderer.invoke('search:unindexed-ids', ids),
  removeIndexedEmails: (ids: string[]) => ipcRenderer.invoke('search:remove-ids', ids),

  // Smart Attachments (Downloads recentes e File Dialog)
  getRecentDownloads: () => ipcRenderer.invoke('downloads:get-recent'),
  openFileDialog: () => ipcRenderer.invoke('dialog:open-files'),
  openAttachment: (filePath: string) => ipcRenderer.invoke('attachment:open', filePath),
  openComposeAttachment: (filePath: string) => ipcRenderer.invoke('compose:open-attachment', filePath),
  archiveSentAttachments: (payload: {
    messageId: string;
    attachments: Array<{ name: string; path: string; size?: number }>;
  }) => ipcRenderer.invoke('attachment:archive-sent', payload),
  showAttachmentInFolder: (filePath: string) => ipcRenderer.invoke('attachment:show-in-folder', filePath),
  saveAttachmentAs: (payload: { sourcePath: string; defaultName?: string }) =>
    ipcRenderer.invoke('attachment:save-as', payload),

  // Privacy Shield: Bloqueador de Rastreadores
  getPrivacyStats: () => ipcRenderer.invoke('privacy:get-stats'),
  resetPrivacyStats: () => ipcRenderer.invoke('privacy:reset-stats'),
  onTrackerBlocked: (callback: (data: { url: string; totalBlocked: number }) => void) => {
    const listener = (_event: any, data: any) => callback(data);
    ipcRenderer.on('privacy:tracker-blocked', listener);
    return () => ipcRenderer.removeListener('privacy:tracker-blocked', listener);
  },

  // Interactive Notifications & Dynamic Badge
  showNotification: (payload: { title: string; body: string; emailId?: string }) =>
    ipcRenderer.invoke('notifications:show', payload),
  setBadgeCount: (count: number) => ipcRenderer.invoke('app:set-badge-count', count),

  // Sons Nativos do Sistema
  playNativeSound: (type?: 'beep' | 'notification' | 'alert') =>
    ipcRenderer.invoke('system:play-sound', type),
  openSystemNotificationSettings: () =>
    ipcRenderer.invoke('system:open-notification-settings'),
  openSystemProxySettings: () =>
    ipcRenderer.invoke('system:open-proxy-settings'),
  applyProxySettings: (proxyConfig: any) =>
    ipcRenderer.invoke('proxy:apply', proxyConfig),

  // Templates e Papéis de Carta Locais em Disco
  saveLocalTemplate: (template: {
    id: string;
    name: string;
    content: string;
    background?: string;
    styles?: any;
  }) => ipcRenderer.invoke('templates:save', template),
  loadLocalTemplates: () => ipcRenderer.invoke('templates:load'),
  deleteLocalTemplate: (templateId: string) =>
    ipcRenderer.invoke('templates:delete', templateId),

  // Exportação Padrão RFC 822 (.EML) e Importação / Backup
  exportEmailToEml: (email: any) =>
    ipcRenderer.invoke('mail:export-eml-dialog', email),
  printEmail: (payload: any) =>
    ipcRenderer.invoke('mail:print-email', payload),
  exportBatchToEml: (emails: any[], directory?: string) =>
    ipcRenderer.invoke('mail:export-eml-batch', { emails, directory }),
  exportMailArchive: (emails: any[], accountEmail?: string) =>
    ipcRenderer.invoke('mail:export-archive', { emails, accountEmail }),
  importEmailsFromFile: (accountId: string) =>
    ipcRenderer.invoke('mail:import-emails', { accountId }),
  exportSettingsFile: (settingsObj: any) =>
    ipcRenderer.invoke('settings:export', settingsObj),
  importSettingsFile: () =>
    ipcRenderer.invoke('settings:import'),
  loadAppSettings: () =>
    ipcRenderer.invoke('settings:load'),
  saveAppSettings: (settingsObj: any) =>
    ipcRenderer.invoke('settings:save', settingsObj),
  loadCalendarData: () =>
    ipcRenderer.invoke('calendar:load'),
  saveCalendarData: (dataObj: any) =>
    ipcRenderer.invoke('calendar:save', dataObj),

  // Corretor ortográfico (Electron / Hunspell)
  getSpellcheckLanguages: () =>
    ipcRenderer.invoke('spellcheck:get-languages'),
  configureSpellcheck: (payload: { enabled?: boolean; languages?: string[] }) =>
    ipcRenderer.invoke('spellcheck:configure', payload),
  addWordToDictionary: (word: string) =>
    ipcRenderer.invoke('spellcheck:add-word', word),

  // Backup automático e restauração local
  getDefaultBackupDir: () =>
    ipcRenderer.invoke('backup:get-default-dir'),
  selectBackupFolder: (currentDir?: string) =>
    ipcRenderer.invoke('backup:select-folder', currentDir),
  openBackupFolder: (targetDir?: string) =>
    ipcRenderer.invoke('backup:open-folder', targetDir),
  runBackupNow: (payload?: { destinationDir?: string; keepLastCount?: number }) =>
    ipcRenderer.invoke('backup:run-now', payload),
  restoreBackupFile: () =>
    ipcRenderer.invoke('backup:restore'),

  // Armazenamento em rede / pasta personalizada do banco de dados
  getStorageConfig: () =>
    ipcRenderer.invoke('storage:get-config'),
  selectStorageFolder: (currentDir?: string) =>
    ipcRenderer.invoke('storage:select-folder', currentDir),
  openStorageFolder: (targetDir?: string) =>
    ipcRenderer.invoke('storage:open-data-folder', targetDir),
  setStorageFolder: (payload: { targetDir?: string; migrateData?: boolean }) =>
    ipcRenderer.invoke('storage:set-folder', payload),
  restartApp: () =>
    ipcRenderer.invoke('app:restart'),

  // Proteção de credenciais e cache de mensagens (sem limite do localStorage)
  protectSettingsSync: (settingsObj: any) =>
    ipcRenderer.sendSync('secure:protect-settings', settingsObj),
  revealSettingsSync: (settingsObj: any) =>
    ipcRenderer.sendSync('secure:reveal-settings', settingsObj),
  loadMessageCacheSync: () =>
    ipcRenderer.sendSync('cache:load-messages-sync'),
  loadMessageCache: () => ipcRenderer.invoke('cache:load-messages'),
  saveMessageCache: (json: string) =>
    ipcRenderer.send('cache:save-messages', json),
  saveMessageCacheNow: (json: string) => ipcRenderer.invoke('cache:save-messages-now', json),

  // Banco local de e-mails (SQLite)
  getMailStoreStatusSync: () => ipcRenderer.sendSync('store:status-sync'),
  loadMailStoreSync: () => ipcRenderer.sendSync('store:load-sync'),
  storeUpsertEmails: (records: any[]) => ipcRenderer.invoke('store:upsert', records),
  storeRemoveEmails: (ids: string[]) => ipcRenderer.invoke('store:remove', ids),
  storeGetBodies: (ids: string[]) => ipcRenderer.invoke('store:get-bodies', ids),
  // Astro Respostas Inteligentes — aprendizado
  astroLearnStart: (payload: { accountEmail: string; myAddresses: string[] }) => ipcRenderer.invoke('astro:learn-start', payload),
  astroLearnStatus: (accountEmail: string) => ipcRenderer.invoke('astro:learn-status', accountEmail),
  astroGetProfile: (accountEmail: string) => ipcRenderer.invoke('astro:get-profile', accountEmail),
  astroClearLearning: (accountEmail: string) => ipcRenderer.invoke('astro:clear-learning', accountEmail),
  astroFindSimilar: (payload: { accountEmail: string; emailId: string; k?: number }) => ipcRenderer.invoke('astro:find-similar', payload),
  astroGetConfig: (accountEmail: string) => ipcRenderer.invoke('astro:get-config', accountEmail),
  astroSetConfig: (payload: { accountEmail: string; patch: Record<string, unknown> }) => ipcRenderer.invoke('astro:set-config', payload),
  astroEvaluate: (payload: {
    accountEmail: string;
    emailId: string;
    myAddresses: string[];
    senderBlocked?: boolean;
    phishingDanger?: boolean;
    replyToSuspicious?: boolean;
  }) => ipcRenderer.invoke('astro:evaluate', payload),
  astroRecordFeedback: (payload: { accountEmail: string; inboundId: string; suggested: string; sent: string }) =>
    ipcRenderer.invoke('astro:record-feedback', payload),
  onAstroLearnProgress: (callback: (status: any) => void) => {
    const listener = (_event: any, status: any) => callback(status);
    ipcRenderer.on('astro:learn-progress', listener);
    return () => ipcRenderer.removeListener('astro:learn-progress', listener);
  },
  saveLocalMailboxIds: (payload: { accountEmail: string; protocol?: string; ids: string[] }) =>
    ipcRenderer.invoke('storage:save-mailbox-ids', payload),

  // Quick Compose Window
  openQuickCompose: () => ipcRenderer.send('quick-compose:open'),
  closeQuickCompose: () => ipcRenderer.send('quick-compose:close'),

  // Notifier Popup Window (Janela Secundária Animada sem bordas)
  showNotifier: (data: any) => ipcRenderer.invoke('notifier:show', data),
  closeNotifier: () => ipcRenderer.send('notifier:close'),
  clickNotifier: (emailId: string) => ipcRenderer.send('notifier:click', emailId),
  // Janela principal: clique no aviso de novo e-mail → abrir esse e-mail
  onNotificationEmailClicked: (callback: (emailId: string) => void) => {
    const listener = (_e: any, emailId: string) => callback(emailId);
    ipcRenderer.on('notification:email-clicked', listener);
    return () => ipcRenderer.removeListener('notification:email-clicked', listener);
  },
  getLatestNotifierData: () => ipcRenderer.invoke('notifier:get-latest'),
  onNotifierData: (callback: (data: any) => void) => {
    const listener = (_event: any, data: any) => callback(data);
    ipcRenderer.on('notifier:data', listener);
    return () => ipcRenderer.removeListener('notifier:data', listener);
  },

  getSetupCompleted: () => ipcRenderer.invoke('app:get-setup-completed'),
  setSetupCompleted: () => ipcRenderer.invoke('app:set-setup-completed'),

  // OAuth 2.0 PKCE & System Tray
  startOAuthLogin: (payload: { provider: 'microsoft' | 'google'; clientId?: string; loginHint?: string }) =>
    ipcRenderer.invoke('oauth:start', payload),
  refreshOAuthToken: (payload: { provider: 'microsoft' | 'google'; refreshToken: string; clientId?: string }) =>
    ipcRenderer.invoke('oauth:refresh', payload),
  testDavConnection: (payload: { url: string; username: string; password: string }) =>
    ipcRenderer.invoke('sync:test-dav', payload),
  syncCloudCalendar: (payload: any) =>
    ipcRenderer.invoke('sync:calendar', payload),
  pushCloudCalendarEvent: (payload: any) =>
    ipcRenderer.invoke('sync:push-calendar-event', payload),
  updateCloudCalendarEvent: (payload: any) =>
    ipcRenderer.invoke('sync:update-calendar-event', payload),
  deleteCloudCalendarEvent: (payload: any) =>
    ipcRenderer.invoke('sync:delete-calendar-event', payload),
  listCloudCalendars: (payload: any) =>
    ipcRenderer.invoke('sync:list-calendars', payload),
  syncCloudContacts: (payload: any) =>
    ipcRenderer.invoke('sync:contacts', payload),
  // Importar e-mails de outro programa direto para uma conta, em segundo plano:
  // escolher o arquivo devolve um código (os caminhos ficam no processo principal); iniciar responde na hora
  pickMailImportFiles: (mode: 'pst' | 'mbox' | 'eml' | 'folder') => ipcRenderer.invoke('mail:import-pick', { mode }),
  startMailImport: (payload: { jobId: string; token: string; accountId: string; accountEmail: string; knownMessageIds?: string[] }) =>
    ipcRenderer.invoke('mail:import-start', payload),
  cancelMailImport: (jobId: string) => ipcRenderer.invoke('mail:import-cancel', { jobId }),
  onMailImportProgress: (callback: (p: any) => void) => {
    const listener = (_e: any, p: any) => callback(p);
    ipcRenderer.on('mail:import-progress', listener);
    return () => ipcRenderer.removeListener('mail:import-progress', listener);
  },
  onMailImportBatch: (callback: (b: any) => void) => {
    const listener = (_e: any, b: any) => callback(b);
    ipcRenderer.on('mail:import-batch', listener);
    return () => ipcRenderer.removeListener('mail:import-batch', listener);
  },
  onMailImportDone: (callback: (d: any) => void) => {
    const listener = (_e: any, d: any) => callback(d);
    ipcRenderer.on('mail:import-done', listener);
    return () => ipcRenderer.removeListener('mail:import-done', listener);
  },
  importMigrationFolder: (payload: { accountId: string; mode?: 'folder' | 'pst' | 'mbox' | 'eml' }) =>
    ipcRenderer.invoke('mail:import-migration', payload),
  oneClickUnsubscribe: (url: string) =>
    ipcRenderer.invoke('mail:one-click-unsubscribe', url),
  pgpGenerateKey: (payload: { name: string; email: string; passphrase?: string }) =>
    ipcRenderer.invoke('pgp:generate-key', payload),
  pgpInspectKey: (armoredKey: string) =>
    ipcRenderer.invoke('pgp:inspect-key', armoredKey),
  pgpEncrypt: (payload: any) =>
    ipcRenderer.invoke('pgp:encrypt', payload),
  pgpSign: (payload: any) =>
    ipcRenderer.invoke('pgp:sign', payload),
  pgpDecryptVerify: (payload: any) =>
    ipcRenderer.invoke('pgp:decrypt-verify', payload),
  smimeImportP12: (payload: { p12Base64: string; passphrase: string }) =>
    ipcRenderer.invoke('smime:import-p12', payload),
  smimeInspectCert: (certContent: string) =>
    ipcRenderer.invoke('smime:inspect-cert', certContent),
  smimeSign: (payload: { text: string; certPem: string; privateKeyPem: string }) =>
    ipcRenderer.invoke('smime:sign', payload),
  smimeEncrypt: (payload: { text: string; recipientCertPems: string[] }) =>
    ipcRenderer.invoke('smime:encrypt', payload),
  smimeDecryptVerify: (payload: { pkcs7Pem: string; privateKeyPem?: string; certPem?: string }) =>
    ipcRenderer.invoke('smime:decrypt-verify', payload),
  translateEmailText: (payload: { text: string; targetLang: string; sourceLang?: string }) =>
    ipcRenderer.invoke('mail:translate-text', payload),
  setMinimizeToTray: (enabled: boolean) =>
    ipcRenderer.invoke('system:set-minimize-to-tray', enabled),

  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  maximizeWindow: () => ipcRenderer.send('window:maximize'),
  closeWindow: () => ipcRenderer.send('window:close'),
  getZoom: () => ipcRenderer.invoke('zoom:get'),
  setZoom: (factor: number) => ipcRenderer.invoke('zoom:set', factor),
  onZoomChanged: (callback: (factor: number) => void) => {
    const listener = (_event: any, factor: number) => callback(factor);
    ipcRenderer.on('zoom:changed', listener);
    return () => ipcRenderer.removeListener('zoom:changed', listener);
  },
  toggleFullScreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  isFullScreen: () => ipcRenderer.invoke('window:is-fullscreen'),
  /** Resolve caminho absoluto de um File arrastado/colado (obrigatório no Electron 32+). */
  getPathForFile: (file: File): string => {
    try {
      return webUtils.getPathForFile(file) || '';
    } catch {
      return '';
    }
  },
  /** Lê imagem nativa da área de transferência do SO (fallback para Ctrl+V no Windows). */
  readClipboardImage: (): Promise<string | null> => ipcRenderer.invoke('clipboard:read-image'),
  /** Grava um erro da tela em renderer-errors.log (pasta de dados do app). */
  logRendererError: (payload: { where: string; message: string; stack?: string; componentStack?: string }) =>
    ipcRenderer.invoke('app:log-renderer-error', payload),
  /** Dashboard de equipe: métricas por pasta compartilhada na rede local. */
  netSyncGet: () => ipcRenderer.invoke('netsync:get'),
  netSyncVerify: (password: string) => ipcRenderer.invoke('netsync:verify', password),
  netSyncSetPassword: (p: { newPassword: string; currentPassword?: string }) => ipcRenderer.invoke('netsync:set-password', p),
  netSyncSave: (p: { password: string; config: Record<string, unknown> }) => ipcRenderer.invoke('netsync:save', p),
  netSyncTest: (dir: string) => ipcRenderer.invoke('netsync:test', dir),
  netSyncGenerateKey: (password: string) => ipcRenderer.invoke('netsync:generate-key', password),
  netSyncPush: (content: string) => ipcRenderer.invoke('netsync:push', content),
  netSyncReadTeam: () => ipcRenderer.invoke('netsync:read-team'),
  onPrepareClose: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('app:prepare-close', listener);
    return () => ipcRenderer.removeListener('app:prepare-close', listener);
  },
  confirmAppClose: () => ipcRenderer.send('app:confirm-close'),

  // ---- IA Local Offline (Qwen 3 1.7B) ----
  localAiStatus: () => ipcRenderer.invoke('local-ai:status'),
  localAiDownload: (opts?: { gpuMode?: 'auto' | 'cpu' }) => ipcRenderer.invoke('local-ai:download', opts),
  localAiCancelDownload: () => ipcRenderer.invoke('local-ai:cancel-download'),
  localAiUninstall: () => ipcRenderer.invoke('local-ai:uninstall'),
  localAiGenerate: (req: any) => ipcRenderer.invoke('local-ai:generate', req),
  localAiCancelGenerate: (requestId?: string) => ipcRenderer.invoke('local-ai:cancel-generate', requestId),
  localAiUnload: () => ipcRenderer.invoke('local-ai:unload'),
  localAiTest: (opts?: any) => ipcRenderer.invoke('local-ai:test', opts),
  onLocalAiDownloadProgress: (callback: (progress: any) => void) => {
    const listener = (_event: any, progress: any) => callback(progress);
    ipcRenderer.on('local-ai:download-progress', listener);
    return () => ipcRenderer.removeListener('local-ai:download-progress', listener);
  },
  onLocalAiStreamChunk: (callback: (chunk: any) => void) => {
    const listener = (_event: any, chunk: any) => callback(chunk);
    ipcRenderer.on('local-ai:stream-chunk', listener);
    return () => ipcRenderer.removeListener('local-ai:stream-chunk', listener);
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);

const updaterAPI = {
  onUpdateAvailable: (callback: (version: string) => void) => {
    const listener = (_event: any, version: string) => callback(version);
    ipcRenderer.on('update-available', listener);
    return () => ipcRenderer.removeListener('update-available', listener);
  },
  onDownloadProgress: (callback: (percent: number) => void) => {
    const listener = (_event: any, percent: number) => callback(percent);
    ipcRenderer.on('download-progress', listener);
    return () => ipcRenderer.removeListener('download-progress', listener);
  },
  onUpdateError: (callback: (message: string) => void) => {
    const listener = (_event: any, message: string) => callback(message);
    ipcRenderer.on('update-error', listener);
    return () => ipcRenderer.removeListener('update-error', listener);
  },
  getPendingUpdate: () => ipcRenderer.invoke('updater:get-pending'),
  checkForUpdatesManual: () => ipcRenderer.invoke('updater:check-manual'),
  startDownload: () => ipcRenderer.send('iniciar-download-atualizacao'),
  // Canal de resgate (versão bloqueada remotamente ou falha de instalação detectada)
  getRescueState: () => ipcRenderer.invoke('rescue:get-state'),
  startRescueInstall: () => ipcRenderer.invoke('rescue:install'),
  openRescueDownloadPage: () => ipcRenderer.invoke('rescue:open-download-page'),
  onRescueState: (callback: (state: any) => void) => {
    const listener = (_event: any, state: any) => callback(state);
    ipcRenderer.on('rescue:state', listener);
    return () => ipcRenderer.removeListener('rescue:state', listener);
  },
  onRescueProgress: (callback: (percent: number) => void) => {
    const listener = (_event: any, percent: number) => callback(percent);
    ipcRenderer.on('rescue:progress', listener);
    return () => ipcRenderer.removeListener('rescue:progress', listener);
  },
  onRescueError: (callback: (message: string) => void) => {
    const listener = (_event: any, message: string) => callback(message);
    ipcRenderer.on('rescue:error', listener);
    return () => ipcRenderer.removeListener('rescue:error', listener);
  },
};

contextBridge.exposeInMainWorld('updaterAPI', updaterAPI);
