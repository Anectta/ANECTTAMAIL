import fs from 'fs';

/**
 * Cópias .pst (JSON "ANECTTA-PST-V1") e .mbox de uma conta, gravadas em lotes.
 *
 * Antes, a caixa inteira era lida do banco de uma vez e escrita sem esperar o disco: com contas
 * grandes (centenas de MB) a memória disparava e o PC travava. Agora lê `MAILBOX_COPY_BATCH`
 * e-mails por vez, espera o disco a cada gravação e dá uma pausa entre os lotes.
 */

/** Lote de e-mails lidos por vez (a memória não cresce com o tamanho da caixa). */
export const MAILBOX_COPY_BATCH = 200;

/** Escreve respeitando o buffer do arquivo: espera o disco em vez de acumular o arquivo inteiro na memória. */
function writeChunk(stream: fs.WriteStream, chunk: string): Promise<void> {
  if (stream.write(chunk)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onDrain = () => {
      stream.off('error', onError);
      resolve();
    };
    const onError = (err: Error) => {
      stream.off('drain', onDrain);
      reject(err);
    };
    stream.once('drain', onDrain);
    stream.once('error', onError);
  });
}

function endStream(stream: fs.WriteStream): Promise<void> {
  return new Promise((resolve, reject) => {
    stream.once('error', reject);
    stream.end(() => resolve());
  });
}

export function mboxBlock(email: any): string {
  const fromAddr = email.senderEmail || 'unknown@anectta.local';
  const dateStr = email.timestampMs ? new Date(email.timestampMs).toUTCString() : new Date().toUTCString();
  const bodyLines = String(email.body || email.preview || '').replace(/\r?\nFrom /g, '\n>From ');
  return (
    [
      `From ${fromAddr} ${dateStr}`,
      `From: ${email.sender || fromAddr} <${fromAddr}>`,
      `To: ${email.recipient || ''}`,
      `Subject: ${email.subject || '(Sem assunto)'}`,
      `Date: ${dateStr}`,
      `X-Anectta-Folder: ${email.folder || 'inbox'}`,
      '',
      bodyLines,
      '',
    ].join('\r\n') + '\r\n'
  );
}

/**
 * Grava as duas cópias em temporários e troca no fim (uma interrupção nunca deixa uma cópia
 * cortada). Devolve quantos e-mails foram gravados.
 */
export async function writeMailboxCopyFiles(opts: {
  pstFilePath: string;
  mboxFilePath: string;
  accountEmail: string;
  protocol: string;
  total: number;
  loadBatch: (from: number, to: number) => any[];
  nowIso?: string;
}): Promise<number> {
  const pstTmp = `${opts.pstFilePath}.tmp`;
  const mboxTmp = `${opts.mboxFilePath}.tmp`;
  const pst = fs.createWriteStream(pstTmp, { encoding: 'utf-8' });
  const mbox = fs.createWriteStream(mboxTmp, { encoding: 'utf-8' });
  let written = 0;
  try {
    await writeChunk(
      pst,
      `{\n  "format": "ANECTTA-PST-V1",\n  "accountEmail": ${JSON.stringify(opts.accountEmail)},\n  "protocol": ${JSON.stringify(
        (opts.protocol || 'pop3').toUpperCase()
      )},\n  "updatedAt": ${JSON.stringify(opts.nowIso || new Date().toISOString())},\n  "emails": [\n`
    );
    for (let from = 0; from < opts.total; from += MAILBOX_COPY_BATCH) {
      const batch = opts.loadBatch(from, Math.min(opts.total, from + MAILBOX_COPY_BATCH));
      for (const email of batch) {
        if (!email) continue;
        await writeChunk(pst, `${written > 0 ? ',\n' : ''}    ${JSON.stringify(email)}`);
        await writeChunk(mbox, mboxBlock(email));
        written++;
      }
      // Deixa o app (e o PC) respirar entre os lotes
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    // A contagem vai no fim (só se sabe quantos foram gravados depois de ler tudo)
    await writeChunk(pst, `\n  ],\n  "messageCount": ${written}\n}\n`);
    await Promise.all([endStream(pst), endStream(mbox)]);
    await fs.promises.rename(pstTmp, opts.pstFilePath);
    await fs.promises.rename(mboxTmp, opts.mboxFilePath);
    return written;
  } catch (err) {
    // Espera os arquivos fecharem (a abertura é assíncrona) antes de apagar os temporários
    const closed = (s: fs.WriteStream) =>
      new Promise<void>((resolve) => {
        if (s.closed) return resolve();
        s.once('close', () => resolve());
        s.destroy();
      });
    await Promise.all([closed(pst), closed(mbox)]);
    await fs.promises.rm(pstTmp, { force: true }).catch(() => {});
    await fs.promises.rm(mboxTmp, { force: true }).catch(() => {});
    throw err;
  }
}

/**
 * Quantos e-mails a cópia .pst tem, sem ler o arquivo inteiro (ele pode ter centenas de MB):
 * a contagem fica no fim do arquivo (cópias novas) ou no começo (cópias antigas).
 */
export async function readMailboxCopyCount(pstFilePath: string): Promise<number> {
  const handle = await fs.promises.open(pstFilePath, 'r');
  try {
    const { size } = await handle.stat();
    const readAt = async (position: number, length: number) => {
      const buf = Buffer.alloc(Math.max(0, Math.min(length, size - position)));
      if (buf.length === 0) return '';
      await handle.read(buf, 0, buf.length, position);
      return buf.toString('utf-8');
    };
    const pick = (text: string) => {
      const m = /"messageCount"\s*:\s*(\d+)/.exec(text);
      return m ? Number(m[1]) : null;
    };
    return pick(await readAt(Math.max(0, size - 512), 512)) ?? pick(await readAt(0, 4096)) ?? 0;
  } finally {
    await handle.close();
  }
}
