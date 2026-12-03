import React from 'react';
import { X } from 'lucide-react';
import {
  FilledBellRing,
  FilledCalendarClock,
  FilledCheckCircle,
  FilledMessageQuestion,
  FilledNewspaper,
  FilledReceipt,
  FilledStar,
} from './ActionIcons';
import { NotifierMascot } from './NotifierMascot';
import { useDraggableDialog } from '../hooks/useDraggableDialog';
import type { EmailItem } from '@/types/email';
import type { DailyDigest } from '../utils/astroDaily';
import {
  ALL_ACCOUNTS,
  AstroAccountFilter,
  AstroAccountTag,
  astroAccountOf,
  countByAccount,
  useAstroAccountFilter,
  type AstroAccount,
} from './AstroAccountFilter';

/** Quantos itens cada lista mostra. */
const VISIBLE_ITEMS = 8;

interface Props {
  digest: DailyDigest;
  /** E-mails aguardando sua resposta (pendências do Astro). */
  needsReply: EmailItem[];
  /** E-mails enviados sem resposta. */
  awaitingAnswer: EmailItem[];
  /** Contas de e-mail: com mais de uma, cada item mostra a conta e aparece o filtro por conta. */
  accounts?: AstroAccount[];
  /** Conta dos e-mails antigos que não têm conta gravada. */
  defaultAccountId?: string;
  onClose: () => void;
  onOpenEmail: (email: EmailItem) => void;
  onOpenPending: () => void;
}

const greeting = (d = new Date()) => {
  const h = d.getHours();
  return h < 12 ? 'Bom dia!' : h < 18 ? 'Boa tarde!' : 'Boa noite!';
};

