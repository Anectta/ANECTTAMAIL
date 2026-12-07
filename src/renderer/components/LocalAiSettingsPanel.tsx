import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  HardDrive,
  Loader2,
  Play,
  PowerOff,
  Trash2,
  X,
} from 'lucide-react';
import type { LocalAiSettings } from '@/types/settings';
import type { LocalAiDownloadProgress, LocalAiStatus } from '../../types/electron';

interface LocalAiSettingsPanelProps {
  localAi: LocalAiSettings;
  onChangeLocalAi: (next: LocalAiSettings) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 ** 2);
  return `${mb.toFixed(1)} MB`;
}

export const LocalAiSettingsPanel: React.FC<LocalAiSettingsPanelProps> = ({
  localAi,
  onChangeLocalAi,
}) => {
  const [status, setStatus] = useState<LocalAiStatus | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<LocalAiDownloadProgress | null>(null);
  const [busyAction, setBusyAction] = useState<'download' | 'test' | 'uninstall' | 'unload' | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [confirmLowRam, setConfirmLowRam] = useState(false);

  const refreshStatus = useCallback(async () => {
    try {
      if (!window.electronAPI?.localAiStatus) return;
      const st = await window.electronAPI.localAiStatus();
      setStatus(st);
    } catch {
      // ignora
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    const off = window.electronAPI?.onLocalAiDownloadProgress?.((p) => {
      setDownloadProgress(p);
      if (p.stage === 'done' || p.stage === 'error' || p.stage === 'cancelled') {
        void refreshStatus();
      }
    });
    return () => off?.();
  }, [refreshStatus]);

  const handleStartDownload = async () => {
    if (!window.electronAPI?.localAiDownload) return;
    if (status?.hardware && !status.hardware.recommended && !confirmLowRam) {
      setConfirmLowRam(true);
      return;
    }
    setConfirmLowRam(false);
    setFeedback(null);
    setBusyAction('download');
    try {
      const res = await window.electronAPI.localAiDownload({ gpuMode: localAi.gpuMode });
      if (res.success) {
        onChangeLocalAi({ ...localAi, enabled: true });
        setFeedback({
          ok: true,
          text: 'Qwen 3 (1.7B) instalado e verificado via SHA-256. A IA Local foi ativada.',
        });
      } else if (res.cancelled) {
        setFeedback({ ok: false, text: 'Download pausado/cancelado. Você pode retomar quando quiser.' });
      } else {
        setFeedback({ ok: false, text: res.error || 'Falha ao instalar a IA Local.' });
      }
      await refreshStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelDownload = async () => {
    await window.electronAPI?.localAiCancelDownload?.();
  };

  const handleQuickTest = async () => {
    if (!window.electronAPI?.localAiTest) return;
    setFeedback(null);
    setBusyAction('test');
    try {
      const res = await window.electronAPI.localAiTest({
        cpuProfile: localAi.cpuProfile,
        gpuMode: localAi.gpuMode,
        contextSize: localAi.contextSize,
      });
      if (res.success && res.text) {
        const secs = res.durationMs ? ` em ${(res.durationMs / 1000).toFixed(1)}s` : '';
        const backend = res.backend ? ` (${res.backend.toUpperCase()})` : '';
        setFeedback({
          ok: true,
          text: `Resposta${secs}${backend}: "${res.text}"`,
        });
      } else {
        setFeedback({ ok: false, text: res.error || 'Não foi possível testar a IA Local.' });
      }
      await refreshStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnload = async () => {
    setBusyAction('unload');
    try {
      await window.electronAPI?.localAiUnload?.();
      setFeedback({ ok: true, text: 'Modelo descarregado da memória RAM (0 MB em uso).' });
      await refreshStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const handleUninstall = async () => {
    if (!window.electronAPI?.localAiUninstall) return;
    setBusyAction('uninstall');
    setFeedback(null);
    try {
      const res = await window.electronAPI.localAiUninstall();
      if (res.success) {
        onChangeLocalAi({ ...localAi, enabled: false });
        setDownloadProgress(null);
        setFeedback({ ok: true, text: 'Arquivos da IA Local removidos e espaço liberado.' });
      } else {
        setFeedback({ ok: false, text: res.error || 'Falha ao remover arquivos.' });
      }
      await refreshStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const toggleSwitch = (key: keyof LocalAiSettings) => {
    const isOn = key === 'enabled' ? Boolean(localAi[key]) : Boolean(localAi[key] ?? true);
    return (
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        onClick={() => onChangeLocalAi({ ...localAi, [key]: !isOn })}
        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ${
          isOn ? 'bg-brand-500' : 'bg-slate-700'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition duration-200 ${
            isOn ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </button>
    );
  };

  const installed = Boolean(status?.installed);
  const hw = status?.hardware;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-bold text-white mb-1 flex items-center gap-2">
          <Cpu className="w-4 h-4 text-brand-400" />
          <span>IA Local (Offline — Qwen 3 1.7B)</span>
        </h3>
        <p className="text-xs text-slate-400">
          Processamento 100% no seu computador, sem servidor próprio e sem enviar e-mails para a nuvem.
          O Assistente Astro continua funcionando normalmente mesmo se a IA Local estiver desligada.
        </p>
      </div>

      {/* 1. Status e Instalação */}
      <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white flex items-center gap-2">
              <span>Status:</span>
              {busyAction === 'download' || status?.downloading ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/20 text-sky-300 border border-sky-500/35">
                  Baixando arquivos...
                </span>
              ) : installed ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                  {status?.running
                    ? `Ativa em memória (${(status.activeBackend || 'cpu').toUpperCase()})`
                    : 'Pronta (em espera · 0 MB RAM)'}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                  Não instalada
                </span>
              )}
            </div>
            {hw && (
              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  Computador: <strong className="text-slate-200">{hw.totalRamGb} GB RAM</strong> · {hw.cpuCores} núcleos
                </span>
                <span className="inline-flex items-center gap-1">
                  <HardDrive className="w-3 h-3 text-slate-400" />
                  Disco local: {installed ? `${formatBytes(status?.installedSizeBytes || 0)} usados · ` : ''}
                  {hw.freeDiskGb > 0 ? `${hw.freeDiskGb} GB livres` : 'verificando'}
                </span>
              </div>
            )}
          </div>

          {installed && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-300 font-semibold">IA Local ativa</span>
              {toggleSwitch('enabled')}
            </div>
          )}
        </div>

        {hw?.warning && !installed && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{hw.warning}</span>
          </div>
        )}

        {confirmLowRam && !installed && (
          <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/45 text-[11px] text-amber-100 space-y-2">
            <p>
              Este equipamento tem menos de 8 GB de RAM. A execução da IA Local pode deixar outras tarefas lentas durante a geração. Deseja baixar mesmo assim?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleStartDownload()}
                className="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Confirmar download (~1,15 GB)
              </button>
              <button
                type="button"
                onClick={() => setConfirmLowRam(false)}
                className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Progresso do download */}
        {downloadProgress && (busyAction === 'download' || status?.downloading) && (
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-200 font-semibold flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-400" />
                {downloadProgress.message}
              </span>
              <span className="text-slate-400 font-mono text-[11px]">
                {downloadProgress.percent}%
                {downloadProgress.totalBytes > 0
                  ? ` (${formatBytes(downloadProgress.downloadedBytes)} / ${formatBytes(downloadProgress.totalBytes)})`
                  : ''}
                {downloadProgress.speedBytesPerSec
                  ? ` · ${formatBytes(downloadProgress.speedBytesPerSec)}/s`
                  : ''}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-brand-500 transition-all duration-200"
                style={{ width: `${Math.max(2, Math.min(100, downloadProgress.percent))}%` }}
              />
            </div>
          </div>
        )}

        {/* Botões principais */}
        <div className="flex flex-wrap items-center gap-2">
          {!installed ? (
            busyAction === 'download' || status?.downloading ? (
              <button
                type="button"
                onClick={() => void handleCancelDownload()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 text-xs font-semibold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar download</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartDownload()}
                disabled={!window.electronAPI?.localAiDownload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar e Ativar IA Local (Qwen 3 · ~1,15 GB)</span>
              </button>
            )
          ) : (
            <>
              <button
                type="button"
                onClick={() => void handleQuickTest()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                {busyAction === 'test' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>{busyAction === 'test' ? 'Testando...' : 'Testar resposta rápida'}</span>
              </button>

              {status?.running && (
                <button
                  type="button"
                  onClick={() => void handleUnload()}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
                >
                  <PowerOff className="w-3.5 h-3.5 text-amber-400" />
                  <span>Liberar RAM agora</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleUninstall()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/50 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 text-xs font-semibold cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Desinstalar e liberar espaço</span>
              </button>
            </>
          )}
        </div>

        {feedback && (
          <div
            className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
              feedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* 2. Onde usar a IA */}
      <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
        <div className="text-xs font-bold text-white uppercase tracking-wider">Onde usar a IA Local</div>

        {[
          {
            key: 'useInCompose' as const,
            title: 'Redator e revisor ao escrever e-mails (Compose)',
            desc: 'Botão IA Local na barra de formatação para gerar rascunhos, corrigir português e ajustar o tom.',
          },
          {
            key: 'useInEmailView' as const,
            title: 'Resumo de conversas longas no Leitor',
            desc: 'Botão Resumir (IA) no e-mail aberto para sintetizar contexto, decisões e próxima ação.',
          },
          {
            key: 'useOfflineTranslation' as const,
            title: 'Tradução 100% offline',
            desc: 'Usa o Qwen 3 para traduzir e-mails recebidos e rascunhos sem enviar texto para fora do computador.',
          },
          {
            key: 'useInSearch' as const,
            title: 'Pergunte à sua Caixa (Busca IA sobre MiniSearch)',
            desc: 'Botão IA na busca para responder perguntas usando apenas seus e-mails locais, com fontes clicáveis.',
          },
          {
            key: 'useInRules' as const,
            title: 'Criador de Regras por frase (RulesModal)',
            desc: 'Descreva uma regra em português para preencher filtros e ações automaticamente antes de salvar.',
          },
          {
            key: 'useInDashboard' as const,
            title: 'Análise executiva nos Dashboards (Fase 2)',
            desc: 'Preferência para diagnósticos de produtividade e resgate de orçamentos no Comercial.',
          },
        ].map((item, idx) => (
          <div
            key={item.key}
            className={`flex items-center justify-between gap-3 ${idx > 0 ? 'pt-3 border-t border-slate-800/80' : ''}`}
          >
            <div>
              <div className="text-xs font-semibold text-white">{item.title}</div>
              <div className="text-[11px] text-slate-400">{item.desc}</div>
            </div>
            {toggleSwitch(item.key)}
          </div>
        ))}
      </div>

      {/* 3. Estilo padrão das respostas */}
      <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
        <div className="text-xs font-bold text-white uppercase tracking-wider">Estilo padrão das respostas</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-200">Tom padrão</span>
            <select
              value={localAi.defaultTone}
              onChange={(e) =>
                onChangeLocalAi({
                  ...localAi,
                  defaultTone: e.target.value as LocalAiSettings['defaultTone'],
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-brand-500"
            >
              <option value="corporate">Corporativo claro</option>
              <option value="formal">Formal</option>
              <option value="concise">Direto / Objetivo</option>
              <option value="friendly">Amigável / Cordial</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-200">Tamanho padrão</span>
            <select
              value={localAi.defaultLength}
              onChange={(e) =>
                onChangeLocalAi({
                  ...localAi,
                  defaultLength: e.target.value as LocalAiSettings['defaultLength'],
                })
              }
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-brand-500"
            >
              <option value="short">Curto / Objetivo</option>
              <option value="medium">Médio</option>
              <option value="detailed">Detalhado</option>
            </select>
          </label>
        </div>
      </div>

      {/* 4. Opções avançadas de desempenho e memória */}
      <div className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-200 hover:bg-slate-800/40 cursor-pointer"
        >
          <span>Opções avançadas (desempenho e memória)</span>
          {showAdvanced ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {showAdvanced && (
          <div className="px-4 pb-4 pt-2 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-200">Liberar RAM após inatividade</span>
              <select
                value={localAi.autoUnloadMinutes}
                onChange={(e) =>
                  onChangeLocalAi({
                    ...localAi,
                    autoUnloadMinutes: Number(e.target.value) as LocalAiSettings['autoUnloadMinutes'],
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-brand-500"
              >
                <option value={2}>2 minutos</option>
                <option value={5}>5 minutos (Recomendado)</option>
                <option value={10}>10 minutos</option>
                <option value={0}>Manter na memória enquanto aberto</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-200">Uso de processador (CPU)</span>
              <select
                value={localAi.cpuProfile}
                onChange={(e) =>
                  onChangeLocalAi({
                    ...localAi,
                    cpuProfile: e.target.value as LocalAiSettings['cpuProfile'],
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-brand-500"
              >
                <option value="eco">Econômico (25% dos núcleos)</option>
                <option value="balanced">Equilibrado (50% — Recomendado)</option>
                <option value="max">Máximo (desempenho máximo)</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-200">Placa de vídeo (Vulkan)</span>
              <select
                value={localAi.gpuMode}
                onChange={(e) =>
                  onChangeLocalAi({
                    ...localAi,
                    gpuMode: e.target.value as LocalAiSettings['gpuMode'],
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-brand-500"
              >
                <option value="auto">Automático (Vulkan + fallback CPU)</option>
                <option value="cpu">Somente processador (CPU)</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-200">Limite de contexto (tokens)</span>
              <select
                value={localAi.contextSize}
                onChange={(e) =>
                  onChangeLocalAi({
                    ...localAi,
                    contextSize: Number(e.target.value) as LocalAiSettings['contextSize'],
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-brand-500"
              >
                <option value={2048}>Compacto (2.048 — menos RAM)</option>
                <option value={4096}>Padrão (4.096 — Recomendado)</option>
              </select>
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
