import React from 'react';
import { X } from 'lucide-react';
import {
  FilledAlarmClock,
  FilledArchive,
  FilledBellRing,
  FilledCheckCircle,
  FilledClipboardPlus,
  FilledEye,
  FilledFolderInput,
  FilledMailOpen,
  FilledMailX,
  FilledMessageQuestion,
  FilledOctagonAlert,
  FilledReply,
  FilledSend,
  FilledSparkles,
  FilledStar,
  FilledTrash,
} from './ActionIcons';
import { NotifierMascot } from './NotifierMascot';
import { soundService } from '@/services/soundService';
import { useDraggableDialog } from '../hooks/useDraggableDialog';
import type { CustomFolder, EmailItem } from '@/types/email';
import { ageLabel, type AgendaItem, type AstroAgenda } from '../utils/astroAgenda';
import type { CleanupSuggestion } from '../utils/astroCleanup';
import type { VipSuggestion } from '../utils/vipContacts';
import {
  ALL_ACCOUNTS,
  AstroAccountFilter,
  AstroAccountTag,
  astroAccountOf,
  countByAccount,
  useAstroAccountFilter,
  type AstroAccount,
} from './AstroAccountFilter';

/** Quantos cartões cada lista mostra (os mais recentes). */
const VISIBLE_ITEMS = 50;

interface Props {
  agenda: AstroAgenda;
  /** Contas de e-mail: com mais de uma, cada cartão mostra a conta e aparece o filtro por conta. */
  accounts?: AstroAccount[];
  /** Conta dos e-mails antigos que não têm conta gravada. */
  defaultAccountId?: string;
  followUpAfterDays: number;
  cleanup: CleanupSuggestion[];
  onClose: () => void;
  onOpen: (email: EmailItem) => void;
  onReply: (email: EmailItem) => void;
  onFollowUp: (email: EmailItem) => void;
  onDismiss: (id: string) => void;
  /** Sugestões de limpeza: cada ação recebe o remetente sugerido (as que mexem em e-mails pedem confirmação no App). */
  onViewSender: (s: CleanupSuggestion) => void;
  onArchiveSender: (s: CleanupSuggestion) => void;
  onDeleteSender: (s: CleanupSuggestion) => void;
  onMarkSenderRead: (s: CleanupSuggestion) => void;
  onMoveSender: (s: CleanupSuggestion, folder: CustomFolder) => void;
  onUnsubscribeSender: (s: CleanupSuggestion) => void;
  /** Regra para os próximos e-mails: arquivar, excluir ou mover para uma pasta. */
  onRuleForSender: (s: CleanupSuggestion, target: CleanupRuleTarget) => void;
  onBlockSender: (s: CleanupSuggestion) => void;
  onSnoozeSender: (s: CleanupSuggestion) => void;
  onKeepSender: (s: CleanupSuggestion) => void;
  /** "Arquivar marcados": vários remetentes de uma vez. */
  onArchiveSenders: (list: CleanupSuggestion[]) => void;
  /** Pastas criadas pelo usuário (para "Mover" e para a regra). */
  customFolders?: CustomFolder[];
  vipSuggestions?: VipSuggestion[];
  vipList?: string[];
  /** Marca ou desmarca como VIP. */
  onMakeVip?: (email: string) => void;
  onDismissVip?: (email: string) => void;
  onOpenDaily?: () => void;
  /** "Aguardando sua resposta": ícones de ação iguais aos da limpeza. */
  pendingActions?: PendingActionHandlers;
}

/** Destino da regra criada a partir de uma sugestão de limpeza. */
export type CleanupRuleTarget = { kind: 'archive' } | { kind: 'trash' } | { kind: 'folder'; folder: CustomFolder };

/**
 * Ações de um e-mail em "Aguardando sua resposta": os mesmos ícones das Sugestões de limpeza.
 * Arquivar, excluir, marcar como lido, mover e lembrar depois valem para ESTE e-mail;
 * cancelar inscrição, criar regra e bloquear valem para o remetente.
 */
