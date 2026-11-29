import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAILBOX_COPY_BATCH, readMailboxCopyCount, writeMailboxCopyFiles } from './mailboxCopy';

let dir = '';
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'allomail-copia-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const fakeEmail = (i: number) => ({
  id: `m${i}`,
  sender: `Pessoa ${i}`,
  senderEmail: `p${i}@exemplo.com.br`,
  recipient: 'eu@exemplo.com.br',
  subject: `Assunto ${i} — ação`,
  body: `Olá ${i},\nFrom aqui começa uma linha\nAté mais.`,
  folder: 'inbox',
  timestampMs: 1_700_000_000_000 + i,
});

describe('cópias .pst/.mbox em lotes', () => {
  it('grava todos os e-mails lendo poucos por vez, com o .pst válido e a contagem certa', async () => {
    const total = MAILBOX_COPY_BATCH * 2 + 37;
    const asked: Array<[number, number]> = [];
    const pstFilePath = path.join(dir, 'conta.pst');
    const mboxFilePath = path.join(dir, 'conta.mbox');
    const written = await writeMailboxCopyFiles({
      pstFilePath,
      mboxFilePath,
      accountEmail: 'eu@exemplo.com.br',
      protocol: 'imap',
      total,
      loadBatch: (from, to) => {
        asked.push([from, to]);
        // um e-mail que não existe mais no banco: é pulado sem quebrar o arquivo
        return Array.from({ length: to - from }, (_, k) => (from + k === 5 ? null : fakeEmail(from + k)));
      },
    });

    expect(written).toBe(total - 1);
    expect(Math.max(...asked.map(([a, b]) => b - a))).toBeLessThanOrEqual(MAILBOX_COPY_BATCH);
    const pst = JSON.parse(fs.readFileSync(pstFilePath, 'utf8'));
    expect(pst.format).toBe('ANECTTA-PST-V1');
    expect(pst.protocol).toBe('IMAP');
    expect(pst.emails).toHaveLength(total - 1);
    expect(pst.messageCount).toBe(total - 1);
    expect(pst.emails[0].subject).toBe('Assunto 0 — ação');

    const mbox = fs.readFileSync(mboxFilePath, 'utf8');
    expect(mbox.match(/^From p\d+@exemplo\.com\.br /gm)).toHaveLength(total - 1);
    expect(mbox).toContain('>From aqui começa uma linha');
    expect(fs.existsSync(`${pstFilePath}.tmp`)).toBe(false);
    expect(await readMailboxCopyCount(pstFilePath)).toBe(total - 1);
  });

  it('conta vazia também gera um .pst válido', async () => {
    const pstFilePath = path.join(dir, 'vazia.pst');
    await writeMailboxCopyFiles({ pstFilePath, mboxFilePath: path.join(dir, 'vazia.mbox'), accountEmail: 'x@y.com', protocol: 'pop3', total: 0, loadBatch: () => [] });
    expect(JSON.parse(fs.readFileSync(pstFilePath, 'utf8'))).toMatchObject({ emails: [], messageCount: 0 });
  });

  it('lê a contagem das cópias antigas (contagem no começo do arquivo)', async () => {
    const old = path.join(dir, 'antiga.pst');
    fs.writeFileSync(old, `{\n  "format": "ANECTTA-PST-V1",\n  "messageCount": 3,\n  "emails": [\n    {"id":"a"},\n    {"id":"b"},\n    {"id":"c"}\n  ]\n}\n`);
    expect(await readMailboxCopyCount(old)).toBe(3);
  });

  it('falha na leitura: não deixa cópia cortada nem temporário', async () => {
    const pstFilePath = path.join(dir, 'erro.pst');
    await expect(
      writeMailboxCopyFiles({
        pstFilePath,
        mboxFilePath: path.join(dir, 'erro.mbox'),
        accountEmail: 'x@y.com',
        protocol: 'imap',
        total: 10,
        loadBatch: () => {
          throw new Error('banco indisponível');
        },
      })
    ).rejects.toThrow('banco indisponível');
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});
