import React from 'react';
import { ArrowRight, TrendingDown, TrendingUp } from 'lucide-react';

/** Peças visuais do Dashboard (abas Geral e Comercial). */
export const card = 'bg-white rounded-2xl border border-slate-200 shadow-2xs';
export const nf = (n: number) => n.toLocaleString('pt-BR');
export const pctLabel = (v: number | null, digits = 0) =>
  v === null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: digits })}%`;

/** Selo de variação em relação ao período anterior. */
export const Trend: React.FC<{ pct: number | null; goodWhenUp: boolean }> = ({ pct, goodWhenUp }) => {
  if (pct === null) return null;
  const neutral = pct === 0;
  const good = !neutral && pct > 0 === goodWhenUp;
  const tone = neutral
    ? 'bg-slate-100 text-slate-600 border-slate-200'
    : good
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : 'bg-rose-50 text-rose-700 border-rose-200';
  const Icon = neutral ? ArrowRight : pct > 0 ? TrendingUp : TrendingDown;
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${tone}`}
      title="Variação em relação ao período anterior do mesmo tamanho"
    >
      <Icon className="w-3 h-3" />
      {pct > 0 ? '+' : ''}
      {pct}% vs anterior
    </span>
  );
};

/** Seletor de meta de tempo (ex.: "Meta: < 3h"). */
export const TargetSelect: React.FC<{
  value: number;
  options: number[];
  onChange: (v: number) => void;
  title: string;
}> = ({ value, options, onChange, title }) => (
  <select
    value={value}
    onChange={(e) => onChange(Number(e.target.value))}
    className="bg-transparent font-semibold text-slate-700 border-0 p-0 text-[11px] cursor-pointer focus:ring-0"
    style={{ colorScheme: 'light' }}
    title={title}
  >
    {options.map((t) => (
      <option key={t} value={t}>
        {t >= 1440 ? `${t / 1440}d` : t >= 60 ? `${t / 60}h` : `${t}m`}
      </option>
    ))}
  </select>
);

export const loadNumber = (key: string, allowed: number[], fallback: number) => {
  try {
    const v = Number(localStorage.getItem(key));
    return allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
};
export const saveNumber = (key: string, v: number) => {
  try {
    localStorage.setItem(key, String(v));
  } catch {
    /* só não lembra */
  }
};