export interface PendingActionHandlers {
  /** E-mails do remetente que estão na Caixa de Entrada (o número embaixo dos ícones). */
  senderInbox: (e: EmailItem) => { ids: string[]; unreadIds: string[] };
  /** 'one' = só este e-mail; 'all' = todos os e-mails do remetente na Caixa de Entrada. */
  onArchive: (e: EmailItem, scope: PendingScope) => void;
  onDelete: (e: EmailItem, scope: PendingScope) => void;
  onMarkRead: (e: EmailItem, scope: PendingScope) => void;
  onMove: (e: EmailItem, folder: CustomFolder, scope: PendingScope) => void;
  onUnsubscribe: (e: EmailItem) => void;
  onRule: (e: EmailItem, target: CleanupRuleTarget) => void;
  onBlock: (e: EmailItem) => void;
  onSnooze: (e: EmailItem) => void;
}
export type PendingScope = 'one' | 'all';

const CLEAN_TONES = {
  view: '#38bdf8',
  archive: '#2ec4b6',
  trash: '#f05a8d',
  read: '#5b9cf6',
  move: '#facc15',
  unsub: '#a78bfa',
  rule: '#818cf8',
  block: '#f97316',
  snooze: '#94a3b8',
  keep: '#22c55e',
} as const;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace('#', String(n)));

const formatBadgeCount = (count?: number | null): string | null =>
  typeof count === 'number' && count > 0 ? (count > 999 ? '999+' : String(count)) : null;

/** Ícone de ação com rótulo abaixo e badge numérico vermelho no canto superior direito. */
const PendingTile: React.FC<{
  color: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  tip: string;
  onClick: () => void;
  count?: number | null;
  active?: boolean;
  disabled?: boolean;
}> = ({ color, icon: Icon, label, tip, onClick, count, active, disabled }) => {
  const badgeText = formatBadgeCount(count);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`astro-clean-tile${active ? ' is-active' : ''}`}
      style={{ ['--c' as string]: color } as React.CSSProperties}
      title={tip}
      aria-label={tip}
    >
      <span className="astro-clean-icon-wrap">
        <Icon className="w-[19px] h-[19px]" />
        {badgeText && <span className="astro-clean-badge">{badgeText}</span>}
      </span>
      <span className="astro-clean-label">{label}</span>
    </button>
  );
};

type PendingMenu =
  | null
  | { kind: 'scope'; action: 'archive' | 'delete' | 'read' | 'move' }
  | { kind: 'move-folder'; scope: PendingScope }
  | { kind: 'rule' }
  | { kind: 'rule-folder' };

/**
 * Linha de ícones de um cartão de "Aguardando sua resposta" (mesmos ícones das Sugestões de limpeza).
 * O número embaixo é quantos e-mails do remetente estão na Caixa de Entrada; quando há mais de um,
 * o clique pergunta: "Só este e-mail" ou "Todos os N".
 */
