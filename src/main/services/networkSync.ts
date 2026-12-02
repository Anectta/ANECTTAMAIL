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
  /** Chaves públicas dos gestores (os arquivos são criptografados para elas). */
  managerKeys: string[];
  /** Só no PC do gestor: a chave pública dele e a privada (protegida pelo cofre do Windows). */
  ownPublicKey?: string;
  ownPrivateKeyEnc?: string;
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
  managerKeys: [],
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
      managerKeys: Array.isArray(raw.managerKeys) ? raw.managerKeys.filter((k: unknown) => typeof k === 'string' && parsePublicKey(k)) : [],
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
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { adminHash, adminSalt, ownPrivateKeyEnc, ...rest } = cfg;
  const own = cfg.ownPublicKey ? parsePublicKey(cfg.ownPublicKey) : null;
  return {
    ...rest,
    hasAdminPassword: Boolean(adminHash && adminSalt),
    host: hostName(),
    fileName: snapshotFileName(cfg),
    managerKeyFingerprints: cfg.managerKeys.map((k) => parsePublicKey(k)?.fingerprint || ''),
    ownKeyFingerprint: own?.fingerprint || '',
    hasOwnKey: Boolean(own && ownPrivateKeyEnc),
  };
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

// ---------------------------------------------------------------------------
// Criptografia dos arquivos (só o PC do gestor abre)
//
// Cada arquivo é cifrado com uma chave AES-256-GCM aleatória; essa chave é cifrada com a chave
// pública RSA-OAEP (SHA-256) de cada gestor. Só quem tem a chave privada (guardada no PC do
// gestor, protegida pelo cofre do Windows) consegue abrir. Sem servidor.
// ---------------------------------------------------------------------------

const KEY_PREFIX = 'ALLOMAIL-CHAVE-1:';
export const ENCRYPTED_FORMAT = 'allomail-metrics-enc';

/** "A1B2-C3D4-E5F6-7788": impressão digital curta para o TI conferir a chave. */
const fingerprintOf = (der: Buffer) =>
  crypto
    .createHash('sha256')
    .update(der)
    .digest('hex')
    .slice(0, 16)
    .toUpperCase()
    .replace(/(.{4})(?!$)/g, '$1-');

export function parsePublicKey(text: string): { key: crypto.KeyObject; fingerprint: string; text: string } | null {
  const clean = (text || '').replace(/\s+/g, '');
  if (!clean.startsWith(KEY_PREFIX)) return null;
  try {
    const der = Buffer.from(clean.slice(KEY_PREFIX.length), 'base64');
    const key = crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
    if (key.asymmetricKeyType !== 'rsa') return null;
    return { key, fingerprint: fingerprintOf(der), text: clean };
  } catch {
    return null;
  }
}

/** Gera o par de chaves do gestor (RSA 3072). */
export function generateManagerKey(): { publicKey: string; privateKeyPem: string; fingerprint: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });
  const der = publicKey.export({ format: 'der', type: 'spki' }) as Buffer;
  return {
    publicKey: KEY_PREFIX + der.toString('base64'),
    privateKeyPem: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
    fingerprint: fingerprintOf(der),
  };
}

/** Cifra o conteúdo para todas as chaves de gestor informadas. */
export function encryptForManagers(plain: string, publicKeys: string[]): string {
  const keys = publicKeys.map(parsePublicKey).filter((k): k is NonNullable<ReturnType<typeof parsePublicKey>> => Boolean(k));
  if (keys.length === 0) throw new Error('Sem chave do gestor.');
  const aesKey = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const seen = new Set<string>();
  return JSON.stringify({
    format: ENCRYPTED_FORMAT,
    version: 1,
    recipients: keys
      .filter((k) => !seen.has(k.fingerprint) && seen.add(k.fingerprint))
      .map((k) => ({
        keyId: k.fingerprint,
        encKey: crypto
          .publicEncrypt({ key: k.key, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, aesKey)
          .toString('base64'),
      })),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: data.toString('base64'),
  });
}

export type DecryptResult =
  | { kind: 'plain'; data: unknown }
  | { kind: 'decrypted'; data: unknown }
  | { kind: 'other-key' }
  | { kind: 'invalid' };

/** Abre um arquivo da pasta: criptografado (com a chave privada do gestor) ou antigo, sem criptografia. */
export function openTeamFile(raw: unknown, privateKeyPem: string | null, ownFingerprint: string): DecryptResult {
  const env = raw as { format?: string; recipients?: Array<{ keyId: string; encKey: string }>; iv?: string; tag?: string; data?: string };
  if (!env || env.format !== ENCRYPTED_FORMAT) return { kind: 'plain', data: raw };
  const mine = (env.recipients || []).find((r) => r.keyId === ownFingerprint);
  if (!mine || !privateKeyPem) return { kind: 'other-key' };
  try {
    const aesKey = crypto.privateDecrypt(
      { key: privateKeyPem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
      Buffer.from(mine.encKey, 'base64')
    );
    const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, Buffer.from(env.iv || '', 'base64'));
    decipher.setAuthTag(Buffer.from(env.tag || '', 'base64'));
    const plain = Buffer.concat([decipher.update(Buffer.from(env.data || '', 'base64')), decipher.final()]).toString('utf8');
    return { kind: 'decrypted', data: JSON.parse(plain) };
  } catch {
    return { kind: 'invalid' };
  }
}

