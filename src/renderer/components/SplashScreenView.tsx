import React, { useEffect, useState } from 'react';
import logoImg from '../assets/logo.png';
import { BrandWordmark } from './BrandLogo';

/**
 * Tela de abertura e de encerramento (mesma tela, com a logo girando).
 * - opening: ao abrir o app;
 * - closing: ao fechar, enquanto o app envia e recebe os e-mails antes de sair.
 */
export const SplashScreenView: React.FC<{ mode?: 'opening' | 'closing' }> = ({ mode = 'opening' }) => {
  const [appVersion, setAppVersion] = useState<string>('');
  const closing = mode === 'closing';
  const [progress, setProgress] = useState<number>(3);

  useEffect(() => {
    window.electronAPI?.getAppVersion?.().then((v) => {
      if (v) setAppVersion(v);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const startAt = performance.now();
    const primaryDurationMs = closing ? 2800 : 4500;
    const primaryTarget = closing ? 94 : 98;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - startAt);
      let next: number;
      if (elapsed <= primaryDurationMs) {
        const t = elapsed / primaryDurationMs;
        const eased = 1 - Math.pow(1 - t, 1.8);
        next = 3 + (primaryTarget - 3) * eased;
      } else {
        const extraSec = (elapsed - primaryDurationMs) / 1000;
        next = primaryTarget + (99.5 - primaryTarget) * (1 - Math.exp(-extraSec / 4));
      }
      setProgress(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [closing]);

  return (
    <div className="splash-screen h-screen w-screen overflow-hidden bg-gradient-to-br from-[#091322] via-[#102036] to-[#08101d] text-slate-100 flex flex-col items-center justify-between px-6 pt-7 pb-5 border border-sky-500/20 relative">
      {/* Ambient glow */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, #00a8ff 0%, transparent 70%)' }}
        aria-hidden="true"
      />

      <div className="w-full flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-slate-400/80 z-10">
        <span className="flex flex-col gap-0.5">
          <span>PERSONAL &amp; CORPORATE</span>
          <span>DESKTOP | MOBILE</span>
        </span>
        <span className="flex items-center gap-1.5 text-sky-400">
          <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
          Versão Atual {appVersion ? `v${appVersion}` : ''}
        </span>
      </div>

      {/* Center Logo & Branding */}
      <div className="flex flex-col items-center text-center z-10 my-auto">
        <div className="relative mb-3">
          <img
            src={logoImg}
            alt="alloM@il"
            className="relative w-20 h-20 object-contain anectta-logo-spin"
          />
        </div>

        <h1 className="leading-tight">
          <BrandWordmark className="text-[34px] text-white" variant="white" />
        </h1>

        <div className="mt-2 flex items-center justify-center gap-2.5 text-xs font-normal tracking-wider text-slate-200">
          <span>Ágil</span>
          <span
            style={{ backgroundColor: '#00a8ff' }}
            className="w-1.5 h-1.5 rounded-full shadow-[0_0_8px_rgba(0,168,255,0.95)] shrink-0"
            aria-hidden="true"
          />
          <span>Seguro</span>
          <span
            style={{ backgroundColor: '#00a8ff' }}
            className="w-1.5 h-1.5 rounded-full shadow-[0_0_8px_rgba(0,168,255,0.95)] shrink-0"
            aria-hidden="true"
          />
          <span>Conectado</span>
        </div>

        <p className="mt-4 text-[11px] font-medium text-sky-200/95 tracking-normal whitespace-nowrap leading-relaxed">
          {closing
            ? 'Encerrando o alloM@il — enviando e recebendo seus e-mails antes de fechar...'
            : 'Iniciando Gerenciador Cliente de E-mail Corporativo de Alta Performance'}
        </p>

        {/* Progress Bar — sempre na mesma altura abaixo do texto na abertura e no fechamento */}
        <div className="mt-5 w-full max-w-xs">
          <div className="w-full h-1 bg-slate-800/90 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${progress.toFixed(2)}%`,
                background: 'linear-gradient(90deg, #0284c7, #00a8ff, #38bdf8)',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