const PendingActions: React.FC<{
  e: EmailItem;
  folders: CustomFolder[];
  onOpen: (e: EmailItem) => void;
  onReply: (e: EmailItem) => void;
  onDismiss: (id: string) => void;
  h: PendingActionHandlers;
}> = ({ e, folders, onOpen, onReply, onDismiss, h }) => {
  const [menu, setMenu] = React.useState<PendingMenu>(null);
  const name = e.sender || e.senderEmail;
  const first = name.split(/\s+/)[0] || name;
  const inbox = h.senderInbox(e);
  const total = Math.max(1, inbox.ids.length);
  const unread = inbox.unreadIds.length;
  const isOpen = (k: PendingMenu extends infer T ? T : never) => JSON.stringify(menu) === JSON.stringify(k);
  const toggle = (next: PendingMenu) => {
    soundService.play('click');
    setMenu((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? null : next));
  };
  const scopeActive = (a: 'archive' | 'delete' | 'read' | 'move') =>
    (menu?.kind === 'scope' && menu.action === a) || (a === 'move' && menu?.kind === 'move-folder');

  const runScoped = (action: 'archive' | 'delete' | 'read' | 'move', scope: PendingScope) => {
    if (action === 'move') return setMenu({ kind: 'move-folder', scope });
    setMenu(null);
    if (action === 'archive') h.onArchive(e, scope);
    else if (action === 'delete') h.onDelete(e, scope);
    else h.onMarkRead(e, scope);
  };
  /** Mais de um e-mail do remetente na Caixa: pergunta o alcance; senão age direto neste. */
  const clickScoped = (action: 'archive' | 'delete' | 'read' | 'move') => {
    const many = action === 'read' ? unread > 1 || (unread === 1 && e.isRead) : total > 1;
    if (!many) {
      soundService.play('click');
      return runScoped(action, action === 'read' && e.isRead ? 'all' : 'one');
    }
    toggle({ kind: 'scope', action });
  };

  const chip = (label: string, onClick: () => void, key?: string, disabled?: boolean) => (
    <button
      key={key || label}
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-40 disabled:cursor-default"
    >
      {label}
    </button>
  );
  const folderChips = (pick: (f: CustomFolder) => void) =>
    folders.length > 0 ? (
      folders.map((f) => chip(f.name, () => pick(f), f.id))
    ) : (
      <span className="text-[11px] text-slate-500">
        Nenhuma pasta criada nesta conta. Crie uma na barra lateral (botão direito na conta).
      </span>
    );
  const row = (label: string, children: React.ReactNode) => (
    <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-800">
      <span className="text-[11px] text-slate-400 mr-0.5">{label}</span>
      {children}
    </div>
  );
  const verb = { archive: 'Arquivar', delete: 'Excluir', read: 'Marcar como lido', move: 'Mover' } as const;

  return (
    <>
      <div className="flex items-start gap-1 flex-wrap">
        <PendingTile color={CLEAN_TONES.view} icon={FilledEye} label="Abrir" tip="Abrir o e-mail" count={null} onClick={() => onOpen(e)} />
        <PendingTile color="#2ec4b6" icon={FilledReply} label="Responder" tip="Responder" count={null} onClick={() => onReply(e)} />
        <PendingTile
          color={CLEAN_TONES.archive}
          icon={FilledArchive}
          label="Arquivar"
          count={total}
          tip={total > 1 ? `Arquivar (${total} e-mails de ${name} na Caixa)` : 'Arquivar este e-mail'}
          active={scopeActive('archive')}
          onClick={() => clickScoped('archive')}
        />
        <PendingTile
          color={CLEAN_TONES.trash}
          icon={FilledTrash}
          label="Excluir"
          count={total}
          tip={total > 1 ? `Excluir (${total} e-mails de ${name} na Caixa)` : 'Excluir este e-mail (vai para Itens Excluídos)'}
          active={scopeActive('delete')}
          onClick={() => clickScoped('delete')}
        />
        <PendingTile
          color={CLEAN_TONES.read}
          icon={FilledMailOpen}
          label="Lido"
          count={unread}
          disabled={unread === 0}
          tip={unread === 0 ? 'Todos já estão lidos' : `Marcar como lido (${unread} não lido${unread > 1 ? 's' : ''} de ${name})`}
          active={scopeActive('read')}
          onClick={() => clickScoped('read')}
        />
        <PendingTile
          color={CLEAN_TONES.move}
          icon={FilledFolderInput}
          label="Mover"
          count={total}
          tip={total > 1 ? `Mover para uma pasta (${total} e-mails de ${name} na Caixa)` : 'Mover este e-mail para uma pasta'}
          active={scopeActive('move')}
          onClick={() => clickScoped('move')}
        />
        {e.listUnsubscribe && (
          <PendingTile color={CLEAN_TONES.unsub} icon={FilledMailX} label="Descadastrar" count={null} tip={`Cancelar a inscrição de ${name}`} onClick={() => h.onUnsubscribe(e)} />
        )}
        <PendingTile
          color={CLEAN_TONES.rule}
          icon={FilledClipboardPlus}
          label="Regra"
          count={total}
          tip={`Criar regra para os e-mails de ${name} (arquivar, excluir ou mover os ${total} da Caixa e os próximos)`}
          active={menu?.kind === 'rule' || menu?.kind === 'rule-folder'}
          onClick={() => toggle({ kind: 'rule' })}
        />
        <PendingTile
          color={CLEAN_TONES.block}
          icon={FilledOctagonAlert}
          label="Bloquear"
          count={total}
          tip={`Bloquear ${e.senderEmail}: os ${total} e-mails da Caixa e os próximos vão para o Lixo eletrônico`}
          onClick={() => h.onBlock(e)}
        />
        <span className="flex-1" />
        <span className="w-px h-8 bg-slate-700/80 mx-1.5 mt-1.5 self-start" aria-hidden="true" />
        <PendingTile
          color={CLEAN_TONES.snooze}
          icon={FilledAlarmClock}
          label="Adiar"
          count={null}
          tip="Lembrar depois: adiar este e-mail para amanhã às 9h"
          onClick={() => {
            soundService.play('click');
            h.onSnooze(e);
          }}
        />
        <PendingTile
          color={CLEAN_TONES.keep}
          icon={FilledCheckCircle}
          label="Dispensar"
          count={null}
          tip="Dispensar: tirar da lista (não volta a aparecer)"
          onClick={() => {
            soundService.play('click');
            onDismiss(e.id);
          }}
        />
      </div>

      {menu?.kind === 'scope' &&
        row(
          `${verb[menu.action]}:`,
          <>
            {chip('Só este e-mail', () => runScoped(menu.action, 'one'), 'one', menu.action === 'read' && e.isRead)}
            {chip(
              menu.action === 'read'
                ? `Todos os ${unread} não lidos de ${first}`
                : `Todos os ${total} de ${first}`,
              () => runScoped(menu.action, 'all'),
              'all'
            )}
          </>
        )}
      {menu?.kind === 'move-folder' &&
        row(
          menu.scope === 'all' ? `Mover os ${total} de ${first} para:` : 'Mover para:',
          folderChips((f) => {
            setMenu(null);
            h.onMove(e, f, menu.scope);
          })
        )}
      {isOpen({ kind: 'rule' }) &&
        row(
          `Os e-mails de ${first} (os ${total} da Caixa e os próximos):`,
          <>
            {chip('Arquivar', () => {
              setMenu(null);
              h.onRule(e, { kind: 'archive' });
            })}
            {chip('Excluir', () => {
              setMenu(null);
              h.onRule(e, { kind: 'trash' });
            })}
            {chip('Mover para uma pasta…', () => setMenu({ kind: 'rule-folder' }))}
          </>
        )}
      {menu?.kind === 'rule-folder' &&
        row(
          'Os e-mails vão para:',
          folderChips((f) => {
            setMenu(null);
            h.onRule(e, { kind: 'folder', folder: f });
          })
        )}
    </>
  );
};