/** Resumo do dia do Astro: o que precisa de atenção hoje. */
export const AstroDailyPanel: React.FC<Props> = ({
  digest,
  needsReply: allNeedsReply,
  awaitingAnswer: allAwaitingAnswer,
  accounts = [],
  defaultAccountId = '',
  onClose,
  onOpenEmail,
  onOpenPending,
}) => {
  const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
  const { dialogRef, position, isDragging, headerProps, getBackdropProps } = useDraggableDialog({
    defaultWidth: 576,
    initialTop: 56,
  });

  // Filtro por conta (o mesmo do painel de pendências)
  const multiAccount = accounts.length > 1;
  const accountsById = new Map(accounts.map((a) => [a.id, a]));
  const [accountFilter, setAccountFilter] = useAstroAccountFilter(accounts);
  const belongsToActiveAccount = (e: EmailItem) =>
    accounts.length === 0 || accountsById.has(astroAccountOf(e, defaultAccountId));
  const inFilter = (e: EmailItem) =>
    belongsToActiveAccount(e) &&
    (!multiAccount || accountFilter === ALL_ACCOUNTS || astroAccountOf(e, defaultAccountId) === accountFilter);
  const needsReply = allNeedsReply.filter(inFilter).length;
  const awaitingAnswer = allAwaitingAnswer.filter(inFilter).length;
  const payments = digest.payments.filter((p) => inFilter(p.email));
  const meetings = digest.meetings.filter((m) => inFilter(m.email));
  const vipUnread = digest.vipUnread.filter(inFilter);
  const newsletters =
    accounts.length === 0
      ? digest.newslettersUnread
      : !multiAccount || accountFilter === ALL_ACCOUNTS
        ? accounts.reduce((sum, a) => sum + (digest.newslettersByAccount[a.id] || 0), 0) +
          (accountsById.has(defaultAccountId) ? digest.newslettersByAccount[''] || 0 : 0)
        : (digest.newslettersByAccount[accountFilter] || 0) +
          (accountFilter === defaultAccountId ? digest.newslettersByAccount[''] || 0 : 0);
  // Contagem do filtro: só o que pede ação (as newsletters ficam de fora) e só de contas ativas
  const accountCounts = countByAccount(
    [
      ...allNeedsReply,
      ...allAwaitingAnswer,
      ...digest.payments.map((p) => p.email),
      ...digest.meetings.map((m) => m.email),
      ...digest.vipUnread,
    ].filter(belongsToActiveAccount),
    defaultAccountId
  );
  const showTag = multiAccount && accountFilter === ALL_ACCOUNTS;

  const counters = [
    { icon: FilledMessageQuestion, label: 'Aguardam sua resposta', value: needsReply, color: 'text-sky-400' },
    { icon: FilledBellRing, label: 'Enviados sem resposta', value: awaitingAnswer, color: 'text-amber-400' },
    { icon: FilledStar, label: 'VIPs não lidos', value: vipUnread.length, color: 'text-amber-400' },
    { icon: FilledNewspaper, label: 'Newsletters não lidas', value: newsletters, color: 'text-slate-400' },
  ];
  const nothing = needsReply + awaitingAnswer + vipUnread.length + payments.length + meetings.length === 0;

  const moreNote = (count: number) =>
    count > VISIBLE_ITEMS ? (
      <p className="text-[11px] text-slate-500 text-center">
        Mostrando {VISIBLE_ITEMS} de {count}.
      </p>
    ) : null;

  const row = (e: EmailItem, left: React.ReactNode, right?: React.ReactNode, tone = 'border-slate-800') => (
    <li key={e.id}>
      <button
        type="button"
        onClick={() => onOpenEmail(e)}
        className={`w-full text-left p-2.5 rounded-xl bg-slate-900/70 hover:bg-slate-800 border ${tone} flex items-center gap-2`}
      >
        <span className="min-w-0 flex-1">
          {left}
          {showTag && <AstroAccountTag account={accountsById.get(astroAccountOf(e, defaultAccountId))} className="mt-0.5" />}
        </span>
        {right}
      </button>
    </li>
  );

  return (
    <>
      {isDragging && (
        <div
          className="fixed inset-0 z-[9999] cursor-grabbing select-none"
          aria-hidden="true"
        />
      )}
      <div className="fixed inset-0 z-[70]" style={{ backgroundColor: 'rgba(2, 6, 23, 0.55)' }} {...getBackdropProps(onClose)}>
        <div
          ref={dialogRef}
          style={{ left: position.x, top: position.y }}
          className={`assistant-card fixed w-[min(36rem,calc(100vw-2rem))] max-h-[82vh] flex flex-col rounded-2xl bg-slate-950 border border-sky-500/30 shadow-2xl ${isDragging ? 'select-none' : ''}`}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label="Resumo do dia do Astro"
        >
          <header
            {...headerProps}
            title="Arraste para mover (duplo clique para centralizar)"
            className={`flex items-center gap-3 px-4 pt-3 pb-2 border-b border-slate-800 select-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            <div className="-my-1 shrink-0">
              <NotifierMascot size={52} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-extrabold text-sky-200">{greeting()} Aqui está o seu dia.</p>
              <p className="text-[11px] text-slate-400 first-letter:uppercase">Astro · Resumo do dia · {today}</p>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer" aria-label="Fechar">
              <X className="w-4 h-4" />
            </button>
          </header>

        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
          {multiAccount && accountCounts.size > 0 && (
            <AstroAccountFilter accounts={accounts} counts={accountCounts} value={accountFilter} onChange={setAccountFilter} />
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {counters.map((c) => (
              <div key={c.label} className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <c.icon className={`w-[18px] h-[18px] ${c.color}`} />
                <p className="text-lg font-extrabold text-white leading-tight mt-1">{c.value}</p>
                <p className="text-[10px] text-slate-400 leading-tight">{c.label}</p>
              </div>
            ))}
          </div>

          {nothing && (
            <div className="text-center py-6 text-slate-400">
              <FilledCheckCircle className="w-8 h-8 mx-auto text-emerald-400 mb-2" />
              <p className="text-sm font-semibold text-slate-200">Nada urgente hoje.</p>
              <p className="text-xs mt-1">Sem pagamentos próximos, reuniões ou respostas pendentes.</p>
            </div>
          )}

          {payments.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                <FilledReceipt className="w-4 h-4" /> Pagamentos e prazos ({payments.length})
              </h3>
              <ul className="space-y-1.5">
                {payments.slice(0, VISIBLE_ITEMS).map((p) =>
                  row(
                    p.email,
                    <>
                      <span className="block text-xs font-semibold text-slate-100 truncate">
                        {p.overdue ? 'Venceu' : 'Vence'} {p.label}
                        {p.amount ? ` · ${p.amount}` : ''}
                      </span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        {p.email.sender || p.email.senderEmail} — {p.email.subject}
                      </span>
                    </>,
                    p.overdue ? (
                      <span className="astro-overdue-pill text-[10px] font-bold px-2 py-0.5 rounded shrink-0">vencido</span>
                    ) : undefined,
                    'border-slate-800'
                  )
                )}
              </ul>
              {moreNote(payments.length)}
            </section>
          )}

          {meetings.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                <FilledCalendarClock className="w-4 h-4" /> Reuniões hoje e amanhã ({meetings.length})
              </h3>
              <ul className="space-y-1.5">
                {meetings.slice(0, VISIBLE_ITEMS).map((m) =>
                  row(
                    m.email,
                    <>
                      <span className="block text-xs font-semibold text-slate-100 truncate">{m.label}</span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        {m.email.sender || m.email.senderEmail} — {m.email.subject}
                      </span>
                    </>
                  )
                )}
              </ul>
              {moreNote(meetings.length)}
            </section>
          )}

          {vipUnread.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <FilledStar className="w-4 h-4" /> VIPs não lidos ({vipUnread.length})
              </h3>
              <ul className="space-y-1.5">
                {vipUnread.slice(0, VISIBLE_ITEMS).map((e) =>
                  row(
                    e,
                    <>
                      <span className="block text-xs font-semibold text-slate-100 truncate">⭐ {e.sender || e.senderEmail}</span>
                      <span className="block text-[11px] text-slate-500 truncate">{e.subject}</span>
                    </>
                  )
                )}
              </ul>
              {moreNote(vipUnread.length)}
            </section>
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 px-4 py-3 border-t border-slate-800">
          <span className="text-[10px] text-slate-500">Calculado no seu computador. Aparece uma vez por dia.</span>
          <div className="flex gap-2">
            {needsReply + awaitingAnswer > 0 && (
              <button type="button" onClick={onOpenPending} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white">
                Ver pendências
              </button>
            )}
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white">
              Fechar
            </button>
          </div>
        </footer>
      </div>
    </div>
    </>
  );
};
