import type { CustomFolder, EmailItem, MailFolder } from '@/types/email';
import type { MailImportFolder } from '../../types/electron';
import { normalizeMessageId } from './importReconcile';
import { getEmailTimestampMs } from './dateSortUtils';

/**
 * Lotes de uma importação em segundo plano (.pst/.mbox/.eml) entrando na conta aos poucos.
 *
 *  - As pastas do arquivo viram pastas da conta; pasta de mesmo nome no mesmo lugar é
 *    reaproveitada. O mapa de pastas vale para a importação inteira (os lotes seguintes
 *    usam as mesmas pastas).
 *  - E-mail que a conta já tem (mesmo Message-ID) não entra de novo.
 */

/** Registra no mapa as pastas do lote e devolve as que precisam ser criadas na conta. */
export function mapImportedFolders(
  incoming: MailImportFolder[],
  accountId: string,
  accountFolders: CustomFolder[],
  idMap: Map<string, string>,
  nowIso = new Date().toISOString()
): CustomFolder[] {
  const created: CustomFolder[] = [];
  for (const f of incoming) {
    if (idMap.has(f.id)) continue;
    const parent = f.parentSystem || (f.parentId ? idMap.get(f.parentId) || f.parentId : undefined);
    const existing = [...accountFolders, ...created].find(
      (cf) =>
        cf.id === f.id ||
        (cf.name.toLowerCase() === f.name.toLowerCase() && (cf.parentFolder || undefined) === parent)
    );
    if (existing) {
      idMap.set(f.id, existing.id);
      continue;
    }
    idMap.set(f.id, f.id);
    created.push({
      id: f.id,
      name: f.name,
      accountId,
      parentFolder: parent as MailFolder | undefined,
      order: accountFolders.length + created.length,
      createdAt: nowIso,
    });
  }
  return created;
}

/**
 * Junta o lote à lista (mais novos primeiro), já nas pastas da conta.
 * `skippedIds`: e-mails do lote que a conta já tinha (mesmo Message-ID) — o processo principal
 * já os gravou no banco, então devem ser apagados de lá.
 */
export function mergeImportedBatch(
  prev: EmailItem[],
  batch: EmailItem[],
  accountId: string,
  idMap: Map<string, string>
): { next: EmailItem[]; added: number; skippedIds: string[] } {
  const haveIds = new Set<string>();
  const haveMessageIds = new Set<string>();
  for (const e of prev) {
    haveIds.add(e.id);
    if (e.accountId !== accountId) continue;
    const key = normalizeMessageId(e.messageIdHeader);
    if (key) haveMessageIds.add(key);
  }
  const added: EmailItem[] = [];
  const skippedIds: string[] = [];
  for (const raw of batch) {
    if (!raw || haveIds.has(raw.id)) continue;
    const key = normalizeMessageId(raw.messageIdHeader);
    if (key && haveMessageIds.has(key)) {
      skippedIds.push(raw.id);
      continue;
    }
    if (key) haveMessageIds.add(key);
    haveIds.add(raw.id);
    const mapped = idMap.get(raw.folder);
    added.push(mapped && mapped !== raw.folder ? { ...raw, folder: mapped as MailFolder } : raw);
  }
  if (added.length === 0) return { next: prev, added: 0, skippedIds };
  const next = [...added, ...prev];
  next.sort((a, b) => getEmailTimestampMs(b) - getEmailTimestampMs(a));
  return { next, added: added.length, skippedIds };
}