/** Cartão de uma sugestão de limpeza: só ícones, com o número de e-mails embaixo dos que mexem em e-mails. */
const CleanupCard: React.FC<{
  s: CleanupSuggestion;
  checked: boolean;
  showCheckbox: boolean;
  onToggleChecked: () => void;
  folders: CustomFolder[];
  onView: (s: CleanupSuggestion) => void;
  onArchive: (s: CleanupSuggestion) => void;
  onDelete: (s: CleanupSuggestion) => void;
  onMarkRead: (s: CleanupSuggestion) => void;
  onMove: (s: CleanupSuggestion, folder: CustomFolder) => void;
  onUnsubscribe: (s: CleanupSuggestion) => void;
  onRule: (s: CleanupSuggestion, target: CleanupRuleTarget) => void;
  onBlock: (s: CleanupSuggestion) => void;
  onSnooze: (s: CleanupSuggestion) => void;
  onKeep: (s: CleanupSuggestion) => void;
}> = ({ s, checked, showCheckbox, onToggleChecked, folders, ...on }) => {
  // Escolha que abre embaixo dos ícones: pasta para mover, ou o que a regra faz
  const [menu, setMenu] = React.useState<null | 'move' | 'rule' | 'rule-folder'>(null);
  const total = s.inboxIds.length;
  const unread = s.unreadIds.length;
  const name = s.senderName || s.senderEmail;
  const toggleMenu = (m: 'move' | 'rule') => {
    soundService.play('click');
    setMenu((prev) => (prev === m || (m === 'rule' && prev === 'rule-folder') ? null : m));
  };

  const tile = (p: {
    tone: keyof typeof CLEAN_TONES;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    tip: string;
    onClick: () => void;
    count?: number;
    active?: boolean;
    disabled?: boolean;
  }) => {
    const badgeText = formatBadgeCount(p.count);
    return (
      <button
        type="button"
        onClick={p.onClick}
        disabled={p.disabled}
        className={`astro-clean-tile${p.active ? ' is-active' : ''}`}
        style={{ ['--c' as string]: CLEAN_TONES[p.tone] } as React.CSSProperties}
        title={p.tip}
        aria-label={p.tip}
      >
        <span className="astro-clean-icon-wrap">
          <p.icon className="w-[19px] h-[19px]" />
          {badgeText && <span className="astro-clean-badge">{badgeText}</span>}
        </span>
        <span className="astro-clean-label">{p.label}</span>
      </button>
    );
  };

  const chip = (label: string, onClick: () => void, key?: string) => (
    <button
      key={key || label}
      type="button"
      onClick={onClick}
      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
    >
      {label}
    </button>
  );
  const folderChips = (pick: (f: CustomFolder) => void) =>
    folders.length > 0 ? (
      folders.map((f) => chip(f.name, () => pick(f), f.id))
    ) : (
      <span className="text-[11px] text-slate-500">
        Nenhuma pasta criada nesta conta. Crie uma na barra lateral (botão direito na conta).
      </span>
    );

  return (
    <li className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
      <div className="flex items-start gap-2 min-w-0">
        {showCheckbox && (
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggleChecked}
            className="mt-0.5 shrink-0 accent-teal-500 cursor-pointer"
            title="Incluir em “Arquivar marcados”"
            aria-label={`Incluir ${name} em Arquivar marcados`}
          />
        )}
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-100 truncate">{name}</p>
          <p className="text-[11px] text-slate-500 truncate">{s.senderEmail}</p>
          <p className="text-[11px] text-slate-300 mt-0.5">
            {s.count} e-mails nos últimos 30 dias, {s.opened === 0 ? 'nenhum aberto' : `só ${s.opened} aberto`}
          </p>
        </div>
      </div>

      <div className="flex items-start gap-1 flex-wrap">
        {tile({ tone: 'view', icon: FilledEye, label: 'Ver', count: total, tip: `Ver ${plural(total, 'o e-mail', 'os # e-mails')} de ${name}`, onClick: () => on.onView(s) })}
        {tile({ tone: 'archive', icon: FilledArchive, label: 'Arquivar', count: total, tip: `Arquivar ${plural(total, 'o e-mail', 'os # e-mails')} de ${name}`, onClick: () => on.onArchive(s) })}
        {tile({ tone: 'trash', icon: FilledTrash, label: 'Excluir', count: total, tip: `Excluir ${plural(total, 'o e-mail', 'os # e-mails')} de ${name} (vão para Itens Excluídos)`, onClick: () => on.onDelete(s) })}
        {tile({
          tone: 'read',
          icon: FilledMailOpen,
          label: 'Lido',
          count: unread,
          disabled: unread === 0,
          tip: unread === 0 ? 'Todos já estão lidos' : `Marcar ${plural(unread, 'o não lido', 'os # não lidos')} como ${unread === 1 ? 'lido' : 'lidos'}`,
          onClick: () => on.onMarkRead(s),
        })}
        {tile({ tone: 'move', icon: FilledFolderInput, label: 'Mover', count: total, active: menu === 'move', tip: `Mover ${plural(total, 'o e-mail', 'os # e-mails')} para uma pasta`, onClick: () => toggleMenu('move') })}
        {s.canUnsubscribe &&
          tile({ tone: 'unsub', icon: FilledMailX, label: 'Descadastrar', tip: `Cancelar a inscrição de ${name}`, onClick: () => on.onUnsubscribe(s) })}
        {tile({
          tone: 'rule',
          icon: FilledClipboardPlus,
          label: 'Regra',
          active: menu === 'rule' || menu === 'rule-folder',
          tip: 'Criar regra para os próximos e-mails (arquivar, excluir ou mover)',
          onClick: () => toggleMenu('rule'),
        })}
        {tile({ tone: 'block', icon: FilledOctagonAlert, label: 'Bloquear', tip: `Bloquear ${s.senderEmail}: os e-mails vão para o Lixo eletrônico`, onClick: () => on.onBlock(s) })}
        <span className="flex-1" />
        <span className="w-px h-8 bg-slate-700/80 mx-1.5 mt-1.5 self-start" aria-hidden="true" />
        {tile({
          tone: 'snooze',
          icon: FilledAlarmClock,
          label: 'Adiar',
          tip: 'Lembrar de novo em 30 dias',
          onClick: () => {
            soundService.play('click');
            on.onSnooze(s);
          },
        })}
        {tile({
          tone: 'keep',
          icon: FilledCheckCircle,
          label: 'Manter',
          tip: 'Manter: não sugerir mais este remetente',
          onClick: () => {
            soundService.play('click');
            on.onKeep(s);
          },
        })}
      </div>

      {menu === 'move' && (
        <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-800">
          <span className="text-[11px] text-slate-400 mr-0.5">Mover para:</span>
          {folderChips((f) => {
            setMenu(null);
            on.onMove(s, f);
          })}
        </div>
      )}
      {menu === 'rule' && (
        <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-800">
          <span className="text-[11px] text-slate-400 mr-0.5">Os próximos e-mails:</span>
          {chip('Arquivar', () => {
            setMenu(null);
            on.onRule(s, { kind: 'archive' });
          })}
          {chip('Excluir', () => {
            setMenu(null);
            on.onRule(s, { kind: 'trash' });
          })}
          {chip('Mover para uma pasta…', () => setMenu('rule-folder'))}
        </div>
      )}
      {menu === 'rule-folder' && (
        <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-800">
          <span className="text-[11px] text-slate-400 mr-0.5">Os próximos e-mails vão para:</span>
          {folderChips((f) => {
            setMenu(null);
            on.onRule(s, { kind: 'folder', folder: f });
          })}
        </div>
      )}
    </li>
  );
};

