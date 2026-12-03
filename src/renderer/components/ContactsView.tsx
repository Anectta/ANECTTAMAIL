import React, { useMemo, useRef, useState } from 'react';
import {
  Users,
  Mail,
  Phone,
  Search,
  UserPlus,
  Edit3,
  Trash2,
  Send,
  X,
  Building2,
  Briefcase,
  Check,
  Upload,
  Download,
  Tag,
  RefreshCw,
  Plus,
  UsersRound,
} from 'lucide-react';
import { SenderAvatar } from './SenderAvatar';
import {
  exportContactsToCsv,
  exportContactsToVCard,
  parseCsvContacts,
  parseVCardContacts,
} from '../utils/contactsIoUtils';
import {
  GROUP_NAME_MAX,
  addContactToGroupNames,
  createGroup,
  deleteGroup,
  groupMemberEmails,
  groupMembers,
  groupsOfContact,
  sameGroupName,
  setContactGroups,
  sortGroups,
  updateGroup,
  type ContactGroup,
} from '../utils/contactGroups';

export interface CorporateContact {
  id: string;
  name: string;
  email: string;
  role?: string;
  company?: string;
  phone?: string;
  avatar?: string;
  /**
   * Nomes de grupo vindos de importação (CSV/vCard) ou de versões antigas. Os grupos de verdade
   * ficam em ContactGroup (utils/contactGroups.ts); este campo só serve de entrada.
   */
  groups?: string[];
}

// Nenhum contato pré-cadastrado: novas instalações e novos usuários iniciam com a lista vazia.
export const DEFAULT_CORPORATE_CONTACTS: CorporateContact[] = [];

interface ContactsViewProps {
  contacts?: CorporateContact[];
  /** Devolve o id do contato salvo (ou do que já existia com o mesmo e-mail). */
  onAddContact?: (contact: Omit<CorporateContact, 'id'>) => string | null | void;
  onImportContacts?: (contacts: Array<Omit<CorporateContact, 'id'>>) => number;
  onUpdateContact?: (contact: CorporateContact) => void;
  onDeleteContact?: (id: string) => void;
  onComposeToContact?: (email: string) => void;
  onComposeToGroup?: (emails: string[], groupName: string) => void;
  onSyncCloudContacts?: () => Promise<string>;
  /** Grupos de Contatos (ContactGroup). */
  groups?: ContactGroup[];
  onGroupsChange?: (groups: ContactGroup[]) => void;
}

type Tab = 'contacts' | 'groups';

