import { describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  checkPassword,
  hashPassword,
  readConfig,
  readTeam,
  slugify,
  snapshotFileName,
  testWrite,
  writeAtomic,
  writeConfig,
  DEFAULT_CONFIG,
} from './networkSync';

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'allomail-net-'));

describe('Sincronização por pasta de rede', () => {
  it('nome do arquivo: {operador}__{computador}.json', () => {
    expect(slugify('Maria Souza')).toBe('maria_souza');
    expect(snapshotFileName({ operatorName: 'João Lima' }, 'PC-02')).toBe('joao_lima__PC-02.json');
  });

  it('grava .tmp e renomeia para .json (sem sobrar .tmp), e substitui o anterior', async () => {
    const dir = tmpDir();
    await writeAtomic(dir, 'maria__PC-02.json', '{"v":1}');
    await writeAtomic(dir, 'maria__PC-02.json', '{"v":2}');
    expect(fs.readdirSync(dir)).toEqual(['maria__PC-02.json']);
    expect(fs.readFileSync(path.join(dir, 'maria__PC-02.json'), 'utf8')).toBe('{"v":2}');
  });

  it('testa a escrita e lê os arquivos da equipe (ignorando corrompidos e .tmp)', async () => {
    const dir = tmpDir();
    expect((await testWrite(dir)).ok).toBe(true);
    expect(fs.readdirSync(dir)).toEqual([]);
    fs.writeFileSync(path.join(dir, 'a__PC1.json'), '{"x":1}');
    fs.writeFileSync(path.join(dir, 'b__PC2.json'), '{quebrado');
    fs.writeFileSync(path.join(dir, 'c__PC3.tmp'), '{}');
    const r = await readTeam(dir);
    expect(r.ok).toBe(true);
    expect(r.files.map((f) => f.file)).toEqual(['a__PC1.json']);
    expect((await testWrite(path.join(dir, 'nao-existe'))).ok).toBe(false);
  });

  it('senha de TI com scrypt e configuração gravada no arquivo', () => {
    const dir = tmpDir();
    const file = path.join(dir, 'network-sync.json');
    const { salt, hash } = hashPassword('Ti@2026');
    writeConfig(file, { ...DEFAULT_CONFIG, adminSalt: salt, adminHash: hash, enabled: true, uncPath: '\\\\PC-GESTOR\\Metricas$' });
    const cfg = readConfig(file);
    expect(cfg.enabled).toBe(true);
    expect(checkPassword(cfg, 'Ti@2026')).toBe(true);
    expect(checkPassword(cfg, 'errada')).toBe(false);
    expect(readConfig(path.join(dir, 'nao-tem.json'))).toMatchObject({ enabled: false, profile: 'colaborador' });
  });
});
