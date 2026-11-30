import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./mailService', () => ({
  MailService: { saveAttachmentCache: vi.fn((_id: string, att: any) => ({ filename: att.filename, size: att.size || 0 })) },
  resolveCidImagesInHtml: (html: string) => html,
}));
vi.mock('./mailStore', () => ({ MailStore: { get: () => ({ isAvailable: () => false }) } }));

import { importIntoAccount, type ImportBatch, type ImportProgress } from './mailImport';

const mboxWith = (n: number) =>
  Array.from(
    { length: n },
    (_, i) =>
      `From fulano@ex.com Mon Jan  1 00:00:00 2024\nMessage-ID: <m${i}@ex.com>\nFrom: Fulano <fulano@ex.com>\n` +
      `To: voce@ex.com\nSubject: Teste ${i}\nDate: Mon, 1 Jan 2024 00:00:00 +0000\n\nCorpo ${i}\n`
  ).join('\n');

describe('importação em segundo plano', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'allomail-import-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('entrega os e-mails em lotes na hora e não os repete no resultado', async () => {
    const file = path.join(dir, 'Clientes.mbox');
    fs.writeFileSync(file, mboxWith(450));
    const batches: ImportBatch[] = [];
    const res = await importIntoAccount({
      accountId: 'acc',
      accountEmail: 'voce@ex.com',
      mode: 'mbox',
      paths: [file],
      onBatch: (b) => batches.push(b),
    });
    expect(res.success).toBe(true);
    expect(res.count).toBe(450);
    expect(res.emails).toEqual([]);
    expect(batches.map((b) => b.emails.length)).toEqual([200, 200, 50]);
    // A pasta própria vai no primeiro lote que a usa, uma vez só
    expect(batches[0].folders.map((f) => f.name)).toEqual(['Clientes']);
    expect(batches[1].folders).toEqual([]);
    expect(batches[0].emails[0].folder).toBe(batches[0].folders[0].id);
    expect(res.folders.map((f) => f.name)).toEqual(['Clientes']);
  });

  it('cancelar interrompe e mantém o que já foi gravado', async () => {
    const file = path.join(dir, 'Inbox.mbox');
    fs.writeFileSync(file, mboxWith(600));
    let delivered = 0;
    let cancel = false;
    const res = await importIntoAccount({
      accountId: 'acc',
      accountEmail: 'voce@ex.com',
      mode: 'mbox',
      paths: [file],
      onBatch: (b) => {
        delivered += b.emails.length;
        cancel = true;
      },
      shouldCancel: () => cancel,
    });
    expect(res.canceled).toBe(true);
    expect(res.error).toBeUndefined();
    expect(res.count).toBe(delivered);
    expect(res.count).toBeGreaterThanOrEqual(200);
    expect(res.count).toBeLessThan(600);
  });

  it('não importa de novo o que a conta já tem (Message-ID)', async () => {
    const file = path.join(dir, 'Inbox.mbox');
    fs.writeFileSync(file, mboxWith(5));
    const res = await importIntoAccount({
      accountId: 'acc',
      accountEmail: 'voce@ex.com',
      mode: 'mbox',
      paths: [file],
      knownMessageIds: ['<m1@ex.com>', 'M3@EX.COM'],
      onBatch: () => {},
    });
    expect(res.count).toBe(3);
    expect(res.duplicates).toBe(2);
  });

  it('informa arquivo atual e porcentagem', async () => {
    const file = path.join(dir, 'Inbox.mbox');
    fs.writeFileSync(file, mboxWith(30));
    const events: ImportProgress[] = [];
    await importIntoAccount({
      accountId: 'acc',
      accountEmail: 'voce@ex.com',
      mode: 'mbox',
      paths: [file],
      onBatch: () => {},
      onProgress: (p) => events.push(p),
    });
    const last = events[events.length - 1];
    expect(last.fileIndex).toBe(1);
    expect(last.fileCount).toBe(1);
    expect(last.imported).toBe(30);
    // O fim é avisado à parte: a porcentagem para em 99
    expect(last.percent).toBe(99);
  });
});
