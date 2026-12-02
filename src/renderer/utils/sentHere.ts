/**
 * Registro compacto do que foi enviado POR ESTE COMPUTADOR (Message-ID ou id local).
 * Serve para o Dashboard de equipe atribuir envios, respostas e propostas ao operador da
 * máquina — numa caixa compartilhada, a pasta Enviados do servidor tem os envios de todos.
 * Guarda até 1 ano / 20 mil envios.
 */
import type { EmailItem } from '../types/email';

const KEY = 'anectta_mail_sent_here_v1';
const KEEP_MS = 366 * 24 * 3_600_000;
const MAX = 20_000;

type Entry = [string, number]; // [id normalizado, quando]

const norm = (id?: string) => (id || '').trim().replace(/^<|>$/g, '').toLowerCase();

function load(): Entry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((e) => Array.isArray(e) && typeof e[0] === 'string') : [];
  } catch {
    return [];
  }
}

export function recordSentHere(p: { messageId?: string; localId?: string }, now = Date.now()): void {
  const ids = [norm(p.messageId), p.localId ? `local:${p.localId}` : ''].filter(Boolean);
  if (ids.length === 0) return;
  try {
    const next = load().filter((e) => now - e[1] < KEEP_MS);
    for (const id of ids) next.push([id, now]);
    localStorage.setItem(KEY, JSON.stringify(next.slice(-MAX)));
  } catch {
    /* sem armazenamento: o envio só não é atribuído ao operador */
  }
}

/** Ids (Message-ID normalizado ou "local:<id>") enviados por este computador. */
export function loadSentHere(): Set<string> {
  return new Set(load().map((e) => e[0]));
}

/** O e-mail enviado saiu deste computador? */
export function isSentHere(e: EmailItem, ids: Set<string>): boolean {
  if (e.sentHere) return true;
  if (ids.has(`local:${e.id}`)) return true;
  const mid = norm(e.messageIdHeader);
  return Boolean(mid && ids.has(mid));
}
