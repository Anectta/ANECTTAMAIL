import React, { useState } from 'react';
import {
  Bell,
  Volume2,
  VolumeX,
  CircleDot,
  ExternalLink,
  CheckCircle2,
  ShieldQuestion,
  AlertTriangle,
  SlidersHorizontal,
} from 'lucide-react';
import {
  NotificationSettings,
  NotificationSoundPreset,
  ConfirmationSettings,
  DEFAULT_CONFIRMATION_SETTINGS,
  JunkMoveAction,
} from '@/types/settings';
import { soundService } from '../services/soundService';
import { DEFAULT_QUIET_HOURS, isQuietNow } from '../utils/mailHygiene';

interface NotificationsSettingsPanelProps {
  notifications: NotificationSettings;
  onChangeNotifications: (next: NotificationSettings) => void;
}

const SOUND_OPTIONS: Array<{ value: NotificationSoundPreset; label: string }> = [
  { value: 'theme', label: 'Padrão do Tema' },
  { value: 'chirp', label: 'Chilrear' },
  { value: 'chime', label: 'Sino Suave' },
  { value: 'pulse', label: 'Pulso Digital' },
  { value: 'bell', label: 'Campainha' },
  { value: 'none', label: 'Silencioso' },
];

const ASK_BEFORE_ITEMS: Array<{
  key: keyof ConfirmationSettings;
  label: string;
}> = [
  { key: 'askBeforeDeleteFolder', label: 'Apagar uma pasta' },
  { key: 'askBeforeDragDropFolder', label: 'Mover uma pasta ao arrastar e soltar' },
  { key: 'askBeforeDeleteMessage', label: 'Apagar uma mensagem' },
  {
    key: 'askBeforePermanentDeleteMessages',
    label: 'Apagar mensagens para sempre (sem passar pela Lixeira)',
  },
  { key: 'askBeforeDeleteAppointment', label: 'Apagar um compromisso' },
  { key: 'askBeforeDeleteContact', label: 'Apagar um contato' },
  { key: 'askBeforeDeleteTask', label: 'Apagar uma tarefa' },
  { key: 'askBeforeDeleteAttachment', label: 'Apagar um anexo' },
  { key: 'askBeforeDeleteRule', label: 'Apagar uma regra' },
  { key: 'askBeforeDeleteQuickActions', label: 'Apagar comandos rápidos' },
  { key: 'askBeforeDeleteSignature', label: 'Apagar uma assinatura' },
  { key: 'askBeforeEmptyTrash', label: 'Esvaziar a Lixeira' },
  { key: 'askBeforeApplyRuleOnMessages', label: 'Aplicar regras nas mensagens' },
  {
    key: 'askBeforeSendOnCtrlEnter',
    label: 'Enviar uma mensagem quando eu apertar Ctrl+Enter',
  },
];

