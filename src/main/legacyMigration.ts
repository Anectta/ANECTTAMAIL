/**
 * Migração automática da instalação antiga (Anectta MAIL) para alloM@il, na primeira abertura.
 *
 * ATENÇÃO: este módulo precisa ser o PRIMEIRO import do main.ts (logo depois de 'electron'):
 * ele roda ao ser importado, antes de qualquer outra parte do app tocar na pasta de dados.
 *
 * - %APPDATA%\anectta-mail            -> %APPDATA%\allomail (contas, senhas, e-mails, configurações)
 * - Documentos\Arquivos do Anectta MAIL -> Documentos\Arquivos do alloM@il (cópias .pst/.mbox, índice)
 * - Documentos\Anectta MAIL Backups     -> Documentos\alloM@il Backups
 *
 * Só renomeia (instantâneo, nenhum arquivo é alterado). Se não der, usa as pastas antigas nesta
 * execução e tenta de novo na próxima. O registro fica em <pasta de dados>\migration.log.
 */
import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import {
  DOCS_BACKUPS,
  DOCS_STORAGE,
  LEGACY_DATA_DIR_NAME,
  migrateFolder,
  rebaseStorageConfig,
  type FolderMigration,
} from './services/legacyMigrationCore';

export interface LegacyMigrationResult {
  dataDir: FolderMigration;
  docsStorage: FolderMigration;
  docsBackups: FolderMigration;
  /** Pasta de dados usada nesta execução. */
  userData: string;
}

function runLegacyMigration(): LegacyMigrationResult {
  const lines: string[] = [];
  const log = (line: string) => lines.push(`[${new Date().toISOString()}] ${line}`);

  const newDataDir = app.getPath('userData');
  const oldDataDir = path.join(app.getPath('appData'), LEGACY_DATA_DIR_NAME);

  const dataDir = migrateFolder(oldDataDir, newDataDir, log);
  if (dataDir === 'falhou') {
    // Usa a pasta antiga nesta execução: tudo continua funcionando como antes
    app.setPath('userData', oldDataDir);
    log(`Usando a pasta antiga nesta execução: ${oldDataDir}`);
  } else if (dataDir === 'renomeada') {
    rebaseStorageConfig(path.join(newDataDir, 'storage-config.json'), oldDataDir, newDataDir, log);
    // O cache do atualizador antigo (%LOCALAPPDATA%\anectta-mail-updater) fica: o instalador que
    // fez esta atualização pode ainda estar rodando de lá.
  }

  let docsStorage: FolderMigration = 'nada-a-migrar';
  let docsBackups: FolderMigration = 'nada-a-migrar';
  try {
    const documents = app.getPath('documents');
    docsStorage = migrateFolder(path.join(documents, DOCS_STORAGE[1]), path.join(documents, DOCS_STORAGE[0]), log);
    docsBackups = migrateFolder(path.join(documents, DOCS_BACKUPS[1]), path.join(documents, DOCS_BACKUPS[0]), log);
  } catch (err: any) {
    log(`Pastas de Documentos não revisadas: ${err?.message || err}`);
  }

  const userData = app.getPath('userData');
  if (lines.length > 0) {
    try {
      fs.mkdirSync(userData, { recursive: true });
      fs.appendFileSync(path.join(userData, 'migration.log'), lines.join('\n') + '\n', 'utf-8');
    } catch {
      // registro é opcional
    }
  }
  return { dataDir, docsStorage, docsBackups, userData };
}

export const legacyMigration: LegacyMigrationResult = (() => {
  try {
    return runLegacyMigration();
  } catch (err: any) {
    console.warn('[MIGRACAO] Falha inesperada; o app segue com as pastas atuais:', err?.message || err);
    return { dataDir: 'falhou', docsStorage: 'falhou', docsBackups: 'falhou', userData: app.getPath('userData') };
  }
})();
