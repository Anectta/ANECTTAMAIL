import fs from 'fs';
import path from 'path';

/**
 * Migração da instalação antiga (Anectta MAIL) para alloM@il.
 *
 * As pastas são RENOMEADAS, nunca copiadas: é instantâneo mesmo com gigabytes de anexos e não
 * altera nenhum arquivo (senhas protegidas pelo Windows, banco de mensagens, configurações...).
 * Se a renomeação não for possível (arquivo em uso, antivírus), nada muda: o app usa as pastas
 * antigas nesta execução e tenta de novo na próxima.
 */

/** Pasta de dados antiga em %APPDATA% (nome interno do app até a v1.0.348). */
export const LEGACY_DATA_DIR_NAME = 'anectta-mail';

/** Pastas em Documentos: [nome novo, nome antigo]. */
export const DOCS_STORAGE: [string, string] = ['Arquivos do alloM@il', 'Arquivos do Anectta MAIL'];
export const DOCS_BACKUPS: [string, string] = ['alloM@il Backups', 'Anectta MAIL Backups'];

/** O que o Electron/Chromium pode criar sozinho numa pasta de dados nova (não são dados do usuário). */
const TECHNICAL_ENTRIES = new Set(
  [
    'crashpad',
    'lockfile',
    'singletonlock',
    'singletoncookie',
    'singletonsocket',
    'cache',
    'code cache',
    'gpucache',
    'dawngraphitecache',
    'dawnwebgpucache',
    'grshadercache',
    'shadercache',
    'gpupersistentcache',
    'blob_storage',
    'migration.log',
  ]
);

/** A pasta não existe ou só tem itens técnicos (nenhum dado do usuário). */
export function hasNoUserData(dir: string): boolean {
  if (!fs.existsSync(dir)) return true;
  return fs.readdirSync(dir).every((entry) => TECHNICAL_ENTRIES.has(entry.toLowerCase()));
}

export type FolderMigration = 'renomeada' | 'nada-a-migrar' | 'ja-migrada' | 'falhou';

const stamp = (now: Date) => now.toISOString().replace(/[:.]/g, '-');

/**
 * Renomeia `oldDir` para `newDir`.
 * - Se `newDir` já tem dados do usuário, não mexe em nada ("ja-migrada").
 * - Se `newDir` existe só com itens técnicos, ela é posta de lado (renomeada) antes.
 */
export function migrateFolder(
  oldDir: string,
  newDir: string,
  log: (line: string) => void,
  now: Date = new Date()
): FolderMigration {
  if (!fs.existsSync(oldDir)) return 'nada-a-migrar';
  if (path.resolve(oldDir).toLowerCase() === path.resolve(newDir).toLowerCase()) return 'nada-a-migrar';
  if (fs.existsSync(newDir) && !hasNoUserData(newDir)) {
    log(`Pasta nova já tem dados; a antiga fica como está: ${oldDir}`);
    return 'ja-migrada';
  }

  let setAside = '';
  try {
    if (fs.existsSync(newDir)) {
      setAside = `${newDir}.antes-da-migracao-${stamp(now)}`;
      fs.renameSync(newDir, setAside);
    }
    fs.renameSync(oldDir, newDir);
    log(`Pasta renomeada: ${oldDir} -> ${newDir}`);
    if (setAside) {
      try {
        fs.rmSync(setAside, { recursive: true, force: true });
      } catch {
        // só itens técnicos; se não der para apagar agora, fica para trás sem efeito
      }
    }
    return 'renomeada';
  } catch (err: any) {
    // Desfaz o "pôr de lado" para deixar tudo como estava
    if (setAside && !fs.existsSync(newDir)) {
      try {
        fs.renameSync(setAside, newDir);
      } catch {
        // nada a fazer
      }
    }
    log(`Não foi possível renomear ${oldDir} -> ${newDir}: ${err?.code || ''} ${err?.message || err}`);
    return 'falhou';
  }
}

const samePrefix = (value: string, prefix: string) => {
  const v = path.resolve(value).toLowerCase();
  const p = path.resolve(prefix).toLowerCase();
  return v === p || v.startsWith(p + path.sep);
};

/** Troca o início de um caminho salvo que apontava para a pasta antiga. */
export function rebasePath(value: string, oldDir: string, newDir: string): string {
  if (!value || !samePrefix(value, oldDir)) return value;
  return path.join(newDir, path.relative(path.resolve(oldDir), path.resolve(value)));
}

/** storage-config.json: a pasta de dados personalizada, se apontava para dentro da pasta antiga. */
export function rebaseStorageConfig(configPath: string, oldDir: string, newDir: string, log: (line: string) => void): void {
  try {
    if (!fs.existsSync(configPath)) return;
    const cfg = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const current = typeof cfg?.dataDir === 'string' ? cfg.dataDir.trim() : '';
    const next = rebasePath(current, oldDir, newDir);
    if (current && next !== current) {
      cfg.dataDir = next;
      fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2), 'utf-8');
      log(`Pasta de dados personalizada atualizada: ${current} -> ${next}`);
    }
  } catch (err: any) {
    log(`Não foi possível revisar storage-config.json: ${err?.message || err}`);
  }
}

/** Pasta em Documentos: a nova; ou a antiga, enquanto a renomeação ainda não foi possível. */
export function resolveDocsFolder(documentsDir: string, names: [string, string]): string {
  const fresh = path.join(documentsDir, names[0]);
  const legacy = path.join(documentsDir, names[1]);
  if (!fs.existsSync(fresh) && fs.existsSync(legacy)) return legacy;
  return fresh;
}

/** Destino de backup salvo nas configurações que era a pasta padrão antiga → a pasta atual. */
export function resolveBackupDestination(saved: string | undefined, documentsDir: string): string {
  const current = resolveDocsFolder(documentsDir, DOCS_BACKUPS);
  const value = (saved || '').trim();
  if (!value) return current;
  const legacyDefault = path.join(documentsDir, DOCS_BACKUPS[1]);
  if (path.resolve(value).toLowerCase() === path.resolve(legacyDefault).toLowerCase()) return current;
  return value;
}
