import React, { useState } from 'react';
import { Archive, CheckCircle2, FileArchive, FolderOpen, Loader2, Mail, AlertCircle, Info } from 'lucide-react';
import type { AccountSettings } from '@/types/settings';
import type { MailImportMode } from '../../types/electron';
import { soundService } from '@/services/soundService';

interface MailImportStepProps {
  account: AccountSettings;
  /** Abre a escolha do arquivo e inicia a importação em segundo plano (responde assim que ela começa). */
  startImport: (mode: MailImportMode) => Promise<{ started: boolean; canceled?: boolean; error?: string }>;
  /** Assistente: conclui (conecta a conta e libera o app) — ao iniciar a importação ou em "Começar do zero". */
  onFinish?: () => void;
  /** 'wizard' = etapa final do assistente de conta; 'panel' = Configurações → Backup. */
  variant?: 'wizard' | 'panel';
  /** Já há uma importação em andamento para esta conta. */
  busy?: boolean;
}

const OPTIONS: Array<{ mode: MailImportMode; title: string; detail: string; icon: React.ReactNode }> = [
  {
    mode: 'pst',
    title: 'Arquivo do Outlook (.pst)',
    detail: 'Pastas, anexos e lido/não lido são mantidos.',
    icon: <FileArchive className="w-4 h-4 text-blue-600" />,
  },
  {
    mode: 'mbox',
    title: 'Arquivo .mbox',
    detail: 'Thunderbird, Apple Mail e outros programas.',
    icon: <Archive className="w-4 h-4 text-indigo-600" />,
  },
  {
    mode: 'folder',
    title: 'Pasta de e-mails',
    detail: 'Pasta de perfil do Thunderbird ou pasta com arquivos .mbox/.eml.',
    icon: <FolderOpen className="w-4 h-4 text-amber-600" />,
  },
  {
    mode: 'eml',
    title: 'Mensagens .eml',
    detail: 'Selecione um ou vários arquivos .eml.',
    icon: <Mail className="w-4 h-4 text-emerald-600" />,
  },
];

export const MailImportStep: React.FC<MailImportStepProps> = ({ account, startImport, onFinish, variant = 'wizard', busy = false }) => {
  const isPop3 = (account.incomingServer?.protocol || 'imap').toLowerCase() === 'pop3';
  const [starting, setStarting] = useState<MailImportMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const wizard = variant === 'wizard';

  const runImport = async (mode: MailImportMode) => {
    if (starting || busy) return;
    soundService.play('click');
    setStarting(mode);
    setError(null);
    try {
      const res = await startImport(mode);
      if (res.canceled) return;
      if (!res.started) {
        setError(res.error || 'Não foi possível iniciar a importação.');
        soundService.play('error');
        return;
      }
      soundService.play('pop');
      // Assistente: a conta é conectada e o app liberado na hora; a importação segue em segundo plano
      if (wizard) onFinish?.();
      else setStarted(true);
    } catch (err: any) {
      setError(err?.message || 'Não foi possível iniciar a importação.');
      soundService.play('error');
    } finally {
      setStarting(null);
    }
  };

  // Visual claro (assistente) ou escuro/tema (Configurações)
  const t = wizard
    ? {
        card: 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/40',
        title: 'text-slate-900',
        detail: 'text-slate-500',
        infoPop3: 'bg-amber-50 border-amber-200 text-amber-900',
        infoImap: 'bg-slate-50 border-slate-200 text-slate-700',
        note: 'text-slate-500',
        progress: 'bg-blue-50 border-blue-200 text-blue-900',
        error: 'bg-rose-50 border-rose-200 text-rose-800',
        ok: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      }
    : {
        card: 'border-slate-800 bg-slate-950/80 hover:bg-slate-800/80 hover:border-sky-500/40',
        title: 'text-slate-100',
        detail: 'text-slate-400',
        infoPop3: 'bg-amber-500/10 border-amber-500/30 text-amber-200',
        infoImap: 'bg-slate-950/60 border-slate-800 text-slate-300',
        note: 'text-slate-400',
        progress: 'bg-sky-500/10 border-sky-500/30 text-sky-200',
        error: 'bg-rose-500/10 border-rose-500/30 text-rose-200',
        ok: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200',
      };

  return (
    <div className={wizard ? 'animate-in fade-in slide-in-from-right-4 duration-150' : ''}>
      {wizard && (
        <div className="text-center mb-4">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold mb-2">
            <CheckCircle2 className="w-3.5 h-3.5" /> Conta {account.email} verificada
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Já tem e-mails desta conta em outro programa?
          </h1>
        </div>
      )}

      <div
        className={`mb-3 p-2.5 rounded-xl text-[11px] flex items-start gap-2 border ${
          isPop3 ? t.infoPop3 : t.infoImap
        }`}
      >
        <Info className={`w-4 h-4 shrink-0 mt-0.5 ${isPop3 ? 'text-amber-600' : 'text-slate-500'}`} />
        <span>
          {isPop3
            ? 'Contas POP3 normalmente apagam os e-mails do servidor depois de baixados: o histórico antigo costuma estar só no arquivo do programa anterior (Outlook, Thunderbird...). Traga-o agora para não perder nada. Mensagens que ainda estiverem no servidor não serão duplicadas.'
            : 'Nesta conta IMAP os e-mails ficam no servidor e aparecem sozinhos. Importe apenas se tiver pastas antigas guardadas no computador — o que já existir no servidor não será duplicado.'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {OPTIONS.map((opt) => (
          <button
            key={opt.mode}
            type="button"
            disabled={Boolean(starting) || busy}
            onClick={() => void runImport(opt.mode)}
            className={`text-left p-2.5 rounded-xl border ${t.card} disabled:opacity-60 transition-all cursor-pointer disabled:cursor-not-allowed`}
          >
            <div className="flex items-center gap-2">
              {starting === opt.mode ? <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> : opt.icon}
              <span className={`text-xs font-bold ${t.title}`}>{opt.title}</span>
            </div>
            <span className={`block text-[10.5px] ${t.detail} mt-0.5`}>{opt.detail}</span>
          </button>
        ))}
      </div>

      <p className={`mt-2 text-[10.5px] ${t.note}`}>
        A importação roda em segundo plano: você já pode usar o e-mail enquanto ela acontece, e os e-mails vão
        aparecendo na conta. Só o recebimento desta conta espera ela terminar (para não duplicar nada).
      </p>

      {busy && !started && (
        <div className={`mt-3 p-2.5 rounded-xl border text-[11px] flex items-center gap-2 ${t.progress}`}>
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>
            Importação em andamento para {account.email}. Acompanhe no topo da lista de e-mails; para importar outro
            arquivo, espere terminar ou cancele por lá.
          </span>
        </div>
      )}

      {started && (
        <div className={`mt-3 p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${t.ok}`}>
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>
            Importação iniciada para {account.email}. Acompanhe no topo da lista de e-mails — você já pode fechar as
            Configurações.
          </span>
        </div>
      )}

      {error && (
        <div className={`mt-3 p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${t.error}`}>
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {wizard && (
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            disabled={Boolean(starting)}
            onClick={() => {
              soundService.play('click');
              onFinish?.();
            }}
            className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl shadow-sm transition-all disabled:opacity-60 cursor-pointer text-xs sm:text-sm"
          >
            Começar do zero
          </button>
        </div>
      )}
    </div>
  );
};
