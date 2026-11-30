import { describe, expect, it } from 'vitest';
import type { CustomFolder, EmailItem } from '@/types/email';
import { mapImportedFolders, mergeImportedBatch } from './importMerge';

const mail = (id: string, extra: Partial<EmailItem> = {}): EmailItem =>
  ({
    id,
    accountId: 'acc',
    folder: 'inbox',
    subject: id,
    dateStr: '2024-01-01T10:00:00.000Z',
    ...extra,
  }) as EmailItem;

describe('pastas da importação em segundo plano', () => {
  it('cria as pastas novas e reaproveita a de mesmo nome no mesmo lugar', () => {
    const existing: CustomFolder[] = [{ id: 'f-old', name: 'Clientes', accountId: 'acc', createdAt: 'x' }];
    const idMap = new Map<string, string>();
    const created = mapImportedFolders(
      [
        { id: 'imp-1', name: 'clientes', path: 'Clientes' },
        { id: 'imp-2', name: '2023', path: 'Clientes/2023', parentId: 'imp-1' },
        { id: 'imp-3', name: 'Projetos', path: 'Inbox/Projetos', parentSystem: 'inbox' },
      ],
      'acc',
      existing,
      idMap,
      'agora'
    );
    expect(idMap.get('imp-1')).toBe('f-old');
    // A filha fica dentro da pasta que já existia
    expect(created).toEqual([
      { id: 'imp-2', name: '2023', accountId: 'acc', parentFolder: 'f-old', order: 1, createdAt: 'agora' },
      { id: 'imp-3', name: 'Projetos', accountId: 'acc', parentFolder: 'inbox', order: 2, createdAt: 'agora' },
    ]);
  });

  it('lote seguinte não cria de novo uma pasta já mapeada', () => {
    const idMap = new Map<string, string>([['imp-1', 'imp-1']]);
    expect(mapImportedFolders([{ id: 'imp-1', name: 'Clientes', path: 'Clientes' }], 'acc', [], idMap)).toEqual([]);
  });
});

describe('e-mails da importação em segundo plano', () => {
  it('entra na pasta mapeada, em ordem de data, sem repetir o que a conta já tem', () => {
    const prev = [
      mail('server-1', { messageIdHeader: '<a@x>', dateStr: '2024-01-03T10:00:00.000Z' }),
      mail('outra-conta', { accountId: 'acc2', messageIdHeader: '<b@x>', dateStr: '2024-01-02T10:00:00.000Z' }),
    ];
    const batch = [
      mail('imp-a', { messageIdHeader: '<A@X>', folder: 'imp-1' as any }),
      mail('imp-b', { messageIdHeader: '<b@x>', folder: 'imp-1' as any, dateStr: '2024-01-05T10:00:00.000Z' }),
      mail('imp-c', { folder: 'sent' }),
    ];
    const r = mergeImportedBatch(prev, batch, 'acc', new Map([['imp-1', 'f-old']]));
    expect(r.skippedIds).toEqual(['imp-a']);
    expect(r.added).toBe(2);
    expect(r.next.map((e) => e.id)).toEqual(['imp-b', 'server-1', 'outra-conta', 'imp-c']);
    expect(r.next[0].folder).toBe('f-old');
    expect(r.next.find((e) => e.id === 'imp-c')!.folder).toBe('sent');
  });

  it('lote sem novidades devolve a mesma lista', () => {
    const prev = [mail('imp-a', { messageIdHeader: '<a@x>' })];
    const r = mergeImportedBatch(prev, [mail('imp-a', { messageIdHeader: '<a@x>' })], 'acc', new Map());
    expect(r.next).toBe(prev);
    expect(r.skippedIds).toEqual([]);
  });
});
