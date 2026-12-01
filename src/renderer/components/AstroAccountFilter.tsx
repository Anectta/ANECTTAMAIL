import React, { useEffect, useState } from 'react';
import type { EmailItem } from '@/types/email';

/** Conta de e-mail como aparece nos painéis do Astro (pendências e Resumo do dia). */
export interface AstroAccount {
  id: string;
  label: string;
  color?: string;
}

export const ALL_ACCOUNTS = 'all';
const FILTER_KEY = 'anectta_astro_account_filter_v1';

/** Conta do e-mail (e-mails antigos sem conta contam como da conta padrão). */
export const astroAccountOf = (e: EmailItem, defaultAccountId: string) => e.accountId || defaultAccountId;

/** Quantos itens há em cada conta. */
export function countByAccount(emails: EmailItem[], defaultAccountId: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of emails) {
    const id = astroAccountOf(e, defaultAccountId);
    out.set(id, (out.get(id) || 0) + 1);
  }
  return out;
}

/**
 * Conta escolhida no filtro, a mesma nas duas telas do Astro e lembrada entre aberturas.
 * Se a conta escolhida não existir mais, volta para "Todas".
 */
export function useAstroAccountFilter(accounts: AstroAccount[]): [string, (id: string) => void] {
  const [value, setValue] = useState<string>(() => {
    try {
      return localStorage.getItem(FILTER_KEY) || ALL_ACCOUNTS;
    } catch {
      return ALL_ACCOUNTS;
    }
  });
  const valid = value === ALL_ACCOUNTS || accounts.some((a) => a.id === value) ? value : ALL_ACCOUNTS;
  useEffect(() => {
    try {
      localStorage.setItem(FILTER_KEY, valid);
    } catch {
      // sem armazenamento: só não lembra a escolha
    }
  }, [valid]);
  return [valid, setValue];
}

/** Bolinha na cor da conta + nome (só quando há mais de uma conta). */
export const AstroAccountTag: React.FC<{ account?: AstroAccount; className?: string }> = ({ account, className = '' }) =>
  account ? (
    <span className={`inline-flex items-center gap-1 min-w-0 max-w-[190px] text-[10px] text-slate-400 ${className}`} title={account.label}>
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: account.color || '#64748b' }} aria-hidden="true" />
      <span className="truncate">{account.label}</span>
    </span>
  ) : null;

/**
 * Filtro por conta no topo dos painéis do Astro: "Todas" e cada conta que tem itens
 * (a conta escolhida aparece mesmo sem itens, para a pessoa poder voltar).
 */
export const AstroAccountFilter: React.FC<{
  accounts: AstroAccount[];
  counts: Map<string, number>;
  value: string;
  onChange: (id: string) => void;
}> = ({ accounts, counts, value, onChange }) => {
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const shown = accounts.filter((a) => (counts.get(a.id) || 0) > 0 || a.id === value);
  const chip = (active: boolean) =>
    `inline-flex items-center gap-1.5 max-w-[220px] px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
      active
        ? 'bg-sky-500/20 text-sky-100 border-sky-400/50'
        : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white'
    }`;
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Filtrar por conta">
      <button type="button" role="radio" aria-checked={value === ALL_ACCOUNTS} onClick={() => onChange(ALL_ACCOUNTS)} className={chip(value === ALL_ACCOUNTS)}>
        Todas as contas ({total})
      </button>
      {shown.map((a) => (
        <button
          key={a.id}
          type="button"
          role="radio"
          aria-checked={value === a.id}
          onClick={() => onChange(a.id)}
          className={chip(value === a.id)}
          title={a.label}
        >
          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: a.color || '#64748b' }} aria-hidden="true" />
          <span className="truncate">{a.label}</span>
          <span className="shrink-0 opacity-80">({counts.get(a.id) || 0})</span>
        </button>
      ))}
    </div>
  );
};
