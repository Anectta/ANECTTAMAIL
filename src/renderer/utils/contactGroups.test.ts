import { describe, expect, it } from 'vitest';
import type { CorporateContact } from '../components/ContactsView';
import {
  addAddressesToField,
  addContactToGroupNames,
  createGroup,
  deleteGroup,
  groupMemberEmails,
  migrateTagGroups,
  parseContactGroups,
  removeContactFromGroups,
  resolveGroupRecipients,
  searchRecipientSuggestions,
  setContactGroups,
  splitRecipientTokens,
  tokenAddress,
  tokenRangeAt,
  updateGroup,
  type ContactGroup,
} from './contactGroups';

const NOW = new Date('2026-12-01T12:00:00Z');
const c = (id: string, name: string, email: string, extra: Partial<CorporateContact> = {}): CorporateContact => ({ id, name, email, ...extra });
const contacts = [
  c('c1', 'Ana Souza', 'ana@cliente.com.br'),
  c('c2', 'Bruno Lima', 'bruno@cliente.com.br'),
  c('c3', 'Carla Dias', 'CARLA@fornecedor.com'),
  c('c4', 'Duplicado', 'ana@cliente.com.br'),
];

const make = (name: string, ids: string[]) => {
  const r = createGroup([], name, ids, NOW);
  if (!r.ok) throw new Error(r.error);
  return r.group;
};

describe('ContactGroup: criar, editar e excluir', () => {
  it('cria com nome limpo e sem membros repetidos', () => {
    const r = createGroup([], '  Clientes   VIP ', ['c1', 'c1', 'c2'], NOW);
    expect(r.ok && r.group.name).toBe('Clientes VIP');
    expect(r.ok && r.group.contactIds).toEqual(['c1', 'c2']);
  });

  it('não aceita nome vazio nem repetido (sem diferenciar maiúsculas e acentos)', () => {
    const g = make('Diretoria', []);
    expect(createGroup([g], '   ', [], NOW)).toEqual({ ok: false, error: 'Dê um nome ao grupo.' });
    expect(createGroup([g], 'DIRETÓRIA', [], NOW)).toEqual({ ok: false, error: 'Já existe um grupo chamado "Diretoria".' });
  });

  it('renomeia (pode manter o próprio nome) e troca os membros', () => {
    const g = make('Financeiro', ['c1']);
    const r = updateGroup([g], g.id, { name: 'financeiro', contactIds: ['c2', 'c3'] }, NOW);
    expect(r.ok && r.group.name).toBe('financeiro');
    expect(r.ok && r.group.contactIds).toEqual(['c2', 'c3']);
  });

  it('excluir grupo não mexe nos contatos; excluir contato tira ele dos grupos', () => {
    const a = make('A', ['c1', 'c2']);
    const b = make('B', ['c1']);
    expect(deleteGroup([a, b], a.id).map((g) => g.name)).toEqual(['B']);
    const r = removeContactFromGroups([a, b], 'c1');
    expect(r.map((g) => g.contactIds)).toEqual([['c2'], []]);
  });

  it('define os grupos de um contato pelo formulário', () => {
    const a = make('A', ['c1']);
    const b = make('B', []);
    const r = setContactGroups([a, b], 'c1', [b.id], NOW);
    expect(r.map((g) => g.contactIds)).toEqual([[], ['c1']]);
  });

  it('lê do armazenamento ignorando itens quebrados', () => {
    const parsed = parseContactGroups([{ id: 'g1', name: 'X', contactIds: ['c1', 2, 'c1'] }, { id: 'g1', name: 'Y' }, { name: 'sem id' }, null]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].contactIds).toEqual(['c1']);
  });
});

