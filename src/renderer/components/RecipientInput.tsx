import React, { useMemo, useRef, useState } from 'react';
import { UsersRound } from 'lucide-react';
import type { CorporateContact } from './ContactsView';
import { SenderAvatar } from './SenderAvatar';
import {
  addAddressesToField,
  addressesIn,
  searchRecipientSuggestions,
  splitRecipientTokens,
  tokenRangeAt,
  type ContactGroup,
} from '../utils/contactGroups';

export interface GroupInsertInfo {
  name: string;
  added: number;
  skipped: number;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  contacts: CorporateContact[];
  groups: ContactGroup[];
  /** Os outros campos da mensagem (Para/Cc/CCO): ninguém entra repetido. */
  otherValues: string[];
  /** Depois de incluir um grupo (quantos entraram e quantos já estavam na mensagem). */
  onGroupInserted?: (info: GroupInsertInfo) => void;
  ariaLabel?: string;
  className?: string;
}

type Item =
  | { kind: 'group'; group: ContactGroup; emails: string[] }
  | { kind: 'contact'; contact: CorporateContact };

/**
 * Campo de destinatários com sugestões: ao digitar, mostra grupos e contatos.
 * Escolher um grupo inclui todos os endereços dele (sem repetir quem já está na mensagem).
 * Teclado: ↑/↓ escolhem, Enter ou Tab incluem, Esc fecha.
 */
export const RecipientInput: React.FC<Props> = ({
  value,
  onChange,
  placeholder,
  contacts,
  groups,
  otherValues,
  onGroupInserted,
  ariaLabel,
  className = '',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [caret, setCaret] = useState(0);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const range = tokenRangeAt(value, caret);
  const otherKey = otherValues.join('\n');
  const items = useMemo<Item[]>(() => {
    if (!open || !range.text) return [];
    const exclude = addressesIn(value, ...otherValues);
    const s = searchRecipientSuggestions(range.text, contacts, groups, exclude);
    return [
      ...s.groups.map((g) => ({ kind: 'group' as const, group: g.group, emails: g.emails })),
      ...s.contacts.map((c) => ({ kind: 'contact' as const, contact: c })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, range.text, value, otherKey, contacts, groups]);
  const listOpen = open && items.length > 0;
  const activeIndex = Math.min(active, Math.max(0, items.length - 1));

  const syncCaret = () => setCaret(inputRef.current?.selectionStart ?? value.length);

  const choose = (item: Item) => {
    // Tira o trecho digitado e inclui o(s) endereço(s) escolhido(s), sem repetir ninguém
    const base = splitRecipientTokens(value.slice(0, range.start) + value.slice(range.end)).join(', ');
    const addresses = item.kind === 'group' ? item.emails : [item.contact.email];
    const r = addAddressesToField(base, addresses, otherValues);
    const next = r.value ? `${r.value}, ` : '';
    onChange(next);
    setOpen(false);
    setActive(0);
    if (item.kind === 'group') onGroupInserted?.({ name: item.group.name, added: r.added, skipped: r.skipped });
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.length, next.length);
      setCaret(next.length);
    });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!listOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((activeIndex + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((activeIndex - 1 + items.length) % items.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      choose(items[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div className="relative flex-1 min-w-0">
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setCaret(e.target.selectionStart ?? e.target.value.length);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') syncCaret();
        }}
        onClick={syncCaret}
        onFocus={syncCaret}
        onBlur={() => setOpen(false)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={listOpen}
        autoComplete="off"
        spellCheck={false}
        className={className}
      />
      {listOpen && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-[60] max-h-72 overflow-y-auto custom-scroll rounded-xl border border-slate-700 bg-slate-900 shadow-2xl py-1 text-xs"
        >
          {items.map((item, i) => {
            const isActive = i === activeIndex;
            const base = `w-full flex items-center gap-2.5 px-3 py-1.5 text-left cursor-pointer ${isActive ? 'bg-slate-800' : 'hover:bg-slate-800/70'}`;
            return (
              <li key={item.kind === 'group' ? `g-${item.group.id}` : `c-${item.contact.id || item.contact.email}`} role="option" aria-selected={isActive}>
                <button
                  type="button"
                  className={base}
                  // mousedown: escolhe antes de o campo perder o foco
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(item);
                  }}
                  onMouseEnter={() => setActive(i)}
                >
                  {item.kind === 'group' ? (
                    <>
                      <span className="w-6 h-6 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
                        <UsersRound className="w-3.5 h-3.5 text-emerald-300" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-100 truncate">{item.group.name}</span>
                        <span className="block text-[10.5px] text-emerald-300/90">
                          Grupo · {item.emails.length} {item.emails.length === 1 ? 'endereço' : 'endereços'}
                        </span>
                      </span>
                    </>
                  ) : (
                    <>
                      <SenderAvatar name={item.contact.name} email={item.contact.email} avatar={item.contact.avatar} size={24} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-100 truncate">{item.contact.name || item.contact.email}</span>
                        <span className="block font-mono text-[10.5px] text-slate-400 truncate">{item.contact.email}</span>
                      </span>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
