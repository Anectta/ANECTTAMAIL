/**
 * Grupos de Contatos (ContactGroup): listas com nome para enviar e-mail para várias pessoas.
 *
 * Modelo: cada grupo guarda os ids dos contatos que fazem parte dele (relação muitos-para-muitos:
 * um contato pode estar em vários grupos e um grupo tem vários contatos). Fica salvo no
 * computador, como os Contatos ("anectta_mail_contact_groups_v1").
 *
 * Também traz as funções dos campos de destinatários (Para, Cc, CCO): separar os endereços,
 * incluir os de um grupo sem repetir ninguém e trocar o nome de um grupo pelos endereços dele.
 */
import type { CorporateContact } from '../components/ContactsView';

export interface ContactGroup {
  id: string;
  name: string;
  /** Ids dos contatos do grupo (tabela de Contatos). */
  contactIds: string[];
  createdAt: string;
  updatedAt?: string;
}

export const CONTACT_GROUPS_KEY = 'anectta_mail_contact_groups_v1';
/** Marca de que os grupos antigos (texto em cada contato) já viraram ContactGroup. */
export const CONTACT_GROUPS_MIGRATED_KEY = 'anectta_mail_contact_groups_migrated_v1';
export const GROUP_NAME_MAX = 60;

const fold = (s: string) =>
  (s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const normalizeGroupName = (name: string) => (name || '').replace(/\s+/g, ' ').trim();
/** Mesmo nome de grupo (sem diferenciar maiúsculas/minúsculas e acentos). */
export const sameGroupName = (a: string, b: string) => fold(a) === fold(b);

const unique = <T,>(list: T[]) => Array.from(new Set(list));
export const newGroupId = () => `group-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// ---- Armazenamento

export function parseContactGroups(raw: unknown): ContactGroup[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ContactGroup[] = [];
  for (const g of raw) {
    if (!g || typeof g !== 'object') continue;
    const { id, name, contactIds, createdAt, updatedAt } = g as Record<string, unknown>;
    if (typeof id !== 'string' || !id || seen.has(id) || typeof name !== 'string' || !normalizeGroupName(name)) continue;
    seen.add(id);
    out.push({
      id,
      name: normalizeGroupName(name),
      contactIds: Array.isArray(contactIds) ? unique(contactIds.filter((c): c is string => typeof c === 'string' && !!c)) : [],
      createdAt: typeof createdAt === 'string' ? createdAt : new Date(0).toISOString(),
      ...(typeof updatedAt === 'string' ? { updatedAt } : {}),
    });
  }
  return out;
}

export function loadContactGroups(): ContactGroup[] {
  try {
    return parseContactGroups(JSON.parse(localStorage.getItem(CONTACT_GROUPS_KEY) || '[]'));
  } catch {
    return [];
  }
}

export function saveContactGroups(groups: ContactGroup[]): void {
  try {
    localStorage.setItem(CONTACT_GROUPS_KEY, JSON.stringify(groups));
  } catch {
    // sem armazenamento: os grupos valem só nesta sessão
  }
}

// ---- Criar, editar e excluir

export type GroupResult = { ok: true; groups: ContactGroup[]; group: ContactGroup } | { ok: false; error: string };

function validateName(groups: ContactGroup[], name: string, exceptId?: string): string | { error: string } {
  const clean = normalizeGroupName(name);
  if (!clean) return { error: 'Dê um nome ao grupo.' };
  if (clean.length > GROUP_NAME_MAX) return { error: `Use um nome com até ${GROUP_NAME_MAX} caracteres.` };
  const dup = groups.find((g) => g.id !== exceptId && sameGroupName(g.name, clean));
  if (dup) return { error: `Já existe um grupo chamado "${dup.name}".` };
  return clean;
}

export function createGroup(groups: ContactGroup[], name: string, contactIds: string[] = [], now = new Date()): GroupResult {
  const clean = validateName(groups, name);
  if (typeof clean !== 'string') return { ok: false, error: clean.error };
  const group: ContactGroup = { id: newGroupId(), name: clean, contactIds: unique(contactIds.filter(Boolean)), createdAt: now.toISOString() };
  return { ok: true, groups: [...groups, group], group };
}

export function updateGroup(
  groups: ContactGroup[],
  id: string,
  patch: { name?: string; contactIds?: string[] },
  now = new Date()
): GroupResult {
  const current = groups.find((g) => g.id === id);
  if (!current) return { ok: false, error: 'Grupo não encontrado.' };
  let name = current.name;
  if (patch.name !== undefined) {
    const clean = validateName(groups, patch.name, id);
    if (typeof clean !== 'string') return { ok: false, error: clean.error };
    name = clean;
  }
  const group: ContactGroup = {
    ...current,
    name,
    contactIds: patch.contactIds ? unique(patch.contactIds.filter(Boolean)) : current.contactIds,
    updatedAt: now.toISOString(),
  };
  return { ok: true, groups: groups.map((g) => (g.id === id ? group : g)), group };
}

export const deleteGroup = (groups: ContactGroup[], id: string) => groups.filter((g) => g.id !== id);

/** Contato excluído: sai de todos os grupos. */
export function removeContactFromGroups(groups: ContactGroup[], contactId: string): ContactGroup[] {
  if (!groups.some((g) => g.contactIds.includes(contactId))) return groups;
  return groups.map((g) => (g.contactIds.includes(contactId) ? { ...g, contactIds: g.contactIds.filter((c) => c !== contactId) } : g));
}

/** Define exatamente em quais grupos o contato está (formulário do contato). */
export function setContactGroups(groups: ContactGroup[], contactId: string, groupIds: string[], now = new Date()): ContactGroup[] {
  const want = new Set(groupIds);
  let changed = false;
  const next = groups.map((g) => {
    const has = g.contactIds.includes(contactId);
    if (want.has(g.id) === has) return g;
    changed = true;
    return {
      ...g,
      contactIds: has ? g.contactIds.filter((c) => c !== contactId) : [...g.contactIds, contactId],
      updatedAt: now.toISOString(),
    };
  });
  return changed ? next : groups;
}

/** Inclui o contato nos grupos com estes nomes (cria os que não existem). Usado na importação. */
export function addContactToGroupNames(groups: ContactGroup[], contactId: string, names: string[], now = new Date()): ContactGroup[] {
  let next = groups;
  for (const raw of names) {
    const name = normalizeGroupName(raw);
    if (!name || name.length > GROUP_NAME_MAX) continue;
    const existing = next.find((g) => sameGroupName(g.name, name));
    if (existing) {
      if (existing.contactIds.includes(contactId)) continue;
      next = next.map((g) => (g.id === existing.id ? { ...g, contactIds: [...g.contactIds, contactId], updatedAt: now.toISOString() } : g));
    } else {
      next = [...next, { id: newGroupId(), name, contactIds: [contactId], createdAt: now.toISOString() }];
    }
  }
  return next;
}

/**
 * Grupos antigos (nomes digitados em cada contato, campo "groups") viram ContactGroup.
 * O campo sai dos contatos para haver uma fonte só.
 */
export function migrateTagGroups(
  contacts: CorporateContact[],
  groups: ContactGroup[],
  now = new Date()
): { contacts: CorporateContact[]; groups: ContactGroup[]; changed: boolean } {
  if (!contacts.some((c) => c.groups && c.groups.length > 0)) return { contacts, groups, changed: false };
  let next = groups;
  const cleaned = contacts.map((c) => {
    if (!c.groups) return c;
    if (c.groups.length > 0) next = addContactToGroupNames(next, c.id, c.groups, now);
    const { groups: _old, ...rest } = c;
    return rest;
  });
  return { contacts: cleaned, groups: next, changed: true };
}

// ---- Consultas

export const groupsOfContact = (groups: ContactGroup[], contactId: string) =>
  groups.filter((g) => g.contactIds.includes(contactId));

export const sortGroups = (groups: ContactGroup[]) => [...groups].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

/** Contatos do grupo que ainda existem (na ordem do grupo). */
export function groupMembers(group: ContactGroup, contacts: CorporateContact[]): CorporateContact[] {
  const byId = new Map(contacts.map((c) => [c.id, c]));
  return group.contactIds.map((id) => byId.get(id)).filter((c): c is CorporateContact => Boolean(c));
}

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

/** Endereços do grupo, sem repetir (minúsculas). */
export function groupMemberEmails(group: ContactGroup, contacts: CorporateContact[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const c of groupMembers(group, contacts)) {
    const email = (c.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email) || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

export const findGroupByName = (groups: ContactGroup[], name: string) =>
  groups.find((g) => sameGroupName(g.name, name));

// ---- Campos de destinatários (Para, Cc, CCO)

/** Separa "a@x.com, "Silva, Ana" <ana@y.com>; b@z.com" em itens (vírgula/; fora de aspas e de <>). */
export function splitRecipientTokens(raw: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  let inAngle = false;
  for (const ch of raw || '') {
    if (ch === '"' && !inAngle) inQuotes = !inQuotes;
    else if (ch === '<' && !inQuotes) inAngle = true;
    else if (ch === '>' && !inQuotes) inAngle = false;
    if ((ch === ',' || ch === ';') && !inQuotes && !inAngle) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Endereço de um item ("Ana <ana@x.com>" → "ana@x.com"); null se não for um e-mail. */
export function tokenAddress(token: string): string | null {
  const m = token.match(/<([^>]+)>/);
  const addr = (m ? m[1] : token).trim().replace(/^mailto:/i, '').toLowerCase();
  return EMAIL_RE.test(addr) ? addr : null;
}

export function addressesIn(...fields: string[]): Set<string> {
  const out = new Set<string>();
  for (const f of fields) for (const t of splitRecipientTokens(f)) {
    const a = tokenAddress(t);
    if (a) out.add(a);
  }
  return out;
}

/**
 * Inclui endereços no campo sem repetir nenhum que já esteja nele ou nos outros campos da
 * mensagem (Para/Cc/CCO).
 */
export function addAddressesToField(
  fieldValue: string,
  addresses: string[],
  otherFields: string[] = []
): { value: string; added: number; skipped: number } {
  const tokens = splitRecipientTokens(fieldValue);
  const present = addressesIn(fieldValue, ...otherFields);
  let added = 0;
  let skipped = 0;
  for (const raw of addresses) {
    const addr = (raw || '').trim().toLowerCase();
    if (!EMAIL_RE.test(addr)) continue;
    if (present.has(addr)) {
      skipped += 1;
      continue;
    }
    present.add(addr);
    tokens.push(addr);
    added += 1;
  }
  return { value: tokens.join(', '), added, skipped };
}

/** Trecho do campo em que o cursor está (o que a pessoa está digitando). */
export function tokenRangeAt(value: string, caret: number): { start: number; end: number; text: string } {
  const pos = Math.max(0, Math.min(caret, value.length));
  let start = pos;
  while (start > 0 && value[start - 1] !== ',' && value[start - 1] !== ';') start -= 1;
  let end = pos;
  while (end < value.length && value[end] !== ',' && value[end] !== ';') end += 1;
  return { start, end, text: value.slice(start, pos).trim() };
}

/**
 * No envio: nomes de grupo digitados nos campos viram os endereços do grupo, sem repetir
 * ninguém entre Para, Cc e CCO (o primeiro lugar em que o endereço aparece vale).
 * Sem nome de grupo nos campos, nada muda.
 */
export function resolveGroupRecipients(
  fields: { to: string; cc: string; bcc: string },
  groups: ContactGroup[],
  contacts: CorporateContact[]
): { to: string; cc: string; bcc: string; expanded: Array<{ name: string; added: number }>; changed: boolean } {
  const isGroupToken = (t: string) => !tokenAddress(t) && Boolean(findGroupByName(groups, t));
  const all = [fields.to, fields.cc, fields.bcc];
  if (!all.some((f) => splitRecipientTokens(f).some(isGroupToken))) {
    return { ...fields, expanded: [], changed: false };
  }
  const seen = new Set<string>();
  const expanded: Array<{ name: string; added: number }> = [];
  const resolveField = (raw: string) => {
    const out: string[] = [];
    for (const t of splitRecipientTokens(raw)) {
      const addr = tokenAddress(t);
      if (addr) {
        if (seen.has(addr)) continue;
        seen.add(addr);
        out.push(t);
        continue;
      }
      const group = findGroupByName(groups, t);
      if (!group) {
        out.push(t);
        continue;
      }
      let added = 0;
      for (const email of groupMemberEmails(group, contacts)) {
        if (seen.has(email)) continue;
        seen.add(email);
        out.push(email);
        added += 1;
      }
      expanded.push({ name: group.name, added });
    }
    return out.join(', ');
  };
  return { to: resolveField(fields.to), cc: resolveField(fields.cc), bcc: resolveField(fields.bcc), expanded, changed: true };
}

// ---- Sugestões ao digitar

export interface RecipientSuggestions {
  groups: Array<{ group: ContactGroup; emails: string[] }>;
  contacts: CorporateContact[];
}

export function searchRecipientSuggestions(
  fragment: string,
  contacts: CorporateContact[],
  groups: ContactGroup[],
  exclude: Set<string>,
  limits = { groups: 4, contacts: 6 }
): RecipientSuggestions {
  const q = fold(fragment);
  if (!q) return { groups: [], contacts: [] };
  const rank = (text: string) => (fold(text).startsWith(q) ? 0 : 1);

  const groupHits = groups
    .filter((g) => fold(g.name).includes(q))
    .map((g) => ({ group: g, emails: groupMemberEmails(g, contacts) }))
    .filter((x) => x.emails.length > 0)
    .sort((a, b) => rank(a.group.name) - rank(b.group.name) || a.group.name.localeCompare(b.group.name, 'pt-BR'))
    .slice(0, limits.groups);

  const contactHits = contacts
    .filter((c) => {
      const email = (c.email || '').toLowerCase();
      if (!email || exclude.has(email)) return false;
      return fold(c.name || '').includes(q) || email.includes(q);
    })
    .sort(
      (a, b) =>
        Math.min(rank(a.name || ''), rank(a.email)) - Math.min(rank(b.name || ''), rank(b.email)) ||
        (a.name || a.email).localeCompare(b.name || b.email, 'pt-BR')
    )
    .slice(0, limits.contacts);

  return { groups: groupHits, contacts: contactHits };
}
