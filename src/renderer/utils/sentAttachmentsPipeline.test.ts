import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import type { EmailItem } from '@/types/email';
import { MailStore } from '../../main/services/mailStore';
import { stripEmailBody } from './emailBodyStrip';
import { filterRealAttachments } from './attachmentUtils';

const noopCrypto = {
  available: () => false,
  encrypt: (t: string) => Buffer.from(t, 'utf-8'),
  decrypt: (b: Buffer) => b.toString('utf-8'),
};

describe('POP3 sent attachments round-trip pipeline', () => {
  const tempDirs: string[] = [];
  const openedStores: MailStore[] = [];

  afterEach(() => {
    for (const store of openedStores.splice(0)) {
      try {
        (store as any).db?.close?.();
      } catch {}
    }
    for (const dir of tempDirs.splice(0)) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {}
    }
  });

  it('preserva anexos enviados (PDF + imagens como logo.png/image001.png) no ciclo stripEmailBody -> SQLite MailStore -> filterRealAttachments', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'anectta-sent-att-'));
    tempDirs.push(tempDir);

    const store = new MailStore();
    openedStores.push(store);
    const status = store.init(tempDir, noopCrypto, path.join(tempDir, 'mail-cache.bin'));
    expect(status.available).toBe(true);

    const bodyHtml =
      '<div style="font-family:Inter,sans-serif"><p>Prezada Lena, Boa Tarde!</p><img src="data:image/png;base64,iVBOR==" /></div>';

    const archivedAttachments = [
      {
        id: 'sent-att-pop1-1',
        name: 'CRF Boleto_BABYCORCARDIOLOGI.pdf',
        size: 19140,
        contentType: 'application/pdf',
        path: path.join(tempDir, 'attachments', 'sent', 'pop1-msg-1', '1-CRF Boleto_BABYCORCARDIOLOGI.pdf'),
        isSignature: false,
        isInline: false,
      },
      {
        id: 'sent-att-pop1-2',
        name: 'logo.png',
        size: 4200,
        contentType: 'image/png',
        path: path.join(tempDir, 'attachments', 'sent', 'pop1-msg-1', '2-logo.png'),
        isSignature: false,
        isInline: false,
      },
      {
        id: 'sent-att-pop1-3',
        name: 'image001.png',
        size: 8500,
        contentType: 'image/png',
        path: path.join(tempDir, 'attachments', 'sent', 'pop1-msg-1', '3-image001.png'),
        isSignature: false,
        isInline: false,
      },
    ];

    const pop3SentEmail: EmailItem = {
      id: 'pop1-msg-1796321293347',
      accountId: 'pop1',
      messageIdHeader: '<pop-sent-01@anectta.com.br>',
      sentHere: true,
      sender: 'Carlos Amoroso',
      senderEmail: 'carlosamoroso@anectta.com.br',
      recipient: 'lena.adm@babycor.com.br',
      subject: 'Boleto Mensal e Outros',
      snippet: 'Prezada Lena, Boa Tarde!',
      body: 'Prezada Lena, Boa Tarde!',
      bodyHtml,
      timestamp: '15:35',
      dateStr: '2026-12-03T18:35:00.000Z',
      period: 'today',
      folder: 'sent',
      priority: 'medium',
      isRead: true,
      hasAttachment: true,
      attachments: archivedAttachments,
      tags: ['Enviado'],
    };

    const stripped = stripEmailBody(pop3SentEmail);
    expect(stripped.hasBody).toBe(true);
    expect(stripped.meta.hasAttachment).toBe(true);
    expect(stripped.meta.attachments).toHaveLength(3);
    expect(stripped.meta.attachments.every((a: any) => a.isSignature === false && a.isInline === false)).toBe(true);

    const written = store.upsert([
      {
        meta: stripped.meta,
        body: stripped.body,
        bodyHtml: stripped.bodyHtml,
        hasBody: stripped.hasBody,
        accountEmail: 'carlosamoroso@anectta.com.br',
      },
    ]);
    expect(written).toBe(1);

    const reloadedList = JSON.parse(store.loadAllMetaJson()) as EmailItem[];
    expect(reloadedList).toHaveLength(1);

    const reloaded = reloadedList[0];
    expect(reloaded.folder).toBe('sent');
    expect(reloaded.hasAttachment).toBe(true);
    expect(reloaded.attachments).toEqual(archivedAttachments);

    const bodies = store.getBodies([reloaded.id]);
    const hydratedHtml = bodies[reloaded.id]?.bodyHtml;
    expect(hydratedHtml).toBe(bodyHtml);

    const visibleInEmailView = filterRealAttachments(reloaded.attachments, hydratedHtml);
    expect(visibleInEmailView).toHaveLength(3);
    expect(visibleInEmailView.map((a) => ({ name: a.name, path: a.path, size: a.size }))).toEqual(
      archivedAttachments.map((a) => ({ name: a.name, path: a.path, size: a.size }))
    );

    // Simula segunda gravação (~2s depois pelo useMailPersistence): mantém registro único e íntegro
    const strippedSecond = stripEmailBody(pop3SentEmail);
    const writtenSecond = store.upsert([
      {
        meta: strippedSecond.meta,
        body: strippedSecond.body,
        bodyHtml: strippedSecond.bodyHtml,
        hasBody: strippedSecond.hasBody,
        accountEmail: 'carlosamoroso@anectta.com.br',
      },
    ]);
    expect(writtenSecond).toBe(1);
    const reloadedAfterFlush = JSON.parse(store.loadAllMetaJson()) as EmailItem[];
    expect(reloadedAfterFlush).toHaveLength(1);
    expect(reloadedAfterFlush[0].attachments).toEqual(archivedAttachments);
    expect(store.getBodies([reloaded.id])[reloaded.id]?.bodyHtml).toBe(bodyHtml);
  });
});
