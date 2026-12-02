import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, KeyRound, Lock, Network, ShieldCheck, Unlock, UserRound, XCircle } from 'lucide-react';
import type { NetSyncState } from '../../types/electron';

type Profile = 'colaborador' | 'gestor';
interface Form {
  enabled: boolean;
  uncPath: string;
  profile: Profile;
  operatorName: string;
  operatorEmail: string;
  intervalMinutes: number;
  /** Chaves públicas dos gestores, uma por linha. */
  managerKeysText: string;
}

const INTERVALS = [1, 5, 10, 15, 30, 60];
const input =
  'w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-brand-500 disabled:opacity-60';
const box = 'bg-slate-950/90 border border-slate-800 rounded-xl overflow-hidden';
const boxHead = 'px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 text-xs font-semibold text-slate-100';

const ago = (ts?: number) => {
  if (!ts) return '';
  const min = Math.round((Date.now() - ts) / 60_000);
  return min < 1 ? 'agora' : min < 60 ? `há ${min} min` : `há ${Math.round(min / 60)} h`;
};

/**
 * Configurações → Sincronização & Rede. Protegida pela senha de TI (separada da senha de
 * bloqueio do app): na primeira vez, o TI cria a senha; depois, mudar qualquer coisa exige ela.
 */
export const NetworkSyncPanel: React.FC = () => {
  const api = window.electronAPI;
  const [state, setState] = useState<NetSyncState | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [password, setPassword] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [newPass, setNewPass] = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Recurso de equipe é opcional: enquanto o TI não ligar, a seção mostra só esta chave
  const [teamFeature, setTeamFeature] = useState(false);

  const load = async () => {
    const s = await api?.netSyncGet?.();
    if (!s) return;
    setState(s);
    setForm({
      enabled: s.config.enabled,
      uncPath: s.config.uncPath,
      profile: s.config.profile,
      operatorName: s.config.operatorName,
      operatorEmail: s.config.operatorEmail,
      intervalMinutes: s.config.intervalMinutes,
      managerKeysText: (s.config.managerKeys || []).join('\n'),
    });
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!api?.netSyncGet) {
    return <p className="text-xs text-slate-400">Disponível no aplicativo instalado no computador.</p>;
  }
  if (!state || !form) return <p className="text-xs text-slate-400">Carregando…</p>;

  const hasPassword = state.config.hasAdminPassword;
  const locked = !unlocked;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });
  const featureOn = teamFeature || hasPassword || state.config.enabled;

  if (!featureOn) {
    return (
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white mb-1 flex items-center space-x-2">
            <Network className="w-4 h-4 text-brand-400" />
            <span>Sincronização &amp; Rede (Dashboard de equipe)</span>
          </h3>
          <p className="text-xs text-slate-400">
            Recurso opcional para empresas que querem que o gestor acompanhe os números da equipe. Desligado, o Dashboard é só
            individual e nada sai deste computador.
          </p>
        </div>
        <div className={box}>
          <div className="p-4 flex items-start gap-3">
            <input id="netsync-feature" type="checkbox" className="mt-0.5" checked={false} onChange={() => setTeamFeature(true)} />
            <label htmlFor="netsync-feature" className="text-xs cursor-pointer">
              <span className="font-semibold text-slate-100">Esta empresa usa o Dashboard de equipe (rede local)</span>
              <span className="block text-[11px] text-slate-400 mt-0.5">
                Ao ligar, o TI cria a senha de TI e configura o operador, a pasta compartilhada e o perfil deste computador.
              </span>
            </label>
          </div>
        </div>
      </div>
    );
  }

  const createPassword = async () => {
    setMsg(null);
    if (newPass.length < 6) return setMsg({ ok: false, text: 'A senha de TI precisa ter pelo menos 6 caracteres.' });
    if (newPass !== newPass2) return setMsg({ ok: false, text: 'As duas senhas não são iguais.' });
    setBusy(true);
    const r = await api.netSyncSetPassword?.({ newPassword: newPass });
    setBusy(false);
    if (!r?.ok) return setMsg({ ok: false, text: r?.error || 'Não foi possível criar a senha.' });
    setPassword(newPass);
    setUnlocked(true);
    setNewPass('');
    setNewPass2('');
    setMsg({ ok: true, text: 'Senha de TI criada. A seção está liberada para configurar.' });
    await load();
  };

  const unlock = async () => {
    setMsg(null);
    setBusy(true);
    const ok = await api.netSyncVerify?.(password);
    setBusy(false);
    if (ok) setUnlocked(true);
    else setMsg({ ok: false, text: 'Senha de TI incorreta.' });
  };

  const save = async () => {
    setMsg(null);
    if (form.enabled && !form.uncPath.trim()) return setMsg({ ok: false, text: 'Informe o caminho da pasta compartilhada.' });
    if (form.enabled && !form.operatorName.trim()) return setMsg({ ok: false, text: 'Informe o nome do operador deste computador.' });
    const managerKeys = form.managerKeysText
      .split(/\n+/)
      .map((k) => k.trim())
      .filter(Boolean);
    if (form.enabled && form.profile === 'colaborador' && managerKeys.length === 0) {
      return setMsg({ ok: false, text: 'Cole a chave pública do gestor (item 4): os arquivos só saem criptografados para ela.' });
    }
    if (form.enabled && form.profile === 'gestor' && !state.config.hasOwnKey) {
      return setMsg({ ok: false, text: 'Gere a chave do gestor (item 4) antes de ativar o perfil Gestor.' });
    }
    setBusy(true);
    const { managerKeysText: _ignored, ...rest } = form;
    void _ignored;
    const r = await api.netSyncSave?.({ password, config: { ...rest, managerKeys } });
    setBusy(false);
    if (!r?.ok) return setMsg({ ok: false, text: r?.error || 'Não foi possível salvar.' });
    const accepted = r.config?.managerKeys?.length ?? 0;
    setMsg({
      ok: true,
      text:
        accepted < managerKeys.length
          ? `Configurações salvas. ${managerKeys.length - accepted} chave(s) colada(s) não eram válidas e foram ignoradas.`
          : 'Configurações de rede salvas.',
    });
    window.dispatchEvent(new CustomEvent('allomail:netsync-changed'));
    await load();
  };

  const generateKey = async () => {
    setMsg(null);
    if (
      state.config.hasOwnKey &&
      !window.confirm(
        'Gerar uma NOVA chave do gestor?\n\nA chave atual deixa de valer: será preciso colar a nova chave pública em todos os computadores dos colaboradores, senão os arquivos deles não abrem aqui.'
      )
    )
      return;
    setBusy(true);
    const r = await api.netSyncGenerateKey?.(password);
    setBusy(false);
    if (!r?.ok) return setMsg({ ok: false, text: r?.error || 'Não foi possível gerar a chave.' });
    setMsg({ ok: true, text: 'Chave do gestor gerada. Copie a chave pública e cole nos computadores dos colaboradores.' });
    await load();
  };

  const copyOwnKey = async () => {
    try {
      await navigator.clipboard.writeText(state.config.ownPublicKey || '');
      setMsg({ ok: true, text: 'Chave pública copiada. Cole no item 4 de cada computador de colaborador.' });
    } catch {
      setMsg({ ok: false, text: 'Não foi possível copiar. Selecione a chave e copie com Ctrl+C.' });
    }
  };

  const runTest = async () => {
    setTest(null);
    setBusy(true);
    const r = await api.netSyncTest?.(form.uncPath);
    setBusy(false);
    setTest(r?.ok ? { ok: true, text: 'Conexão OK (acesso de escrita)' } : { ok: false, text: r?.error || 'Falhou' });
  };

  const st = state.status;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-bold text-white mb-1 flex items-center space-x-2">
          <Network className="w-4 h-4 text-brand-400" />
          <span>Sincronização &amp; Rede (Dashboard de equipe)</span>
        </h3>
        <p className="text-xs text-slate-400">
          Envia os números do Dashboard deste computador para uma pasta compartilhada na rede da empresa, para o gestor ver a
          equipe. Sem servidor: desligado, o app funciona isolado como sempre. Só vão números e nomes — nunca o conteúdo dos
          e-mails.
        </p>
      </div>

      {/* Cadeado da seção */}
      <div className={box}>
        <div className={`${boxHead} flex items-center gap-2`}>
          {locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5 text-emerald-400" />}
          Senha de TI / Administrador
        </div>
        <div className="p-4 space-y-3">
          {!hasPassword ? (
            <>
              <p className="text-xs text-amber-200">
                Primeira configuração neste computador: crie a senha de TI. Depois, mudar qualquer item desta seção vai pedir essa
                senha (ela é diferente da senha de bloqueio do app). Use a mesma senha em todos os computadores.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input type="password" className={input} placeholder="Nova senha de TI (mín. 6)" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
                <input type="password" className={input} placeholder="Repita a senha" value={newPass2} onChange={(e) => setNewPass2(e.target.value)} />
              </div>
              <button type="button" disabled={busy} onClick={createPassword} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-500 text-white disabled:opacity-50">
                <KeyRound className="w-3.5 h-3.5 inline mr-1" />
                Criar senha de TI
              </button>
            </>
          ) : locked ? (
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="password"
                className={`${input} max-w-xs`}
                placeholder="Senha de TI para alterar"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void unlock()}
              />
              <button type="button" disabled={busy || !password} onClick={unlock} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-500 text-white disabled:opacity-50">
                Liberar alterações
              </button>
              <span className="text-[11px] text-slate-500">Você pode ver as configurações, mas só o TI altera.</span>
            </div>
          ) : (
            <p className="text-xs text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> Seção liberada para alterar até fechar as Configurações.
            </p>
          )}
          {msg && <p className={`text-xs ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{msg.text}</p>}
        </div>
      </div>

      {/* 1. Operador */}
      <div className={box}>
        <div className={boxHead}>1. Identificação do operador deste computador</div>
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400">Nome do operador (ex.: Maria Souza)</span>
              <input className={input} disabled={locked} value={form.operatorName} onChange={(e) => set('operatorName', e.target.value)} />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400">E-mail individual / ID</span>
              <input className={input} disabled={locked} value={form.operatorEmail} onChange={(e) => set('operatorEmail', e.target.value)} />
            </label>
          </div>
          <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <UserRound className="w-3.5 h-3.5" />
            Computador: <strong className="text-slate-200">{state.config.host}</strong> · separa quem respondeu numa caixa
            compartilhada (cotacao@, comercial@) usada em vários computadores.
          </p>
        </div>
      </div>

      {/* 2. Pasta da rede */}
      <div className={box}>
        <div className={boxHead}>2. Envio para pasta compartilhada (rede local)</div>
        <div className="p-4 space-y-3">
          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input type="checkbox" disabled={locked} checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} />
            Ativar envio de métricas para a pasta da rede
          </label>
          <div className="space-y-1">
            <span className="text-[11px] text-slate-400">Caminho da pasta compartilhada (UNC)</span>
            <div className="flex items-center gap-2 flex-wrap">
              <input className={`${input} flex-1 min-w-[240px] font-mono`} disabled={locked} placeholder="\\PC-GESTOR\Metricas$" value={form.uncPath} onChange={(e) => set('uncPath', e.target.value)} />
              <button type="button" disabled={busy || !form.uncPath.trim()} onClick={runTest} className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-50">
                Testar permissão de escrita
              </button>
              {test && (
                <span className={`text-[11px] flex items-center gap-1 ${test.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {test.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  {test.text}
                </span>
              )}
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300">
            Atualizar a cada
            <select
              className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-brand-500 disabled:opacity-60"
              disabled={locked} value={form.intervalMinutes} onChange={(e) => set('intervalMinutes', Number(e.target.value))}>
              {INTERVALS.map((m) => (
                <option key={m} value={m}>
                  {m === 60 ? '1 hora' : `${m} minuto${m > 1 ? 's' : ''}`}
                </option>
              ))}
            </select>
            e ao fechar o app
          </label>
          <p className="text-[11px] text-slate-500">
            Arquivo deste computador: <span className="font-mono text-slate-300">{state.config.fileName}</span>. Sem rede, fica
            guardado no computador e é enviado quando a pasta voltar.
          </p>
          {state.config.enabled && (
            <p className={`text-[11px] ${st.lastWriteOk === false ? 'text-rose-300' : 'text-slate-400'}`}>
              {st.lastWriteAt
                ? `Última gravação na rede: ${ago(st.lastWriteAt)}`
                : 'Ainda não gravou nesta sessão.'}
              {st.lastWriteOk === false && st.lastError ? ` · ${st.lastError} (tentando de novo a cada minuto)` : ''}
            </p>
          )}
        </div>
      </div>

      {/* 3. Perfil */}
      <div className={box}>
        <div className={boxHead}>3. Perfil deste computador</div>
        <div className="p-4 space-y-2.5">
          {(
            [
              { v: 'colaborador', t: 'Colaborador / Operador (padrão)', d: 'Grava o próprio arquivo na pasta da rede e vê só o próprio Dashboard.' },
              { v: 'gestor', t: 'Gestor de equipe', d: 'Grava o próprio arquivo e lê os da equipe: o Dashboard ganha o seletor Minhas métricas / Toda a equipe / cada colaborador.' },
            ] as const
          ).map((o) => (
            <label key={o.v} className="flex items-start gap-2 text-xs cursor-pointer">
              <input type="radio" name="netsync-profile" disabled={locked} className="mt-0.5" checked={form.profile === o.v} onChange={() => set('profile', o.v)} />
              <span>
                <span className="font-semibold text-slate-100">{o.t}</span>
                <span className="block text-[11px] text-slate-400">{o.d}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* 4. Criptografia */}
      <div className={box}>
        <div className={`${boxHead} flex items-center gap-2`}>
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          4. Criptografia dos arquivos (obrigatória)
        </div>
        <div className="p-4 space-y-3">
          <p className="text-[11px] text-slate-400">
            Os arquivos saem deste computador embaralhados e só o computador do gestor consegue abrir. Mesmo que alguém abra a
            pasta da rede pelo Windows, não vê os números nem os nomes dos clientes. Sem a chave, nada é enviado.
          </p>

          {form.profile === 'gestor' && (
            <div className="p-3 rounded-lg border border-slate-800 bg-slate-900/60 space-y-2">
              <p className="text-xs font-semibold text-slate-100">Chave do gestor (deste computador)</p>
              {state.config.hasOwnKey ? (
                <>
                  <p className="text-[11px] text-slate-300">
                    Impressão digital: <span className="font-mono text-emerald-300">{state.config.ownKeyFingerprint}</span>
                  </p>
                  <textarea
                    readOnly
                    rows={3}
                    value={state.config.ownPublicKey || ''}
                    className={`${input} font-mono text-[10px] resize-none`}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <button type="button" onClick={copyOwnKey} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-500 text-white">
                      <Copy className="w-3.5 h-3.5 inline mr-1" />
                      Copiar chave pública
                    </button>
                    <button type="button" disabled={locked || busy} onClick={generateKey} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-50">
                      Gerar nova chave
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Cole essa chave pública no item 4 de cada computador de colaborador. A chave privada fica só aqui, protegida
                    pelo Windows — se este computador for formatado, gere uma nova e cole de novo nos colaboradores.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-[11px] text-slate-400">Ainda não há chave. Gere a chave para receber os arquivos da equipe.</p>
                  <button type="button" disabled={locked || busy} onClick={generateKey} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-500 text-white disabled:opacity-50">
                    <KeyRound className="w-3.5 h-3.5 inline mr-1" />
                    Gerar chave do gestor
                  </button>
                </>
              )}
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-[11px] text-slate-400">
              {form.profile === 'gestor'
                ? 'Chaves de outros gestores (opcional, uma por linha) — para eles também abrirem o arquivo deste computador'
                : 'Chave pública do gestor (uma por linha, se houver mais de um gestor)'}
            </span>
            <textarea
              rows={3}
              disabled={locked}
              value={form.managerKeysText}
              onChange={(e) => set('managerKeysText', e.target.value)}
              placeholder="ALLOMAIL-CHAVE-1:…"
              className={`${input} font-mono text-[10px] resize-y`}
            />
          </label>
          {state.config.managerKeyFingerprints?.length > 0 && (
            <p className="text-[11px] text-slate-400">
              Chaves salvas:{' '}
              {state.config.managerKeyFingerprints.map((fp) => (
                <span key={fp} className="font-mono text-emerald-300 mr-2">
                  {fp}
                </span>
              ))}
              — confira com a impressão digital mostrada no computador do gestor.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-[10px] text-slate-500 max-w-md">
          Esqueceu a senha de TI? Feche o app e apague o arquivo <span className="font-mono">network-sync.json</span> na pasta
          %APPDATA%\allomail deste computador; depois configure de novo.
        </p>
        <button type="button" disabled={locked || busy} onClick={save} className="px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-500 text-white disabled:opacity-50">
          Salvar configurações de rede
        </button>
      </div>
    </div>
  );
};
