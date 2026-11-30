import { useCallback, useEffect, useRef, useState } from 'react';
import type { AccountSettings } from '@/types/settings';
import type { MailImportBatch, MailImportMode, MailImportProgress, MailImportResult } from '../../types/electron';

/**
 * Importação de e-mails (.pst/.mbox/.eml/pasta) em SEGUNDO PLANO.
 *
 * O usuário escolhe o arquivo e já pode usar o app: a importação continua no processo principal,
 * cada lote gravado entra na conta na hora (onBatch) e o fim é avisado (onDone).
 * Enquanto uma conta importa, o recebimento DELA espera (`importingAccountIdsRef`): assim a
 * importação termina antes da primeira sincronização, como antes, e a conciliação por
 * Message-ID (importReconcile) não deixa duplicados. As outras contas e o envio seguem normais.
 */

export interface MailImportJob {
  jobId: string;
  accountId: string;
  accountEmail: string;
  mode: MailImportMode;
  /** Arquivo(s) escolhido(s), para mostrar no aviso. */
  label: string;
  progress: MailImportProgress | null;
  cancelling: boolean;
}

export interface StartImportOutcome {
  started: boolean;
  canceled?: boolean;
  error?: string;
}

interface Options {
  /** Contas com importação em andamento (o App consulta na sincronização). */
  importingAccountIdsRef: React.MutableRefObject<Set<string>>;
  /** Message-IDs que a conta já tem (não importar de novo). */
  getKnownMessageIds: (accountId: string) => string[];
  onBatch: (job: MailImportJob, batch: MailImportBatch) => void;
  onDone: (job: MailImportJob, result: MailImportResult) => void;
}

/** Intervalo mínimo entre atualizações do aviso de andamento na tela. */
const PROGRESS_UI_MS = 400;

export function useBackgroundMailImport(opts: Options) {
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const jobsRef = useRef(new Map<string, MailImportJob>());
  const [jobs, setJobs] = useState<MailImportJob[]>([]);
  const lastPublishRef = useRef(0);

  const publish = useCallback(() => {
    lastPublishRef.current = Date.now();
    setJobs(Array.from(jobsRef.current.values()));
  }, []);

  const refreshAccounts = useCallback(() => {
    optsRef.current.importingAccountIdsRef.current = new Set(Array.from(jobsRef.current.values()).map((j) => j.accountId));
  }, []);

  useEffect(() => {
    const api = window.electronAPI;
    const offProgress = api?.onMailImportProgress?.((p) => {
      const job = p.jobId ? jobsRef.current.get(p.jobId) : undefined;
      if (!job) return;
      jobsRef.current.set(job.jobId, { ...job, progress: p });
      if (Date.now() - lastPublishRef.current >= PROGRESS_UI_MS) publish();
    });
    const offBatch = api?.onMailImportBatch?.((b) => {
      const job = jobsRef.current.get(b.jobId);
      if (job) optsRef.current.onBatch(job, b);
    });
    const offDone = api?.onMailImportDone?.((d) => {
      const job = jobsRef.current.get(d.jobId);
      if (!job) return;
      jobsRef.current.delete(d.jobId);
      refreshAccounts();
      publish();
      optsRef.current.onDone(job, d.result);
    });
    return () => {
      offProgress?.();
      offBatch?.();
      offDone?.();
    };
  }, [publish, refreshAccounts]);

  /** Abre a escolha do arquivo e inicia a importação (responde assim que ela começa). */
  const start = useCallback(
    async (account: AccountSettings, mode: MailImportMode): Promise<StartImportOutcome> => {
      const api = window.electronAPI;
      if (!api?.pickMailImportFiles || !api?.startMailImport) {
        return { started: false, error: 'A importação está disponível apenas no aplicativo para computador.' };
      }
      if (optsRef.current.importingAccountIdsRef.current.has(account.id)) {
        return { started: false, error: 'Já há uma importação em andamento para esta conta.' };
      }
      const pick = await api.pickMailImportFiles(mode);
      if (pick.canceled || !pick.token) return { started: false, canceled: true, error: pick.error };

      const names = pick.names || [];
      const job: MailImportJob = {
        jobId: `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        accountId: account.id,
        accountEmail: account.email,
        mode,
        label: names.length > 1 ? `${names[0]} e mais ${names.length - 1}` : names[0] || '',
        progress: null,
        cancelling: false,
      };
      // Registra ANTES de iniciar: a sincronização desta conta já passa a esperar
      jobsRef.current.set(job.jobId, job);
      refreshAccounts();
      publish();
      try {
        const res = await api.startMailImport({
          jobId: job.jobId,
          token: pick.token,
          accountId: account.id,
          accountEmail: account.email,
          knownMessageIds: optsRef.current.getKnownMessageIds(account.id),
        });
        if (!res?.started) throw new Error(res?.error || 'Não foi possível iniciar a importação.');
        return { started: true };
      } catch (err: any) {
        jobsRef.current.delete(job.jobId);
        refreshAccounts();
        publish();
        return { started: false, error: err?.message || 'Não foi possível iniciar a importação.' };
      }
    },
    [publish, refreshAccounts]
  );

  /** Interrompe a importação (o que já entrou fica na conta). */
  const cancel = useCallback(
    (jobId: string) => {
      const job = jobsRef.current.get(jobId);
      if (!job || job.cancelling) return;
      jobsRef.current.set(jobId, { ...job, cancelling: true });
      publish();
      void window.electronAPI?.cancelMailImport?.(jobId);
    },
    [publish]
  );

  const isImporting = useCallback((accountId: string) => optsRef.current.importingAccountIdsRef.current.has(accountId), []);

  return { jobs, start, cancel, isImporting };
}