const recipientLabel = (raw: string) => {
  const first = (raw || '').split(/[,;]/)[0].trim();
  const name = first.replace(/<[^>]*>/, '').replace(/"/g, '').trim();
  const extra = (raw || '').split(/[,;]/).filter((s) => s.trim()).length - 1;
  return `${name || first}${extra > 0 ? ` +${extra}` : ''}`;
};

/**
 * Painel do Astro: o que está aguardando a sua resposta e os e-mails que você enviou e
 * ninguém respondeu. Tudo é calculado no próprio computador.
 */
export const AstroAgendaPanel: React.FC<Props> = ({
  agenda,
  followUpAfterDays,
  cleanup,
  onClose,
  onOpen,
  onReply,
  onFollowUp,
  onDismiss,
  onViewSender,
  onArchiveSender,
  onDeleteSender,
  onMarkSenderRead,
  onMoveSender,
  onUnsubscribeSender,
  onRuleForSender,
  onBlockSender,
  onSnoozeSender,
  onKeepSender,
  onArchiveSenders,
  customFolders = [],
  vipSuggestions = [],
  vipList = [],
  onMakeVip,
  onDismissVip,
  onOpenDaily,
  pendingActions,
  accounts = [],
  defaultAccountId = '',
}) => {
  const { dialogRef, position, isDragging, headerProps, getBackdropProps } = useDraggableDialog({
    defaultWidth: 672,
    initialTop: 64,
  });
  const multiAccount = accounts.length > 1;
  const accountsById = new Map(accounts.map((a) => [a.id, a]));
  const [accountFilter, setAccountFilter] = useAstroAccountFilter(accounts);
  const belongsToActiveAccount = (e: EmailItem) =>
    accounts.length === 0 || accountsById.has(astroAccountOf(e, defaultAccountId));
  const inFilter = (e: EmailItem) =>
    belongsToActiveAccount(e) &&
    (!multiAccount || accountFilter === ALL_ACCOUNTS || astroAccountOf(e, defaultAccountId) === accountFilter);
  const needsReply = agenda.needsReply.filter((i) => inFilter(i.email));
  const awaitingAnswer = agenda.awaitingAnswer.filter((i) => inFilter(i.email));
  const accountCounts = countByAccount(
    [...agenda.needsReply, ...agenda.awaitingAnswer]
      .map((i) => i.email)
      .filter(belongsToActiveAccount),
    defaultAccountId
  );
  const total = needsReply.length + awaitingAnswer.length + cleanup.length + vipSuggestions.length;
  // "Arquivar marcados": todos começam marcados (guarda só os que o usuário desmarcou)
  const [uncheckedCleanup, setUncheckedCleanup] = React.useState<Set<string>>(() => new Set());
  const checkedCleanup = cleanup.filter((s) => !uncheckedCleanup.has(s.senderEmail));
  const moreNote = (count: number) =>
    count > VISIBLE_ITEMS ? (
      <p className="text-[11px] text-slate-500 text-center">
        Mostrando os {VISIBLE_ITEMS} mais recentes de {count}.
      </p>
    ) : null;
  const smallBtn =
    'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors';

  const row = (item: AgendaItem, kind: 'needsReply' | 'awaitingAnswer') => {
    const e = item.email;
    return (
      <li key={e.id} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-100 truncate">
              {kind === 'needsReply' ? e.sender || e.senderEmail : `Para: ${recipientLabel(e.recipient)}`}
            </p>
            <p className="text-xs text-slate-300 truncate">{e.subject || '(sem assunto)'}</p>
            <p className="text-[11px] text-slate-500 truncate mt-0.5" title={item.keyPoint}>
              “{item.keyPoint}”
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="text-[10px] text-slate-500">
              {kind === 'needsReply' ? `recebido ${ageLabel(item.ageDays)}` : `enviado ${ageLabel(item.ageDays)}`}
            </span>
            {multiAccount && accountFilter === ALL_ACCOUNTS && (
              <AstroAccountTag account={accountsById.get(astroAccountOf(e, defaultAccountId))} />
            )}
          </div>
        </div>
        {kind === 'needsReply' && pendingActions ? (
          <PendingActions
            e={e}
            folders={customFolders.filter((f) => f.accountId === (e.accountId || defaultAccountId))}
            onOpen={onOpen}
            onReply={onReply}
            onDismiss={onDismiss}
            h={pendingActions}
          />
        ) : (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => onOpen(e)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
          >
            <FilledEye className="w-3.5 h-3.5" />
            Abrir
          </button>
          {kind === 'needsReply' ? (
            <button
              type="button"
              onClick={() => onReply(e)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-600/90 hover:bg-sky-500 text-white"
            >
              <FilledReply className="w-3.5 h-3.5" />
              Responder
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onFollowUp(e)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/90 hover:bg-amber-400 text-slate-950"
            >
              <FilledSend className="w-3.5 h-3.5" />
              Cobrar resposta
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundService.play('click');
              onDismiss(e.id);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-slate-200"
            title="Tirar da lista (não volta a aparecer)"
          >
            <FilledCheckCircle className="w-3.5 h-3.5" />
            Dispensar
          </button>
        </div>
        )}
      </li>
    );
  };

  return (
    <>
      {isDragging && (
        <div
          className="fixed inset-0 z-[9999] cursor-grabbing select-none"
          aria-hidden="true"
        />
      )}
      <div
        className="fixed inset-0 z-[70]"
        style={{ backgroundColor: 'rgba(2, 6, 23, 0.55)' }}
        {...getBackdropProps(onClose)}
      >
        <div
          ref={dialogRef}
          style={{ left: position.x, top: position.y }}
          className={`assistant-card fixed w-[min(42rem,calc(100vw-2rem))] max-h-[80vh] flex flex-col rounded-2xl bg-slate-950 border border-sky-500/30 shadow-2xl ${isDragging ? 'select-none' : ''}`}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label="Astro: pendências"
        >
          <header
            {...headerProps}
            title="Arraste para mover (duplo clique para centralizar)"
            className={`flex items-center gap-3 px-4 pt-3 pb-2 border-b border-slate-800 select-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            <div className="-my-1 shrink-0">
              <NotifierMascot size={48} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-extrabold text-sky-200">Astro</p>
              <p className="text-[10px] text-slate-400">Assistente Virtual · Pendências</p>
            </div>
            {onOpenDaily && (
              <button type="button" onClick={onOpenDaily} className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-sky-200 border border-sky-500/40 hover:bg-sky-500/10 cursor-pointer">
                Resumo do dia
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer" aria-label="Fechar">
              <X className="w-4 h-4" />
            </button>
          </header>

        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-5">
          {multiAccount && accountCounts.size > 0 && (
            <AstroAccountFilter accounts={accounts} counts={accountCounts} value={accountFilter} onChange={setAccountFilter} />
          )}

          {total === 0 && (
            <div className="text-center py-8 text-slate-400">
              <FilledCheckCircle className="w-8 h-8 mx-auto text-emerald-400 mb-2" />
              <p className="text-sm font-semibold text-slate-200">Tudo em dia!</p>
              <p className="text-xs mt-1">Nada aguardando sua resposta e nenhum e-mail enviado sem retorno.</p>
            </div>
          )}

          {needsReply.length > 0 && (
            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                <FilledMessageQuestion className="w-4 h-4" />
                Aguardando sua resposta ({needsReply.length})
              </h3>
              <ul className="space-y-2">{needsReply.slice(0, VISIBLE_ITEMS).map((i) => row(i, 'needsReply'))}</ul>
              {moreNote(needsReply.length)}
            </section>
          )}

          {awaitingAnswer.length > 0 && (
            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <FilledBellRing className="w-4 h-4" />
                Sem resposta há {followUpAfterDays}+ dias ({awaitingAnswer.length})
              </h3>
              <ul className="space-y-2">{awaitingAnswer.slice(0, VISIBLE_ITEMS).map((i) => row(i, 'awaitingAnswer'))}</ul>
              {moreNote(awaitingAnswer.length)}
            </section>
          )}

          {vipSuggestions.length > 0 && onMakeVip && (
            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <FilledStar className="w-4 h-4" />
                Sugestões de VIP ({vipSuggestions.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Pessoas com quem você mais troca mensagens. Os e-mails dos VIPs vão para o topo dos Prioritários.
              </p>
              <ul className="space-y-2">
                {vipSuggestions.map((v) => (
                  <li key={v.email} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-100 truncate">{v.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {v.email} · você enviou {v.sentByMe}, recebeu {v.receivedFromThem} (90 dias)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onMakeVip(v.email)}
                      className={`${smallBtn} bg-amber-500/90 hover:bg-amber-400 text-slate-950 border-amber-400/40 shrink-0`}
                    >
                      ⭐ Tornar VIP
                    </button>
                    {onDismissVip && (
                      <button
                        type="button"
                        onClick={() => onDismissVip(v.email)}
                        className={`${smallBtn} text-slate-400 hover:text-slate-200 border-transparent shrink-0`}
                      >
                        Agora não
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {vipList.length > 0 && onMakeVip && (
            <section className="space-y-1.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Seus VIPs ({vipList.length})</h3>
              <div className="flex flex-wrap gap-1.5">
                {vipList.map((email) => (
                  <span key={email} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-amber-400/10 border border-amber-400/30 text-amber-200">
                    ⭐ {email}
                    <button type="button" onClick={() => onMakeVip(email)} className="text-amber-300/70 hover:text-white" title="Tirar dos VIPs" aria-label={`Tirar ${email} dos VIPs`}>
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </section>
          )}

          {cleanup.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-300">
                  <FilledSparkles className="w-4 h-4" />
                  Sugestões de limpeza ({cleanup.length})
                </h3>
                {cleanup.length > 1 && (
                  <button
                    type="button"
                    disabled={checkedCleanup.length === 0}
                    onClick={() => onArchiveSenders(checkedCleanup)}
                    className={`${smallBtn} bg-teal-600/90 hover:bg-teal-500 text-white border-teal-500/40 disabled:opacity-40 disabled:cursor-default`}
                    title="Arquivar os e-mails de todos os remetentes marcados"
                  >
                    <FilledArchive className="w-3.5 h-3.5" />
                    Arquivar marcados ({checkedCleanup.length} {checkedCleanup.length === 1 ? 'remetente' : 'remetentes'})
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Remetentes que mandam vários e-mails que você não abre. Nada é feito sem a sua confirmação.
              </p>
              <ul className="space-y-2">
                {cleanup.map((s) => (
                  <CleanupCard
                    key={s.senderEmail}
                    s={s}
                    checked={!uncheckedCleanup.has(s.senderEmail)}
                    showCheckbox={cleanup.length > 1}
                    onToggleChecked={() =>
                      setUncheckedCleanup((prev) => {
                        const next = new Set(prev);
                        if (next.has(s.senderEmail)) next.delete(s.senderEmail);
                        else next.add(s.senderEmail);
                        return next;
                      })
                    }
                    folders={customFolders.filter((f) => f.accountId === (s.latest.accountId || defaultAccountId))}
                    onView={onViewSender}
                    onArchive={onArchiveSender}
                    onDelete={onDeleteSender}
                    onMarkRead={onMarkSenderRead}
                    onMove={onMoveSender}
                    onUnsubscribe={onUnsubscribeSender}
                    onRule={onRuleForSender}
                    onBlock={onBlockSender}
                    onSnooze={onSnoozeSender}
                    onKeep={onKeepSender}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
    </>
  );
};
