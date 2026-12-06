import path from 'path';
import { fileURLToPath } from 'url';

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:']);

const ALLOWED_DEFAULT_SESSION_PERMISSIONS = new Set([
  'clipboard-read',
  'clipboard-sanitized-write',
]);

export type SafeExternalUrlResult =
  | { ok: true; url: string; protocol: 'https:' | 'http:' | 'mailto:'; hostname: string }
  | { ok: false; error: string };

/**
 * Valida estritamente uma URL antes de repassá-la ao `shell.openExternal`.
 * Bloqueia esquemas perigosos (file:, javascript:, ms-msdt:, search-ms:, data:, etc.)
 * e caracteres de controle.
 */
export function parseSafeExternalUrl(rawUrl: string): SafeExternalUrlResult {
  if (typeof rawUrl !== 'string') {
    return { ok: false, error: 'URL inválida' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, error: 'URL inválida' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'URL inválida' };
  }

  if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
    return { ok: false, error: `Protocolo não permitido: ${parsed.protocol}` };
  }

  if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.hostname) {
    return { ok: false, error: 'Endereço sem domínio válido' };
  }

  return {
    ok: true,
    url: parsed.href,
    protocol: parsed.protocol as 'https:' | 'http:' | 'mailto:',
    hostname: parsed.hostname.toLowerCase(),
  };
}

function normalizeFsPath(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * Confirma se a URL de origem de um frame/requisição pertence à própria interface do alloM@il.
 * Em produção (`isDev === false`), aceita exclusivamente o arquivo `dist/index.html` local
 * (com ou sem `#hash` / `?query`) e rejeita `localhost:5173`.
 */
export function isTrustedAppUrl(
  rawUrl: string,
  appIndexFilePath: string,
  isDev: boolean
): boolean {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.protocol === 'file:') {
    try {
      const actualPath = normalizeFsPath(fileURLToPath(parsed));
      const expectedPath = normalizeFsPath(appIndexFilePath);
      return actualPath === expectedPath;
    } catch {
      return false;
    }
  }

  if (isDev && parsed.protocol === 'http:') {
    return parsed.origin === 'http://localhost:5173' || parsed.origin === 'http://127.0.0.1:5173';
  }

  return false;
}

/**
 * Gera o cabeçalho HTTP `Content-Security-Policy` aplicado ao documento principal do alloM@il
 * via `onHeadersReceived`, incluindo diretivas ignoradas pela `<meta>` tag (como `frame-ancestors`).
 */
export function buildAppCspHeader(isDev: boolean): string {
  const devHttp = isDev ? ' http://localhost:5173 http://127.0.0.1:5173' : '';
  const devWs = isDev ? ' ws://localhost:5173 ws://127.0.0.1:5173' : '';
  return [
    `default-src 'self'${devHttp}`,
    `script-src 'self' 'unsafe-inline'${devHttp}`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com${devHttp}`,
    `font-src 'self' https://fonts.gstatic.com${devHttp}`,
    `img-src 'self' data: https:${devHttp}`,
    `connect-src 'self' https:${devHttp}${devWs}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ') + ';';
}

/**
 * Política deny-by-default para a sessão principal (`session.defaultSession`):
 * bloqueia câmera, microfone, geolocalização, USB/HID, captura de tela, etc.
 * (O WhatsApp Web usa a partição isolada `persist:whatsapp` com sua própria política.)
 */
export function isDefaultSessionPermissionAllowed(permission: string): boolean {
  return ALLOWED_DEFAULT_SESSION_PERMISSIONS.has(permission);
}