export const ContactsView: React.FC<ContactsViewProps> = ({
  contacts: controlledContacts,
  onAddContact,
  onImportContacts,
  onUpdateContact,
  onDeleteContact,
  onComposeToContact,
  onComposeToGroup,
  onSyncCloudContacts,
  groups: controlledGroups,
  onGroupsChange,
}) => {
  const [internalContacts, setInternalContacts] = useState<CorporateContact[]>(DEFAULT_CORPORATE_CONTACTS);
  const contacts = controlledContacts ?? internalContacts;
  const [internalGroups, setInternalGroups] = useState<ContactGroup[]>([]);
  const groups = controlledGroups ?? internalGroups;
  const changeGroups = (next: ContactGroup[]) => (onGroupsChange ? onGroupsChange(next) : setInternalGroups(next));

  const [tab, setTab] = useState<Tab>('contacts');
  const [search, setSearch] = useState('');
  /** 'all' ou o id do grupo escolhido no filtro. */
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [ioNotice, setIoNotice] = useState<string | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formCompany, setFormCompany] = useState('');
  const [formRole, setFormRole] = useState('');
  const [formGroupIds, setFormGroupIds] = useState<string[]>([]);
  /** Grupos novos digitados no formulário do contato (criados ao salvar). */
  const [formNewGroups, setFormNewGroups] = useState<string[]>([]);
  const [formNewGroupInput, setFormNewGroupInput] = useState('');
  const [formError, setFormError] = useState('');

  // Grupos: busca, editor e exclusão
  const [groupSearch, setGroupSearch] = useState('');
  const [groupEditor, setGroupEditor] = useState<{ id: string | null } | null>(null);

  const sortedGroups = useMemo(() => sortGroups(groups), [groups]);
  const membersCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const g of groups) m.set(g.id, groupMembers(g, contacts).length);
    return m;
  }, [groups, contacts]);
  const groupNamesOf = (contactId: string) =>
    sortGroups(groupsOfContact(groups, contactId)).map((g) => g.name);

  // Filtro por grupo: se o grupo escolhido foi excluído, volta para "Todos"
  const activeFilterGroup = selectedGroup === 'all' ? null : groups.find((g) => g.id === selectedGroup) || null;

  const showNotice = (msg: string) => {
    setIoNotice(msg);
    window.setTimeout(() => {
      setIoNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const triggerDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const lowerName = file.name.toLowerCase();
      const parsed =
        lowerName.endsWith('.vcf') || /BEGIN:VCARD/i.test(text)
          ? parseVCardContacts(text)
          : parseCsvContacts(text);

      if (parsed.length === 0) {
        showNotice('Nenhum contato válido com e-mail foi encontrado no arquivo selecionado.');
        return;
      }

      if (onImportContacts) {
        const added = onImportContacts(parsed);
        showNotice(
          added > 0
            ? `✓ ${added} contato(s) importado(s) com sucesso (${parsed.length - added} duplicado(s) ignorado(s)).`
            : 'Todos os contatos do arquivo já estão cadastrados.'
        );
      } else {
        const existing = new Set(contacts.map((c) => c.email.trim().toLowerCase()));
        const unique = parsed
          .filter((p) => !existing.has(p.email.trim().toLowerCase()))
          .map((p, idx) => ({ ...p, id: `contact-imp-${Date.now()}-${idx}` }));
        let nextGroups = groups;
        for (const u of unique) if (u.groups?.length) nextGroups = addContactToGroupNames(nextGroups, u.id, u.groups);
        setInternalContacts((prev) => [...unique.map(({ groups: _g, ...rest }) => rest), ...prev]);
        if (nextGroups !== groups) changeGroups(nextGroups);
        showNotice(`✓ ${parsed.length} contato(s) processado(s).`);
      }
    } catch {
      showNotice('Erro ao ler o arquivo de contatos. Verifique se é um CSV ou vCard (.vcf) válido.');
    }
  };

  // Exportação: cada contato leva os nomes dos grupos em que está
  const withGroupNames = (list: CorporateContact[]) => list.map((c) => ({ ...c, groups: groupNamesOf(c.id) }));

  const handleExportCsv = () => {
    const target = selectedGroup === 'all' ? contacts : filteredContacts;
    if (target.length === 0) {
      showNotice('Não há contatos para exportar.');
      return;
    }
    const csv = exportContactsToCsv(withGroupNames(target));
    triggerDownload(csv, `anectta-contatos-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
    showNotice(`✓ ${target.length} contato(s) exportado(s) em CSV.`);
  };

  const handleExportVCard = () => {
    const target = selectedGroup === 'all' ? contacts : filteredContacts;
    if (target.length === 0) {
      showNotice('Não há contatos para exportar.');
      return;
    }
    const vcf = exportContactsToVCard(withGroupNames(target));
    triggerDownload(vcf, `anectta-contatos-${new Date().toISOString().slice(0, 10)}.vcf`, 'text/vcard;charset=utf-8');
    showNotice(`✓ ${target.length} contato(s) exportado(s) em vCard (.vcf).`);
  };

  const resetGroupFields = (ids: string[]) => {
    setFormGroupIds(ids);
    setFormNewGroups([]);
    setFormNewGroupInput('');
  };

  const openNewContactModal = () => {
    setEditingId(null);
    setFormName('');
    setFormEmail('');
    setFormPhone('');
    setFormCompany('');
    setFormRole('');
    resetGroupFields(activeFilterGroup ? [activeFilterGroup.id] : []);
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditContactModal = (c: CorporateContact) => {
    setEditingId(c.id);
    setFormName(c.name || '');
    setFormEmail(c.email || '');
    setFormPhone(c.phone || '');
    setFormCompany(c.company || '');
    setFormRole(c.role || '');
    resetGroupFields(groupsOfContact(groups, c.id).map((g) => g.id));
    setFormError('');
    setIsModalOpen(true);
  };

  const addFormNewGroup = () => {
    const name = formNewGroupInput.replace(/\s+/g, ' ').trim();
    if (!name) return;
    if (name.length > GROUP_NAME_MAX) {
      setFormError(`Use um nome de grupo com até ${GROUP_NAME_MAX} caracteres.`);
      return;
    }
    const existing = groups.find((g) => sameGroupName(g.name, name));
    if (existing) {
      setFormGroupIds((prev) => (prev.includes(existing.id) ? prev : [...prev, existing.id]));
    } else if (!formNewGroups.some((n) => sameGroupName(n, name))) {
      setFormNewGroups((prev) => [...prev, name]);
    }
    setFormNewGroupInput('');
    if (formError) setFormError('');
  };

  /** Ajusta os grupos do contato salvo (os marcados + os novos digitados). */
  const applyContactGroups = (contactId: string) => {
    let next = groups;
    const ids = [...formGroupIds];
    for (const name of formNewGroups) {
      const r = createGroup(next, name, [contactId]);
      if (r.ok) {
        next = r.groups;
        ids.push(r.group.id);
      } else {
        next = addContactToGroupNames(next, contactId, [name]);
        const g = next.find((x) => sameGroupName(x.name, name));
        if (g) ids.push(g.id);
      }
    }
    next = setContactGroups(next, contactId, ids);
    if (next !== groups) changeGroups(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = formEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFormError('Informe um endereço de e-mail válido.');
      return;
    }
    const cleanName = formName.trim() || cleanEmail.split('@')[0];

    const payload: Omit<CorporateContact, 'id'> = {
      name: cleanName,
      email: cleanEmail,
      phone: formPhone.trim() || undefined,
      company: formCompany.trim() || undefined,
      role: formRole.trim() || undefined,
    };

    let contactId: string | null = null;
    if (editingId) {
      const existing = contacts.find((c) => c.id === editingId);
      const { groups: _legacy, ...existingRest } = existing || ({ id: editingId } as CorporateContact);
      const updated: CorporateContact = {
        ...existingRest,
        ...payload,
        id: editingId,
      };
      if (onUpdateContact) {
        onUpdateContact(updated);
      } else {
        setInternalContacts((prev) => prev.map((c) => (c.id === editingId ? updated : c)));
      }
      contactId = editingId;
    } else if (onAddContact) {
      contactId = onAddContact(payload) || null;
    } else {
      const dup = contacts.find((c) => c.email.toLowerCase() === cleanEmail);
      if (dup) {
        contactId = dup.id;
      } else {
        contactId = `contact-${Date.now()}`;
        const created = { ...payload, id: contactId };
        setInternalContacts((prev) => [created, ...prev]);
      }
    }

    if (contactId) applyContactGroups(contactId);
    setIsModalOpen(false);
  };

  const handleDelete = (id: string) => {
    if (onDeleteContact) {
      onDeleteContact(id);
    } else {
      setInternalContacts((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const handleDeleteGroup = (g: ContactGroup) => {
    if (!window.confirm(`Excluir o grupo "${g.name}"? Os contatos continuam salvos.`)) return;
    changeGroups(deleteGroup(groups, g.id));
    if (selectedGroup === g.id) setSelectedGroup('all');
    showNotice(`Grupo "${g.name}" excluído.`);
  };

  const composeToGroup = (g: ContactGroup) => {
    const emails = groupMemberEmails(g, contacts);
    if (emails.length === 0) {
      showNotice(`O grupo "${g.name}" ainda não tem contatos.`);
      return;
    }
    onComposeToGroup?.(emails, g.name);
  };

  const memberIdsOfFilter = activeFilterGroup ? new Set(activeFilterGroup.contactIds) : null;
  const filteredContacts = contacts.filter((c) => {
    if (memberIdsOfFilter && !memberIdsOfFilter.has(c.id)) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.role && c.role.toLowerCase().includes(q)) ||
      (c.company && c.company.toLowerCase().includes(q)) ||
      (c.phone && c.phone.toLowerCase().includes(q)) ||
      groupNamesOf(c.id).some((g) => g.toLowerCase().includes(q))
    );
  });

  const filteredGroups = sortedGroups.filter((g) => {
    const q = groupSearch.trim().toLowerCase();
    return !q || g.name.toLowerCase().includes(q);
  });

  const tabBtn = (active: boolean) =>
    `inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
      active ? 'bg-white text-blue-700 shadow-sm border border-slate-200' : 'text-slate-600 hover:text-slate-900 border border-transparent'
    }`;

  return (
    <div className="flex-1 flex flex-col h-full p-6 select-text overflow-y-auto custom-scroll bg-white text-slate-800">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.vcf,text/csv,text/vcard,text/x-vcard"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Top Header */}
      <div className="flex items-center justify-between pb-5 border-b border-slate-200 gap-4 flex-wrap">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
            <Users className="w-5 h-5 text-blue-600" />
            <span>Contatos ({contacts.length})</span>
          </h2>
          <p className="text-xs text-slate-500">
            Organize contatos em grupos/listas, importe ou exporte em CSV e vCard (.vcf)
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2 shrink-0">
          {onSyncCloudContacts && (
            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={async () => {
                setIsSyncingCloud(true);
                try {
                  const msg = await onSyncCloudContacts();
                  showNotice(msg);
                } finally {
                  setIsSyncingCloud(false);
                }
              }}
              className="flex items-center space-x-1.5 px-3 py-2 bg-sky-50 hover:bg-sky-100 disabled:opacity-60 text-sky-700 border border-sky-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              title="Sincronizar contatos do Google Contacts, Microsoft 365 e CardDAV"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
              <span>{isSyncingCloud ? 'Sincronizando...' : 'Sincronizar Nuvem'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            title="Importar contatos de arquivo CSV ou vCard (.vcf)"
          >
            <Upload className="w-3.5 h-3.5 text-blue-600" />
            <span>Importar CSV / vCard</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            title="Exportar contatos para planilha CSV (Excel)"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportVCard}
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            title="Exportar contatos no formato vCard (.vcf)"
          >
            <Download className="w-3.5 h-3.5 text-indigo-600" />
            <span>vCard</span>
          </button>
          {tab === 'groups' ? (
            <button
              type="button"
              onClick={() => setGroupEditor({ id: null })}
              className="flex items-center space-x-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <UsersRound className="w-4 h-4" />
              <span>+ Novo Grupo</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openNewContactModal}
              className="flex items-center space-x-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Novo Contato</span>
            </button>
          )}
        </div>
      </div>

      <div className="py-5 space-y-4 max-w-none">
        {/* Abas: Contatos | Grupos */}
        <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200" role="tablist" aria-label="Contatos e grupos">
          <button type="button" role="tab" aria-selected={tab === 'contacts'} onClick={() => setTab('contacts')} className={tabBtn(tab === 'contacts')}>
            <Users className="w-3.5 h-3.5" />
            <span>Contatos ({contacts.length})</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'groups'} onClick={() => setTab('groups')} className={tabBtn(tab === 'groups')}>
            <UsersRound className="w-3.5 h-3.5" />
            <span>Grupos ({groups.length})</span>
          </button>
        </div>

        {ioNotice && (
          <div className="px-3.5 py-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium flex items-center justify-between">
            <span>{ioNotice}</span>
            <button
              type="button"
              onClick={() => setIoNotice(null)}
              className="text-blue-500 hover:text-blue-700 ml-2"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {tab === 'contacts' ? (
          <>
            {/* Search Bar + Group Filter Chips */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Pesquisar contatos por nome, e-mail, cargo, empresa ou grupo..."
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#1473E6]"
                  />
                </div>

                {activeFilterGroup && filteredContacts.length > 0 && onComposeToGroup && (
                  <button
                    type="button"
                    onClick={() => composeToGroup(activeFilterGroup)}
                    className="flex items-center space-x-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                    title={`Enviar e-mail para todos os contatos do grupo ${activeFilterGroup.name}`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      Enviar para grupo "{activeFilterGroup.name}" ({membersCount.get(activeFilterGroup.id) || 0})
                    </span>
                  </button>
                )}
              </div>

              {sortedGroups.length > 0 && (
                <div className="flex items-center flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedGroup('all')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      !activeFilterGroup
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    Todos ({contacts.length})
                  </button>
                  {sortedGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setSelectedGroup(g.id)}
                      className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                        activeFilterGroup?.id === g.id
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      <Tag className="w-3 h-3" />
                      <span>
                        {g.name} ({membersCount.get(g.id) || 0})
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Contacts Grid */}
            {filteredContacts.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 space-y-2">
                <Users className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-semibold text-slate-700">
                  {search.trim()
                    ? 'Nenhum contato encontrado para esta pesquisa.'
                    : activeFilterGroup
                    ? `O grupo "${activeFilterGroup.name}" ainda não tem contatos.`
                    : 'Nenhum contato cadastrado ainda.'}
                </p>
                {activeFilterGroup ? (
                  <button
                    type="button"
                    onClick={() => setGroupEditor({ id: activeFilterGroup.id })}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-medium transition-colors"
                  >
                    <UsersRound className="w-3.5 h-3.5" />
                    <span>Escolher contatos do grupo</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openNewContactModal}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-medium transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Adicionar Primeiro Contato</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {filteredContacts.map((c) => {
                  const cGroups = groupNamesOf(c.id);
                  return (
                    <div
                      key={c.id || c.email}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-blue-300 hover:shadow-sm transition-all flex items-start space-x-3.5 group relative"
                    >
                      {/* Sender Avatar */}
                      <div className="pt-0.5 shrink-0">
                        <SenderAvatar name={c.name} email={c.email} avatar={c.avatar} size={46} />
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-900 truncate">{c.name}</h4>
                            {c.role && <p className="text-[11px] text-[#1473E6] truncate">{c.role}</p>}
                          </div>

                          <div className="flex items-center space-x-1 opacity-80 group-hover:opacity-100 shrink-0">
                            {onComposeToContact && (
                              <button
                                type="button"
                                onClick={() => onComposeToContact(c.email)}
                                title={`Enviar e-mail para ${c.email}`}
                                className="p-1.5 rounded-md text-[#1473E6] hover:bg-blue-50 transition-colors"
                              >
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditContactModal(c)}
                              title="Editar contato"
                              className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(c.id)}
                              title="Excluir contato"
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {(c.company || cGroups.length > 0) && (
                          <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
                            {c.company && (
                              <span className="inline-block text-[10px] text-slate-600 px-2 py-0.5 rounded bg-white border border-slate-200">
                                {c.company}
                              </span>
                            )}
                            {cGroups.map((g) => (
                              <span
                                key={g}
                                className="inline-flex items-center space-x-1 text-[10px] font-medium text-blue-700 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200"
                              >
                                <Tag className="w-2.5 h-2.5" />
                                <span>{g}</span>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="space-y-0.5 text-xs text-slate-600 pt-2 border-t border-slate-200/80">
                          <div className="flex items-center space-x-1.5 truncate">
                            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-mono text-[11px] text-slate-700 truncate">{c.email}</span>
                          </div>
                          {c.phone && (
                            <div className="flex items-center space-x-1.5">
                              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="text-[11px]">{c.phone}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <>
            {/* Grupos: busca + lista */}
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={groupSearch}
                onChange={(e) => setGroupSearch(e.target.value)}
                placeholder="Pesquisar grupos pelo nome..."
                className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#1473E6]"
              />
            </div>

            {filteredGroups.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 space-y-2">
                <UsersRound className="w-8 h-8 text-slate-400 mx-auto" />
                <p className="text-xs font-semibold text-slate-700">
                  {groupSearch.trim() ? 'Nenhum grupo encontrado para esta pesquisa.' : 'Nenhum grupo criado ainda.'}
                </p>
                {!groupSearch.trim() && (
                  <>
                    <p className="text-[11px] text-slate-500">
                      Crie um grupo (ex.: Clientes, Diretoria) e escolha os contatos. Depois é só digitar o nome do grupo em
                      Para, Cc ou CCO ao escrever um e-mail.
                    </p>
                    <button
                      type="button"
                      onClick={() => setGroupEditor({ id: null })}
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-medium transition-colors"
                    >
                      <UsersRound className="w-3.5 h-3.5" />
                      <span>Criar Primeiro Grupo</span>
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {filteredGroups.map((g) => {
                  const members = groupMembers(g, contacts);
                  const preview = members.slice(0, 3).map((m) => m.name || m.email);
                  return (
                    <div
                      key={g.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-blue-300 hover:shadow-sm transition-all flex items-start space-x-3.5 group"
                    >
                      <div className="w-[46px] h-[46px] rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                        <UsersRound className="w-5 h-5 text-blue-600" />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-900 truncate" title={g.name}>
                              {g.name}
                            </h4>
                            <p className="text-[11px] text-[#1473E6]">
                              {members.length === 0 ? 'Sem contatos' : members.length === 1 ? '1 contato' : `${members.length} contatos`}
                            </p>
                          </div>
                          <div className="flex items-center space-x-1 opacity-80 group-hover:opacity-100 shrink-0">
                            {onComposeToGroup && members.length > 0 && (
                              <button
                                type="button"
                                onClick={() => composeToGroup(g)}
                                title={`Enviar e-mail para o grupo ${g.name}`}
                                className="p-1.5 rounded-md text-[#1473E6] hover:bg-blue-50 transition-colors"
                              >
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setGroupEditor({ id: g.id })}
                              title="Editar grupo e escolher contatos"
                              className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGroup(g)}
                              title="Excluir grupo (os contatos continuam salvos)"
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="pt-2 border-t border-slate-200/80 flex items-center gap-2 min-w-0">
                          {members.length > 0 ? (
                            <>
                              <div className="flex gap-1 shrink-0">
                                {members.slice(0, 5).map((m) => (
                                  <SenderAvatar key={m.id} name={m.name} email={m.email} avatar={m.avatar} size={24} />
                                ))}
                              </div>
                              <span className="text-[11px] text-slate-600 truncate">
                                {preview.join(', ')}
                                {members.length > preview.length ? ` e mais ${members.length - preview.length}` : ''}
                              </span>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setGroupEditor({ id: g.id })}
                              className="text-[11px] font-semibold text-blue-700 hover:underline"
                            >
                              + Escolher contatos
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal: Novo / Editar Contato */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-blue-600 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <UserPlus className="w-4 h-4" />
                <h3 className="text-sm font-bold">{editingId ? 'Editar Contato' : 'Novo Contato'}</h3>
              </div>
              <button type="button" onClick={() => setIsModalOpen(false)} className="p-1 rounded hover:bg-blue-700 text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              {formError && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">{formError}</div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nome Completo</label>
                <input
                  type="text"
                  autoFocus
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex: Maria Oliveira"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1473E6]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  E-mail <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => {
                      setFormEmail(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="contato@empresa.com.br"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono focus:outline-none focus:border-[#1473E6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Telefone (opcional)</label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1473E6]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Empresa (opcional)</label>
                  <div className="relative">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={formCompany}
                      onChange={(e) => setFormCompany(e.target.value)}
                      placeholder="Nome da empresa"
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1473E6]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Cargo / Observação (opcional)</label>
                <div className="relative">
                  <Briefcase className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value)}
                    placeholder="Ex: Comercial, Financeiro, Cliente VIP..."
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1473E6]"
                  />
                </div>
              </div>

              {/* Grupos do contato: marcar os existentes ou criar um novo */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Grupos (opcional)</label>
                {(sortedGroups.length > 0 || formNewGroups.length > 0) && (
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {sortedGroups.map((g) => {
                      const on = formGroupIds.includes(g.id);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setFormGroupIds((prev) => (on ? prev.filter((x) => x !== g.id) : [...prev, g.id]))}
                          className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                            on
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
                          }`}
                        >
                          {on ? <Check className="w-2.5 h-2.5" /> : <Tag className="w-2.5 h-2.5" />}
                          <span>{g.name}</span>
                        </button>
                      );
                    })}
                    {formNewGroups.map((name) => (
                      <span
                        key={`novo-${name}`}
                        className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-blue-600 text-white border-blue-600"
                        title="Grupo novo (criado ao salvar)"
                      >
                        <Plus className="w-2.5 h-2.5" />
                        <span>{name}</span>
                        <button
                          type="button"
                          onClick={() => setFormNewGroups((prev) => prev.filter((n) => n !== name))}
                          className="hover:text-blue-100"
                          aria-label={`Remover o grupo novo ${name}`}
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={formNewGroupInput}
                      maxLength={GROUP_NAME_MAX}
                      onChange={(e) => setFormNewGroupInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addFormNewGroup();
                        }
                      }}
                      placeholder="Novo grupo (ex.: Clientes, Diretoria)"
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1473E6]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={addFormNewGroup}
                    disabled={!formNewGroupInput.trim()}
                    className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 border border-slate-300 transition-colors"
                  >
                    + Incluir
                  </button>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex items-center space-x-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{editingId ? 'Salvar Alterações' : 'Salvar Contato'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Novo / Editar Grupo */}
      {groupEditor && (
        <GroupEditorModal
          key={groupEditor.id || 'novo'}
          group={groupEditor.id ? groups.find((g) => g.id === groupEditor.id) || null : null}
          groups={groups}
          contacts={contacts}
          onClose={() => setGroupEditor(null)}
          onSave={(next, saved, isNew) => {
            changeGroups(next);
            setGroupEditor(null);
            showNotice(
              isNew
                ? `✓ Grupo "${saved.name}" criado com ${saved.contactIds.length} contato(s).`
                : `✓ Grupo "${saved.name}" atualizado (${saved.contactIds.length} contato(s)).`
            );
          }}
        />
      )}
    </div>
  );
};