describe('grupos antigos (texto em cada contato)', () => {
  it('viram ContactGroup e saem dos contatos', () => {
    const list = [
      c('c1', 'Ana', 'ana@x.com', { groups: ['Clientes', 'VIP'] }),
      c('c2', 'Bia', 'bia@x.com', { groups: ['clientes'] }),
      c('c3', 'Caio', 'caio@x.com'),
    ];
    const r = migrateTagGroups(list, [], NOW);
    expect(r.changed).toBe(true);
    expect(r.groups.map((g) => [g.name, g.contactIds])).toEqual([
      ['Clientes', ['c1', 'c2']],
      ['VIP', ['c1']],
    ]);
    expect(r.contacts.every((x) => x.groups === undefined)).toBe(true);
  });

  it('importação com nomes de grupo cria os que faltam e reaproveita os existentes', () => {
    const g = make('Clientes', ['c1']);
    const r = addContactToGroupNames([g], 'c2', ['CLIENTES', 'Novos'], NOW);
    expect(r.map((x) => [x.name, x.contactIds])).toEqual([
      ['Clientes', ['c1', 'c2']],
      ['Novos', ['c2']],
    ]);
  });
});

describe('destinatários', () => {
  it('endereços do grupo sem repetir e sem contatos apagados', () => {
    const g = make('Todos', ['c1', 'c3', 'c4', 'apagado']);
    expect(groupMemberEmails(g, contacts)).toEqual(['ana@cliente.com.br', 'carla@fornecedor.com']);
  });

  it('separa itens respeitando nomes com vírgula entre aspas', () => {
    expect(splitRecipientTokens('a@x.com; "Silva, Ana" <ana@y.com>,, b@z.com,')).toEqual(['a@x.com', '"Silva, Ana" <ana@y.com>', 'b@z.com']);
    expect(tokenAddress('"Silva, Ana" <Ana@Y.com>')).toBe('ana@y.com');
    expect(tokenAddress('Clientes')).toBeNull();
  });

  it('incluir grupo no campo não repete quem já está nele ou em outro campo', () => {
    const r = addAddressesToField('ana@cliente.com.br', ['ANA@cliente.com.br', 'bruno@cliente.com.br', 'carla@fornecedor.com'], ['Carla <carla@fornecedor.com>']);
    expect(r).toEqual({ value: 'ana@cliente.com.br, bruno@cliente.com.br', added: 1, skipped: 2 });
  });

  it('trecho que está sendo digitado', () => {
    expect(tokenRangeAt('ana@x.com, cli', 14)).toEqual({ start: 10, end: 14, text: 'cli' });
    expect(tokenRangeAt('ana@x.com, cli, b@y.com', 13).text).toBe('cl');
  });

  it('no envio, nome de grupo vira endereços sem duplicar entre Para, Cc e CCO', () => {
    const g = make('Clientes', ['c1', 'c2']);
    const r = resolveGroupRecipients({ to: 'ana@cliente.com.br', cc: '', bcc: 'clientes, outro@x.com' }, [g], contacts);
    expect(r.changed).toBe(true);
    expect(r.to).toBe('ana@cliente.com.br');
    expect(r.bcc).toBe('bruno@cliente.com.br, outro@x.com');
    expect(r.expanded).toEqual([{ name: 'Clientes', added: 1 }]);
  });

  it('sem nome de grupo, os campos ficam como estão', () => {
    const r = resolveGroupRecipients({ to: 'a@x.com, a@x.com', cc: '', bcc: '' }, [make('Clientes', ['c1'])], contacts);
    expect(r.changed).toBe(false);
    expect(r.to).toBe('a@x.com, a@x.com');
  });

  it('sugestões: grupos com membros primeiro, contatos sem os que já estão na mensagem', () => {
    const g1 = make('Clientes', ['c1', 'c2']);
    const g2 = make('Clientes antigos', []);
    const s = searchRecipientSuggestions('cli', contacts, [g1, g2] as ContactGroup[], new Set(['ana@cliente.com.br']));
    expect(s.groups.map((x) => x.group.name)).toEqual(['Clientes']);
    expect(s.contacts.map((x) => x.id)).toEqual(['c2']);
  });
});
