/**
 * Sincronização de métricas por PASTA COMPARTILHADA na rede local (sem servidor).
 *
 * - Cada computador grava um arquivo `{operador}__{computador}.json` na pasta (ex.: \\PC-GESTOR\Metricas$),
 *   primeiro como `.tmp` e depois renomeando para `.json` (o gestor nunca lê arquivo pela metade).
 * - Sem rede: guarda o último arquivo na pasta de dados do app e tenta de novo a cada minuto.
 * - Perfil Gestor: lê os arquivos `.json` da pasta para o dashboard da equipe.
 * - A seção é protegida por uma "senha de TI" (scrypt), separada da senha de bloqueio do app.
 *   Esqueceu a senha? Apague `network-sync.json` na pasta de dados do app e configure de novo.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

export type NetProfile = 'colaborador' | 'gestor';

export interface NetSyncConfig {
  enabled: boolean;
  uncPath: string;
  profile: NetProfile;
  operatorName: string;
  operatorEmail: string;
  intervalMinutes: number;
  adminSalt?: string;
  adminHash?: string;
}

export interface NetSyncStatus {
  lastWriteAt?: number;
  lastWriteOk?: boolean;
  lastError?: string;
  pending?: boolean;
  fileName?: string;
}

export const DEFAULT_CONFIG: NetSyncConfig = {
  enabled: false,
  uncPath: '',
  profile: 'colaborador',
  operatorName: '',
  operatorEmail: '',
  intervalMinutes: 5,
};

const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024;

export function slugify(text: string): string {
  return (
    (text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'operador'
  );
}

export const hostName = () => (os.hostname() || 'PC').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 40);

export const snapshotFileName = (cfg: Pick<NetSyncConfig, 'operatorName'>, host = hostName()) =>
  `${slugify(cfg.operatorName)}__${host}.json`;

// ---------------------------------------------------------------------------
// Senha de TI
// ---------------------------------------------------------------------------

export function hashPassword(password: string, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return { salt, hash };
}

export function checkPassword(cfg: NetSyncConfig, password: string): boolean {
  if (!cfg.adminHash || !cfg.adminSalt) return false;
  const { hash } = hashPassword(password || '', cfg.adminSalt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(cfg.adminHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// Configuração (arquivo na pasta de dados do app)
// ---------------------------------------------------------------------------

export function readConfig(file: string): NetSyncConfig {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      ...DEFAULT_CONFIG,
      ...raw,
      enabled: Boolean(raw.enabled),
      profile: raw.profile === 'gestor' ? 'gestor' : 'colaborador',
      intervalMinutes: [1, 5, 10, 15, 30, 60].includes(Number(raw.intervalMinutes)) ? Number(raw.intervalMinutes) : 5,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function writeConfig(file: string, cfg: NetSyncConfig): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

/** A configuração sem a senha (para a tela). */
export function publicConfig(cfg: NetSyncConfig) {
  const { adminHash, adminSalt, ...rest } = cfg;
  return { ...rest, hasAdminPassword: Boolean(adminHash && adminSalt), host: hostName(), fileName: snapshotFileName(cfg) };
}

// ---------------------------------------------------------------------------
// Pasta de rede
// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Grava `.tmp` e renomeia para `.json` (com novas tentativas se o gestor estiver lendo o arquivo). */
export async function writeAtomic(dir: string, fileName: string, content: string): Promise<void> {
  const finalPath = path.join(dir, fileName);
  const tmpPath = finalPath.replace(/\.json$/i, '') + '.tmp';
  await fs.promises.writeFile(tmpPath, content, 'utf8');
  let lastErr: unknown;
  for (let i = 0; i < 5; i++) {
    try {
      await fs.promises.rename(tmpPath, finalPath);
      return;
    } catch (err) {
      lastErr = err;
      await sleep(300 * (i + 1));
    }
  }
  await fs.promises.unlink(tmpPath).catch(() => {});
  throw lastErr;
}

export function friendlyFsError(err: unknown, dir: string): string {
  const code = (err as NodeJS.ErrnoException)?.code || '';
  if (code === 'ENOENT' || code === 'ENOTDIR') return `Pasta não encontrada: ${dir}`;
  if (code === 'EACCES' || code === 'EPERM') return 'Sem permissão de escrita na pasta. Peça ao TI para liberar "Alterar" para este usuário.';
  if (code === 'EBUSY') return 'O arquivo está em uso por outro computador. Tentando de novo em seguida.';
  if (code === 'ETIMEDOUT' || code === 'EHOSTUNREACH' || code === 'ENETUNREACH' || code === 'EIO')
    return 'O computador da pasta não respondeu (rede fora do ar ou PC desligado).';
  return (err as Error)?.message || 'Erro desconhecido ao acessar a pasta.';
}

/** Testa se dá para gravar e renomear na pasta (como o envio real faz). */
export async function testWrite(dir: string): Promise<{ ok: boolean; error?: string }> {
  if (!dir.trim()) return { ok: false, error: 'Informe o caminho da pasta compartilhada.' };
  const name = `.allomail-teste__${hostName()}.json`;
  try {
    await writeAtomic(dir, name, JSON.stringify({ teste: true, at: Date.now() }));
    await fs.promises.unlink(path.join(dir, name)).catch(() => {});
    return { ok: true };
  } catch (err) {
    return { ok: false, error: friendlyFsError(err, dir) };
  }
}

/** Lê os arquivos de métricas da equipe (perfil Gestor). */
export async function readTeam(dir: string): Promise<{ ok: boolean; error?: string; files: Array<{ file: string; mtime: number; data: unknown }> }> {
  try {
    const names = (await fs.promises.readdir(dir)).filter((n) => /\.json$/i.test(n) && !n.startsWith('.'));
    const files: Array<{ file: string; mtime: number; data: unknown }> = [];
    for (const name of names.slice(0, 500)) {
      try {
        const full = path.join(dir, name);
        const st = await fs.promises.stat(full);
        if (!st.isFile() || st.size > MAX_SNAPSHOT_BYTES) continue;
        const data = JSON.parse(await fs.promises.readFile(full, 'utf8'));
        files.push({ file: name, mtime: st.mtimeMs, data });
      } catch {
        // arquivo corrompido ou sendo trocado: fica para a próxima leitura
      }
    }
    return { ok: true, files };
  } catch (err) {
    return { ok: false, error: friendlyFsError(err, dir), files: [] };
  }
}

export const MAX_SNAPSHOT_SIZE = MAX_SNAPSHOT_BYTES;