/**
 * Criar ou editar um grupo: nome e contatos (caixas de marcação com busca).
 */
const GroupEditorModal: React.FC<{
  group: ContactGroup | null;
  groups: ContactGroup[];
  contacts: CorporateContact[];
  onClose: () => void;
  onSave: (groups: ContactGroup[], saved: ContactGroup, isNew: boolean) => void;
}> = ({ group, groups, contacts, onClose, onSave }) => {
  const [name, setName] = useState(group?.name || '');
  const [selected, setSelected] = useState<Set<string>>(() => {
    const existing = new Set(contacts.map((c) => c.id));
    return new Set((group?.contactIds || []).filter((id) => existing.has(id)));
  });
  const [query, setQuery] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const [error, setError] = useState('');

  const sortedContacts = useMemo(
    () => [...contacts].sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, 'pt-BR')),
    [contacts]
  );
  const q = query.trim().toLowerCase();
  const visible = sortedContacts.filter((c) => {
    if (onlySelected && !selected.has(c.id)) return false;
    if (!q) return true;
    return (
      (c.name || '').toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.company || '').toLowerCase().includes(q)
    );
  });
  const allVisibleSelected = visible.length > 0 && visible.every((c) => selected.has(c.id));

  const selectedContacts = useMemo(
    () => sortedContacts.filter((c) => selected.has(c.id)),
    [sortedContacts, selected]
  );

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const addMember = (id: string) =>
    setSelected((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });

  const removeMember = (id: string) =>
    setSelected((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

  const clearAllSelected = () => setSelected(new Set());

  const toggleAllVisible = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((c) => next.delete(c.id));
      else visible.forEach((c) => next.add(c.id));
      return next;
    });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    // Mantém a ordem antiga dos membros e acrescenta os novos na ordem da lista
    const kept = (group?.contactIds || []).filter((id) => selected.has(id));
    const added = sortedContacts.map((c) => c.id).filter((id) => selected.has(id) && !kept.includes(id));
    const ids = [...kept, ...added];
    const r = group ? updateGroup(groups, group.id, { name, contactIds: ids }) : createGroup(groups, name, ids);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    onSave(r.groups, r.group, !group);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <form
        onSubmit={save}
        onClick={(e) => e.stopPropagation()}
        style={{ colorScheme: 'light' }}
        className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        aria-label={group ? 'Editar grupo' : 'Novo grupo'}
      >
        <div className="px-5 py-3.5 bg-blue-600 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2">
            <UsersRound className="w-4 h-4" />
            <h3 className="text-sm font-bold">{group ? 'Editar Grupo' : 'Novo Grupo'}</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-blue-700 text-white" aria-label="Fechar">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs overflow-y-auto custom-scroll">
          {error && <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">{error}</div>}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Nome do grupo <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={name}
                maxLength={GROUP_NAME_MAX}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Ex: Clientes, Diretoria, Fornecedores"
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1473E6]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="font-semibold text-slate-700">
                E-mails no grupo <span className="font-normal text-slate-500">({selected.size})</span>
              </label>
              {selected.size > 0 && (
                <button
                  type="button"
                  onClick={clearAllSelected}
                  className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Remover todos
                </button>
              )}
            </div>
            {selectedContacts.length === 0 ? (
              <p className="px-3 py-2 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-[11px] text-slate-500">
                Nenhum e-mail neste grupo ainda. Inclua contatos na lista abaixo.
              </p>
            ) : (
              <div className="max-h-28 overflow-y-auto custom-scroll flex flex-wrap gap-1.5 p-2 rounded-lg bg-blue-50/70 border border-blue-200">
                {selectedContacts.map((c) => (
                  <span
                    key={c.id}
                    title={`${c.name} <${c.email}>`}
                    className="inline-flex items-center gap-1.5 max-w-full pl-2.5 pr-1.5 py-1 rounded-full bg-white border border-blue-200 text-[11px] text-slate-800 shadow-2xs"
                  >
                    <span className="truncate max-w-[220px]">
                      {c.name ? `${c.name} (${c.email})` : c.email}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeMember(c.id)}
                      title={`Excluir ${c.email} do grupo`}
                      aria-label={`Excluir ${c.email} do grupo`}
                      className="p-0.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="font-semibold text-slate-700">
                Todos os contatos <span className="font-normal text-slate-500">({contacts.length})</span>
              </label>
              {contacts.length > 0 && (
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlySelected}
                      onChange={(e) => setOnlySelected(e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer"
                    />
                    Só os do grupo
                  </label>
                  <button
                    type="button"
                    onClick={toggleAllVisible}
                    disabled={visible.length === 0}
                    className="text-[11px] font-semibold text-blue-700 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {allVisibleSelected ? 'Desmarcar todos' : 'Marcar todos'}
                  </button>
                </div>
              )}
            </div>

            {contacts.length === 0 ? (
              <p className="px-3 py-3 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-slate-600 text-center">
                Você ainda não tem contatos. Crie o grupo agora e inclua os contatos depois.
              </p>
            ) : (
              <>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar contato por nome, e-mail ou empresa..."
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1473E6]"
                  />
                </div>
                <ul className="max-h-72 overflow-y-auto custom-scroll rounded-lg border border-slate-200 divide-y divide-slate-100" role="listbox" aria-multiselectable="true">
                  {visible.length === 0 ? (
                    <li className="px-3 py-4 text-center text-slate-500">
                      {onlySelected && !q ? 'Nenhum e-mail selecionado neste grupo.' : 'Nenhum contato encontrado.'}
                    </li>
                  ) : (
                    visible.map((c) => {
                      const on = selected.has(c.id);
                      return (
                        <li key={c.id} role="option" aria-selected={on}>
                          <div className={`flex items-center gap-2.5 px-3 py-2 transition-colors ${on ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}>
                            <button
                              type="button"
                              onClick={() => toggle(c.id)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <span
                                aria-hidden="true"
                                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                  on ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300'
                                }`}
                              >
                                {on && <Check className="w-3 h-3 stroke-[3]" />}
                              </span>
                              <SenderAvatar name={c.name} email={c.email} avatar={c.avatar} size={26} />
                              <span className="min-w-0 flex-1">
                                <span className="block font-semibold text-slate-800 truncate">{c.name || c.email}</span>
                                <span className="block font-mono text-[10.5px] text-slate-500 truncate">{c.email}</span>
                              </span>
                              {c.company && (
                                <span className="hidden sm:inline text-[10px] text-slate-500 truncate max-w-[90px]">{c.company}</span>
                              )}
                            </button>
                            {on ? (
                              <button
                                type="button"
                                onClick={() => removeMember(c.id)}
                                title={`Excluir ${c.email} do grupo`}
                                aria-label={`Excluir ${c.email} do grupo`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Excluir</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => addMember(c.id)}
                                title={`Incluir ${c.email} no grupo`}
                                aria-label={`Incluir ${c.email} no grupo`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-blue-700 bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer shrink-0"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Incluir</span>
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })
                  )}
                </ul>
              </>
            )}
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end space-x-2 shrink-0">
          <button type="button" onClick={onClose} className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200 transition-colors">
            Cancelar
          </button>
          <button
            type="submit"
            className="flex items-center space-x-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{group ? 'Salvar Grupo' : 'Criar Grupo'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
