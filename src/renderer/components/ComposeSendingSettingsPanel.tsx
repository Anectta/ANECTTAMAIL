import React from 'react';
import { Clock, FileEdit, Send, UsersRound } from 'lucide-react';
import { AccountSettings, DraftSettings, SendingSettings } from '@/types/settings';
import { MASS_SEND_LIMITS, massSendConfig } from '../utils/massSend';
import { accountLimits, type SendUsageInfo } from '../utils/sendLimits';

interface ComposeSendingSettingsPanelProps {
  sending?: SendingSettings;
  drafts?: DraftSettings;
  accounts: AccountSettings[];
  activeAccount: AccountSettings;
  getSendUsage?: (accountId?: string) => SendUsageInfo | null;
  onChangeSending: (next: SendingSettings) => void;
  onChangeDrafts: (next: DraftSettings) => void;
}

export const ComposeSendingSettingsPanel: React.FC<ComposeSendingSettingsPanelProps> = ({
  sending,
  drafts,
  accounts,
  activeAccount,
  getSendUsage,
  onChangeSending,
  onChangeDrafts,
}) => {
  const mass = massSendConfig(sending);
  const setMass = (patch: Partial<SendingSettings>) =>
    onChangeSending({
      undoSendSeconds: sending?.undoSendSeconds ?? 8,
      ...sending,
      ...patch,
    });

  const numberInput =
    'w-16 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-center text-slate-200 font-mono';
  const raw = (v: number | undefined, fallback: number) =>
    v === undefined || Number.isNaN(v) ? fallback : v;
  const normalize = () =>
    setMass({
      massWarnThreshold: mass.warnThreshold,
      massBatchSize: mass.batchSize,
      massBatchIntervalSeconds: mass.intervalSeconds,
    });

  const accountList = (accounts && accounts.length > 0 ? accounts : [activeAccount]).filter(
    (acc) => acc?.email
  );

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-bold text-white mb-1 flex items-center space-x-2">
          <Send className="w-4 h-4 text-brand-400" />
          <span>Redação &amp; Envio</span>
        </h3>
        <p className="text-xs text-slate-400">
          Configure o tempo para desfazer envio, salvamento automático de rascunhos, envio em massa, limites por conta e correção ortográfica.
        </p>
      </div>

      {/* Card 1: Envio & Rascunhos */}
      <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
        <div className="text-xs font-bold text-slate-200 flex items-center space-x-2">
          <Clock className="w-3.5 h-3.5 text-brand-400" />
          <span>Envio &amp; Rascunhos</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
          <span>Tempo para desfazer o envio:</span>
          <input
            type="number"
            min={0}
            max={30}
            value={sending?.undoSendSeconds ?? 8}
            onChange={(e) =>
              onChangeSending({
                ...sending,
                undoSendSeconds: Math.min(30, Math.max(0, Number(e.target.value) || 0)),
              })
            }
            className="w-14 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-center text-slate-200 font-mono"
          />
          <span>segundos (0 = enviar imediatamente) · Enviar/Receber: F9</span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300 pt-1 border-t border-slate-800/70">
          <label className="flex items-center space-x-2 cursor-pointer">
            <FileEdit className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="checkbox"
              checked={drafts?.autoSaveEnabled ?? true}
              onChange={(e) =>
                onChangeDrafts({
                  autoSaveMinutes: drafts?.autoSaveMinutes ?? 3,
                  autoSaveEnabled: e.target.checked,
                })
              }
              className="rounded bg-slate-950 border-slate-700 text-brand-600 focus:ring-brand-500"
            />
            <span>Guardar rascunho da mensagem em edição a cada</span>
          </label>
          <input
            type="number"
            min={1}
            max={60}
            disabled={!(drafts?.autoSaveEnabled ?? true)}
            value={drafts?.autoSaveMinutes ?? 3}
            onChange={(e) =>
              onChangeDrafts({
                autoSaveEnabled: drafts?.autoSaveEnabled ?? true,
                autoSaveMinutes: Math.min(60, Math.max(1, Number(e.target.value) || 1)),
              })
            }
            className="w-14 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-center text-slate-200 font-mono disabled:opacity-50"
          />
          <span>minutos</span>
        </div>
      </div>

      {/* Card 2: Envio em massa & Lotes */}
      <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2.5">
        <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-200">
          <UsersRound className="w-3.5 h-3.5 text-sky-400" />
          <span>Envio em massa &amp; Lotes</span>
        </div>

        <label className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={mass.warnEnabled}
            onChange={(e) => setMass({ massWarnEnabled: e.target.checked })}
            className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700"
          />
          <span>Avisar antes de enviar para mais de</span>
          <input
            type="number"
            min={MASS_SEND_LIMITS.warnThreshold.min}
            max={MASS_SEND_LIMITS.warnThreshold.max}
            value={raw(sending?.massWarnThreshold, mass.warnThreshold)}
            onBlur={normalize}
            disabled={!mass.warnEnabled}
            onChange={(e) => setMass({ massWarnThreshold: Number(e.target.value) })}
            className={`${numberInput} disabled:opacity-50`}
          />
          <span>destinatários</span>
        </label>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
          <span>Ao enviar em lotes:</span>
          <input
            type="number"
            min={MASS_SEND_LIMITS.batchSize.min}
            max={MASS_SEND_LIMITS.batchSize.max}
            value={raw(sending?.massBatchSize, mass.batchSize)}
            onBlur={normalize}
            onChange={(e) => setMass({ massBatchSize: Number(e.target.value) })}
            className={numberInput}
          />
          <span>destinatários por lote, um lote a cada</span>
          <input
            type="number"
            min={MASS_SEND_LIMITS.intervalSeconds.min}
            max={MASS_SEND_LIMITS.intervalSeconds.max}
            value={raw(sending?.massBatchIntervalSeconds, mass.intervalSeconds)}
            onBlur={normalize}
            onChange={(e) => setMass({ massBatchIntervalSeconds: Number(e.target.value) })}
            className={numberInput}
          />
          <span>segundos</span>
        </div>

        <p className="text-[10px] text-slate-500 leading-snug">
          Os provedores limitam quantos destinatários uma mensagem pode ter e quantos e-mails a conta envia por dia.
          O aviso aparece antes do envio e deixa escolher enviar em lotes: cada lote é uma mensagem separada, que
          fica na Caixa de Saída até sair (excluir o lote cancela). Use CCO para ninguém ver os endereços dos outros.
        </p>
      </div>

      {/* Card 3: Limites de envio por conta */}
      <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2.5">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={sending?.limitsEnabled ?? true}
            onChange={(e) => setMass({ limitsEnabled: e.target.checked })}
            className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700"
          />
          <span>Respeitar o limite de envio de cada conta (os lotes que passarem do limite esperam a vez)</span>
        </label>

        {(sending?.limitsEnabled ?? true) && (
          <div className="space-y-1.5 pt-1">
            {accountList.map((acc) => {
              const lim = accountLimits(acc, sending);
              const usage = getSendUsage?.(acc.id);
              const override = sending?.accountLimits?.[acc.id] || {};
              const setLimit = (key: 'perDay' | 'perHour', val: string) => {
                const next = { ...override };
                if (val.trim() === '') delete next[key];
                else next[key] = Math.max(0, Math.round(Number(val) || 0));
                const all = { ...(sending?.accountLimits || {}) };
                if (Object.keys(next).length === 0) delete all[acc.id];
                else all[acc.id] = next;
                setMass({ accountLimits: all });
              };
              return (
                <div
                  key={acc.id}
                  className="rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-2 space-y-1"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-300">
                    <span className="font-semibold text-slate-200 truncate max-w-[220px]" title={acc.email}>
                      {(acc.accountName || '').trim() || acc.email}
                    </span>
                    <span className="text-slate-500">· {lim.providerLabel}</span>
                    {usage && (
                      <span className="text-slate-400">
                        · últimas 24 h: {usage.lastDay} destinatário{usage.lastDay === 1 ? '' : 's'}
                        {lim.perHour ? ` · última hora: ${usage.lastHour}` : ''}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                    <span>Por dia:</span>
                    <input
                      type="number"
                      min={1}
                      value={override.perDay ?? ''}
                      placeholder={String(accountLimits(acc).perDay)}
                      onChange={(e) => setLimit('perDay', e.target.value)}
                      className={`${numberInput} w-20`}
                      aria-label={`Limite por dia de ${acc.email}`}
                    />
                    <span>Por hora:</span>
                    <input
                      type="number"
                      min={0}
                      value={override.perHour ?? ''}
                      placeholder={accountLimits(acc).perHour ? String(accountLimits(acc).perHour) : 'sem'}
                      onChange={(e) => setLimit('perHour', e.target.value)}
                      className={`${numberInput} w-20`}
                      aria-label={`Limite por hora de ${acc.email}`}
                    />
                    <span className="text-slate-500">destinatários</span>
                    {lim.custom && (
                      <button
                        type="button"
                        onClick={() => {
                          setLimit('perDay', '');
                          setLimit('perHour', '');
                        }}
                        className="text-[10px] font-semibold text-brand-300 hover:underline"
                      >
                        Usar a sugestão
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 leading-snug">
                    {lim.note}{' '}
                    {usage?.includesServer
                      ? 'Conta IMAP: a contagem inclui o que saiu pelo webmail, celular ou outro computador (pasta Enviados do servidor).'
                      : 'Conta POP3: a contagem só inclui o que foi enviado por este app, neste computador.'}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
