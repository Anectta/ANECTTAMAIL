import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DOCS_BACKUPS,
  DOCS_STORAGE,
  hasNoUserData,
  migrateFolder,
  rebasePath,
  rebaseStorageConfig,
  resolveBackupDestination,
  resolveDocsFolder,
} from './legacyMigrationCore';

let root = '';
const write = (file: string, content = 'x') => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'allomail-migracao-'));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('migração da instalação antiga (Anectta MAIL -> alloM@il)', () => {
  it('renomeia a pasta antiga com tudo dentro, sem alterar os arquivos', () => {
    const oldDir = path.join(root, 'anectta-mail');
    const newDir = path.join(root, 'allomail');
    write(path.join(oldDir, 'settings.json'), '{"contas":2}');
    write(path.join(oldDir, 'Local State'), 'chave-protegida');
    write(path.join(oldDir, 'attachments', 'a.pdf'), 'pdf');
    const log: string[] = [];

    expect(migrateFolder(oldDir, newDir, (l) => log.push(l))).toBe('renomeada');
    expect(fs.existsSync(oldDir)).toBe(false);
    expect(fs.readFileSync(path.join(newDir, 'settings.json'), 'utf8')).toBe('{"contas":2}');
    expect(fs.readFileSync(path.join(newDir, 'Local State'), 'utf8')).toBe('chave-protegida');
    expect(fs.readFileSync(path.join(newDir, 'attachments', 'a.pdf'), 'utf8')).toBe('pdf');
    expect(log[0]).toContain('Pasta renomeada');
  });

  it('pasta nova só com itens técnicos do Electron: põe de lado e migra', () => {
    const oldDir = path.join(root, 'anectta-mail');
    const newDir = path.join(root, 'allomail');
    write(path.join(oldDir, 'settings.json'), 'dados');
    write(path.join(newDir, 'Crashpad', 'settings.dat'));
    write(path.join(newDir, 'lockfile'));
    expect(hasNoUserData(newDir)).toBe(true);

    expect(migrateFolder(oldDir, newDir, () => {})).toBe('renomeada');
    expect(fs.readFileSync(path.join(newDir, 'settings.json'), 'utf8')).toBe('dados');
    expect(fs.readdirSync(root).filter((n) => n.includes('antes-da-migracao'))).toEqual([]);
  });

  it('pasta nova já com dados: não mexe em nenhuma das duas', () => {
    const oldDir = path.join(root, 'anectta-mail');
    const newDir = path.join(root, 'allomail');
    write(path.join(oldDir, 'settings.json'), 'antigo');
    write(path.join(newDir, 'settings.json'), 'novo');

    expect(migrateFolder(oldDir, newDir, () => {})).toBe('ja-migrada');
    expect(fs.readFileSync(path.join(oldDir, 'settings.json'), 'utf8')).toBe('antigo');
    expect(fs.readFileSync(path.join(newDir, 'settings.json'), 'utf8')).toBe('novo');
  });

  it('sem pasta antiga: nada a fazer (instalação nova)', () => {
    expect(migrateFolder(path.join(root, 'anectta-mail'), path.join(root, 'allomail'), () => {})).toBe('nada-a-migrar');
  });

  it('caminho personalizado que apontava para dentro da pasta antiga passa para a nova', () => {
    const oldDir = path.join(root, 'anectta-mail');
    const newDir = path.join(root, 'allomail');
    expect(rebasePath(path.join(oldDir, 'dados'), oldDir, newDir)).toBe(path.join(newDir, 'dados'));
    expect(rebasePath(oldDir, oldDir, newDir)).toBe(newDir);
    // Outra unidade/rede fica como está; e "anectta-mail2" não é a mesma pasta
    expect(rebasePath('Z:\\alloMail', oldDir, newDir)).toBe('Z:\\alloMail');
    expect(rebasePath(path.join(root, 'anectta-mail2'), oldDir, newDir)).toBe(path.join(root, 'anectta-mail2'));

    const cfg = path.join(newDir, 'storage-config.json');
    write(cfg, JSON.stringify({ dataDir: path.join(oldDir, 'dados'), outra: 1 }));
    rebaseStorageConfig(cfg, oldDir, newDir, () => {});
    expect(JSON.parse(fs.readFileSync(cfg, 'utf8'))).toEqual({ dataDir: path.join(newDir, 'dados'), outra: 1 });
  });

  it('pastas de Documentos: usa a antiga enquanto a nova não existe', () => {
    expect(resolveDocsFolder(root, DOCS_STORAGE)).toBe(path.join(root, 'Arquivos do alloM@il'));
    write(path.join(root, 'Arquivos do Anectta MAIL', 'conta.pst'));
    expect(resolveDocsFolder(root, DOCS_STORAGE)).toBe(path.join(root, 'Arquivos do Anectta MAIL'));
    expect(migrateFolder(path.join(root, DOCS_STORAGE[1]), path.join(root, DOCS_STORAGE[0]), () => {})).toBe('renomeada');
    expect(resolveDocsFolder(root, DOCS_STORAGE)).toBe(path.join(root, 'Arquivos do alloM@il'));
  });

  it('destino de backup salvo como a pasta padrão antiga vai para a atual', () => {
    const current = path.join(root, DOCS_BACKUPS[0]);
    expect(resolveBackupDestination('', root)).toBe(current);
    expect(resolveBackupDestination(path.join(root, 'Anectta MAIL Backups'), root)).toBe(current);
    expect(resolveBackupDestination('D:\\Meus Backups', root)).toBe('D:\\Meus Backups');
  });
});