export const NotificationsSettingsPanel: React.FC<NotificationsSettingsPanelProps> = ({
  notifications,
  onChangeNotifications,
}) => {
  const [systemStatus, setSystemStatus] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => soundService.isEnabled());
  const [soundVolume, setSoundVolume] = useState<number>(() => soundService.getVolume());

  const handleToggleAppSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundService.setEnabled(next);
    if (next) soundService.play('pop');
  };

  const handleSoundVolumeChange = (newVol: number) => {
    setSoundVolume(newVol);
    soundService.setVolume(newVol);
    soundService.play('click');
  };

  const confirmations: ConfirmationSettings = {
    ...DEFAULT_CONFIRMATION_SETTINGS,
    ...(notifications.confirmations || {}),
  };

  const updateField = <K extends keyof NotificationSettings>(
    key: K,
    value: NotificationSettings[K]
  ) => {
    onChangeNotifications({
      ...notifications,
      [key]: value,
    });
  };

  const updateConfirmation = <K extends keyof ConfirmationSettings>(
    key: K,
    value: ConfirmationSettings[K]
  ) => {
    onChangeNotifications({
      ...notifications,
      confirmations: {
        ...confirmations,
        [key]: value,
      },
    });
  };

  const handleOpenSystemSettings = async () => {
    try {
      const api = window.electronAPI as
        | (typeof window.electronAPI & { openSystemNotificationSettings?: () => Promise<boolean> })
        | undefined;
      if (api?.openSystemNotificationSettings) {
        const ok = await api.openSystemNotificationSettings();
        if (ok) return;
      }
      setSystemStatus('Ajuste as permissões de notificação diretamente nas Configurações do Sistema.');
      setTimeout(() => setSystemStatus(null), 4000);
    } catch {
      setSystemStatus('Não foi possível abrir as configurações do sistema.');
      setTimeout(() => setSystemStatus(null), 4000);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-bold text-white mb-1 flex items-center space-x-2">
          <Bell className="w-4 h-4 text-brand-400" />
          <span>Notificações & Avisos</span>
        </h3>
        <p className="text-xs text-slate-400">
          Configure alertas visuais, efeitos sonoros de chegada e o contador de mensagens não lidas do alloM@il.
        </p>
      </div>

      {/* Card 1: Notificações e Som */}
      <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-4">
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <div className="flex items-start space-x-2.5">
            <Bell className="w-4 h-4 text-brand-400 mt-0.5 shrink-0" />
            <div>
              <span className="text-xs text-slate-100 block font-semibold">
                Notificações de novas mensagens
              </span>
              <span className="text-[11px] text-slate-400">
                O alloM@il exibirá um alerta nativo no sistema sempre que chegar um novo e-mail.
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={notifications.notificationsEnabled}
            onChange={(e) => updateField('notificationsEnabled', e.target.checked)}
            className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700 shrink-0"
          />
        </label>

        <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={handleToggleAppSound}
              className={`p-2 rounded-xl border transition-all ${
                soundEnabled
                  ? 'border-brand-500/40 bg-brand-500/10 text-brand-400 shadow-sm'
                  : 'border-slate-800 bg-slate-900 text-slate-500'
              }`}
              title={soundEnabled ? 'Silenciar efeitos sonoros' : 'Ativar efeitos sonoros'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <div>
              <span className="text-xs font-semibold text-slate-200 block">
                Efeitos sonoros e volume do aplicativo
              </span>
              <span className="text-[11px] text-slate-400">
                Cliques, envios e alertas sincronizados com o tema ativo.
              </span>
            </div>
          </div>

          {soundEnabled ? (
            <div className="flex items-center space-x-2">
              <input
                type="range"
                min="0.05"
                max="1"
                step="0.05"
                value={soundVolume}
                onChange={(e) => handleSoundVolumeChange(parseFloat(e.target.value))}
                className="w-24 accent-brand-500 cursor-pointer"
                aria-label="Volume dos efeitos sonoros"
              />
              <span className="text-[10px] font-mono text-slate-400 w-8 text-right">
                {Math.round(soundVolume * 100)}%
              </span>
              <button
                type="button"
                onClick={() => soundService.play('receive')}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-semibold"
              >
                Ouvir
              </button>
            </div>
          ) : (
            <span className="text-[11px] text-slate-500 font-medium">Silenciado</span>
          )}
        </div>

        <div className="pt-3 border-t border-slate-800/80 space-y-2">
          <div>
            <span className="text-xs font-semibold text-slate-200 block">
              Som de nova mensagem
            </span>
            <span className="text-[11px] text-slate-400">
              Escolha o efeito sonoro reproduzido ao receber novos e-mails.
            </span>
          </div>

          <div className="flex items-center space-x-2 max-w-xs">
            <select
              value={notifications.notificationSound}
              onChange={(e) => {
                const nextPreset = e.target.value as NotificationSoundPreset;
                updateField('notificationSound', nextPreset);
                soundService.playNotificationPreset(nextPreset);
              }}
              className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-500"
            >
              {SOUND_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => soundService.playNotificationPreset(notifications.notificationSound)}
              title="Testar som selecionado"
              className="px-2.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 hover:text-white transition-colors flex items-center space-x-1 text-xs"
            >
              <Volume2 className="w-3.5 h-3.5 text-brand-400" />
              <span>Testar</span>
            </button>
          </div>
          {!soundEnabled && notifications.notificationSound !== 'none' && (
            <p className="text-[11px] text-amber-400">
              Os efeitos sonoros do aplicativo estão silenciados acima.
            </p>
          )}
        </div>
      </div>

      {/* Card 2: Avisos / Badge */}
      <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Avisos na Barra de Tarefas / Dock
        </div>

        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <div className="flex items-start space-x-2.5">
            <CircleDot className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
            <div>
              <span className="text-xs text-slate-100 block font-semibold">
                Aviso de mensagens não lidas
              </span>
              <span className="text-[11px] text-slate-400">
                Exibe o indicador numérico com a quantidade de e-mails não lidos no ícone do aplicativo.
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={notifications.unreadBadgeEnabled}
            onChange={(e) => updateField('unreadBadgeEnabled', e.target.checked)}
            className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700 shrink-0"
          />
        </label>
      </div>

      {/* Horário silencioso */}
      {(() => {
        const qh = notifications.quietHours || DEFAULT_QUIET_HOURS;
        const setQh = (patch: Partial<typeof qh>) => updateField('quietHours', { ...qh, ...patch });
        return (
          <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <span className="text-xs font-semibold text-slate-200 block">Horário silencioso</span>
                <span className="text-[11px] text-slate-500">
                  Nesse período o alloM@il não toca som nem mostra aviso de e-mail novo. Os e-mails continuam chegando
                  normalmente.
                </span>
              </div>
              <input
                type="checkbox"
                checked={qh.enabled}
                onChange={(e) => setQh({ enabled: e.target.checked })}
                className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700 shrink-0"
              />
            </label>
            {qh.enabled && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                <label className="flex items-center gap-2">
                  <span>Das</span>
                  <input
                    type="time"
                    value={qh.start}
                    onChange={(e) => setQh({ start: e.target.value })}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span>às</span>
                  <input
                    type="time"
                    value={qh.end}
                    onChange={(e) => setQh({ end: e.target.value })}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                  />
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qh.weekends}
                    onChange={(e) => setQh({ weekends: e.target.checked })}
                    className="w-4 h-4 rounded text-brand-600 bg-slate-900 border-slate-700"
                  />
                  <span>Sábado e domingo inteiros</span>
                </label>
                <span className="text-[11px] text-slate-500 w-full">
                  {isQuietNow(qh) ? '🔕 Agora está no horário silencioso.' : '🔔 Agora as notificações estão ativas.'}
                </span>
              </div>
            )}
          </div>
        );
      })()}

      {/* Card 3: Sistema Operacional */}
      <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-400 max-w-md">
            Preferências detalhadas de banners e modo Não Perturbe estão disponíveis nas Configurações do Sistema.
          </p>
          <button
            type="button"
            onClick={handleOpenSystemSettings}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 flex items-center space-x-1.5 transition-colors shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            <span>Abrir configurações</span>
          </button>
        </div>

        {systemStatus && (
          <div className="flex items-center space-x-2 text-xs text-emerald-400 pt-1">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{systemStatus}</span>
          </div>
        )}
      </div>

      {/* Card 4: Confirmações ("Perguntar antes de...") */}
      <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-3">
        <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-800/80">
          <div className="flex items-center space-x-2">
            <ShieldQuestion className="w-4 h-4 text-brand-400 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Avisar antes de:
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => {
                const next = { ...confirmations };
                for (const item of ASK_BEFORE_ITEMS) {
                  (next[item.key] as boolean) = true;
                }
                onChangeNotifications({ ...notifications, confirmations: next });
              }}
              className="text-[11px] text-brand-400 hover:text-brand-300 font-medium"
            >
              Marcar todos
            </button>
            <span className="text-slate-700">|</span>
            <button
              type="button"
              onClick={() => {
                const next = { ...confirmations };
                for (const item of ASK_BEFORE_ITEMS) {
                  (next[item.key] as boolean) = false;
                }
                onChangeNotifications({ ...notifications, confirmations: next });
              }}
              className="text-[11px] text-slate-400 hover:text-slate-200 font-medium"
            >
              Desmarcar todos
            </button>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          {ASK_BEFORE_ITEMS.map((item) => {
            const checked = Boolean(confirmations[item.key]);
            return (
              <label
                key={item.key}
                className="flex items-center space-x-2.5 text-xs text-slate-200 hover:text-white cursor-pointer py-0.5"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => updateConfirmation(item.key, e.target.checked as any)}
                  className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700 shrink-0"
                />
                <span>{item.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Card 5: Avisos de Envio, Processamento e Limites */}
      <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2.5">
        <div className="flex items-center space-x-2 pb-1 border-b border-slate-800/80">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Me avise quando:
          </span>
        </div>

        <div className="space-y-2.5 pt-1">
          <label className="flex items-center space-x-2.5 text-xs text-slate-200 hover:text-white cursor-pointer">
            <input
              type="checkbox"
              checked={confirmations.warnIfBlankSubjectOnSend}
              onChange={(e) => updateConfirmation('warnIfBlankSubjectOnSend', e.target.checked)}
              className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700 shrink-0"
            />
            <span>Eu tentar enviar uma mensagem sem assunto</span>
          </label>

          <label className="flex items-center space-x-2.5 text-xs text-slate-200 hover:text-white cursor-pointer">
            <input
              type="checkbox"
              checked={confirmations.warnOnForwardOrReplyDecryptedText}
              onChange={(e) =>
                updateConfirmation('warnOnForwardOrReplyDecryptedText', e.target.checked)
              }
              className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700 shrink-0"
            />
            <span>
              Eu responder ou encaminhar uma mensagem que teve o conteúdo descriptografado
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
            <label className="flex items-center space-x-2.5 hover:text-white cursor-pointer">
              <input
                type="checkbox"
                checked={confirmations.warnOnSendMessageLargerThanEnabled}
                onChange={(e) =>
                  updateConfirmation('warnOnSendMessageLargerThanEnabled', e.target.checked)
                }
                className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700 shrink-0"
              />
              <span>A mensagem passar de</span>
            </label>
            <input
              type="number"
              min={1}
              max={500}
              disabled={!confirmations.warnOnSendMessageLargerThanEnabled}
              value={confirmations.warnOnSendMessageLargerThanMb}
              onChange={(e) =>
                updateConfirmation(
                  'warnOnSendMessageLargerThanMb',
                  Math.max(1, Math.min(500, Number(e.target.value) || 10))
                )
              }
              className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 text-center font-mono focus:outline-none focus:border-brand-500 disabled:opacity-50"
            />
            <span>MB</span>
          </div>

          <label className="flex items-start space-x-2.5 text-xs text-slate-200 hover:text-white cursor-pointer">
            <input
              type="checkbox"
              checked={confirmations.warnOnMissingAttachmentKeyword}
              onChange={(e) =>
                updateConfirmation('warnOnMissingAttachmentKeyword', e.target.checked)
              }
              className="w-4 h-4 mt-0.5 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700 shrink-0"
            />
            <span>
              Eu escrever a palavra "anexo" (ou parecida), mas esquecer de anexar um arquivo
            </span>
          </label>

          <label className="flex items-center space-x-2.5 text-xs text-slate-200 hover:text-white cursor-pointer">
            <input
              type="checkbox"
              checked={confirmations.notifyOnGmailRateLimit}
              onChange={(e) => updateConfirmation('notifyOnGmailRateLimit', e.target.checked)}
              className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 bg-slate-900 border-slate-700 shrink-0"
            />
            <span>O Gmail limitar temporariamente o envio ou recebimento de mensagens</span>
          </label>
        </div>
      </div>

      {/* Card 6: Como agir por padrão: (Dropdowns) */}
      <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-3">
        <div className="flex items-center space-x-2 pb-1 border-b border-slate-800/80">
          <SlidersHorizontal className="w-4 h-4 text-brand-400 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Como agir por padrão:
          </span>
        </div>

        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-2">
            <label className="text-xs text-slate-200">
              Ao marcar uma mensagem como Spam:
            </label>
            <select
              value={confirmations.junkMoveAction}
              onChange={(e) =>
                updateConfirmation('junkMoveAction', e.target.value as JunkMoveAction)
              }
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-brand-500"
            >
              <option value="always_ask">Sempre perguntar</option>
              <option value="move_to_spam">Apenas mover para Spam</option>
              <option value="move_and_blacklist_email">
                Mover para Spam e bloquear este remetente
              </option>
              <option value="move_and_blacklist_domain">
                Mover para Spam e bloquear todo o domínio
              </option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
