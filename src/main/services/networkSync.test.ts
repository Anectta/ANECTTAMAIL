import { describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  encryptForManagers,
  generateManagerKey,
  openTeamFile,
  parsePublicKey,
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

describe('Criptografia dos arquivos da equipe', () => {
  const gestor = generateManagerKey();
  const outroGestor = generateManagerKey();
  const plain = JSON.stringify({ format: 'allomail-metrics', operator: { name: 'Maria Souza' }, cliente: 'compras@cliente-a.com' });

  it('só o gestor abre; o arquivo não deixa nomes nem números à mostra', () => {
    const enc = encryptForManagers(plain, [gestor.publicKey]);
    expect(enc).not.toContain('Maria');
    expect(enc).not.toContain('cliente-a');
    const r = openTeamFile(JSON.parse(enc), gestor.privateKeyPem, gestor.fingerprint);
    expect(r).toEqual({ kind: 'decrypted', data: JSON.parse(plain) });
    expect(openTeamFile(JSON.parse(enc), outroGestor.privateKeyPem, outroGestor.fingerprint).kind).toBe('other-key');
  });

  it('vários gestores abrem o mesmo arquivo', () => {
    const enc = JSON.parse(encryptForManagers(plain, [gestor.publicKey, outroGestor.publicKey]));
    expect(openTeamFile(enc, gestor.privateKeyPem, gestor.fingerprint).kind).toBe('decrypted');
    expect(openTeamFile(enc, outroGestor.privateKeyPem, outroGestor.fingerprint).kind).toBe('decrypted');
  });

  it('detecta arquivo adulterado e aceita os antigos sem criptografia', () => {
    const enc = JSON.parse(encryptForManagers(plain, [gestor.publicKey]));
    const data = Buffer.from(enc.data, 'base64');
    data[0] ^= 1;
    expect(openTeamFile({ ...enc, data: data.toString('base64') }, gestor.privateKeyPem, gestor.fingerprint).kind).toBe('invalid');
    expect(openTeamFile({ format: 'allomail-metrics' }, null, '').kind).toBe('plain');
  });

  it('valida a chave colada (com espaços e quebras de linha) e recusa enviar sem chave', () => {
    const quebrada = gestor.publicKey.replace(/(.{60})/g, '$1\n  ');
    expect(parsePublicKey(quebrada)?.fingerprint).toBe(gestor.fingerprint);
    expect(parsePublicKey('qualquer coisa')).toBeNull();
    expect(() => encryptForManagers(plain, [])).toThrow();
  });
});
