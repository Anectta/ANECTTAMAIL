import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Inbox,
  Percent,
  Radar,
  Snowflake,
  Trophy,
  Zap,
} from 'lucide-react';
import type { AccountSettings } from '@/types/settings';
import { formatDuration, trendPct, type DashRange } from '../utils/dashboardMetrics';
import type { RadarKind } from '../utils/commercialMetrics';
import {
  mergeCommercial,
  mergeOperatorPeriods,
  mergeRadar,
  rangeKeyOf,
  type AccountModel,
  type Cnt,
  type CommercialPeriodM,
  type OperatorModel,
} from '../utils/dashboardModel';
import { card, nf, pctLabel, TargetSelect, Trend } from './dashboardUi';

export const SPEED_TARGETS = [15, 30, 60, 120, 240];

const RADAR_STYLE: Record<RadarKind, { label: string; dot: string; badge: string }> = {
  closed: { label: 'Fechado', dot: 'bg-blue-500', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  followup: { label: 'Follow-up', dot: 'bg-amber-400', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  late: { label: 'Atrasado', dot: 'bg-rose-500', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const timeLabel = (ts: number, now: number) => {
  const d = new Date(ts);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return sameDay
    ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

interface Props {
  /** Contas a mostrar (deste computador, de um colaborador ou da equipe). */
  models: AccountModel[];
  /** Operadores (visão da equipe: ranking por operador). */
  operators: OperatorModel[];
  teamView: boolean;
  rangeDays: DashRange;
  /** Dados deste computador: dá para escolher as caixas e abrir os e-mails. */
  local: boolean;
  allAccounts: AccountSettings[];
  boxes: string[];
  onToggleBox: (id: string) => void;
  speedTargetMin: number;
  onSpeedTargetChange: (v: number) => void;
  onDrillDown: (label: string, c: Cnt) => void;
}

/** Aba Comercial do Dashboard: funil de cotações, speed-to-lead, radar, vendedores e caixas. */
export const CommercialDashboard: React.FC<Props> = ({
  models,
  operators,
  teamView,
  rangeDays,
  local,
  allAccounts,
  boxes,
  onToggleBox,
  speedTargetMin,
  onSpeedTargetChange,
  onDrillDown,
}) => {
  const rk = rangeKeyOf(rangeDays);
  const c = useMemo(() => {
    const comm = models.filter((a) => a.commercial);
    const pick = (w: 'cur' | 'prev') =>
      comm.map((a) => a.commercial!.ranges[rk]?.[w]).filter((x): x is CommercialPeriodM => Boolean(x));
    const prevList = pick('prev');
    const ops = operators
      .map((o) => ({ o, p: mergeOperatorPeriods([o.ranges[rk]?.cur].filter((x): x is NonNullable<typeof x> => Boolean(x))) }))
      .filter((x) => x.p.proposals > 0)
      .sort((a, b) => b.p.proposals - a.p.proposals);
    return {
      cur: mergeCommercial(pick('cur')),
      prev: rangeDays === 0 || prevList.length === 0 ? null : mergeCommercial(prevList),
      radar: mergeRadar(comm.map((a) => a.commercial!.radar)),
      boxes: comm.map((a) => ({ key: a.key, email: a.email, p: a.commercial!.ranges[rk]?.cur })),
      ops,
    };
  }, [models, operators, rk, rangeDays]);

  const { cur, prev } = c;
  const now = Date.now();
  const speedAvg = cur.speedN > 0 ? cur.speedSum / cur.speedN : null;
  const prevSpeed = prev && prev.speedN > 0 ? prev.speedSum / prev.speedN : null;
  const conversion = cur.proposals > 0 ? (cur.closedWithProposal / cur.proposals) * 100 : null;
  const prevConversion = prev && prev.proposals > 0 ? (prev.closedWithProposal / prev.proposals) * 100 : null;
  const served = cur.leads > 0 ? (cur.proposals / cur.leads) * 100 : null;
  const speedOk = speedAvg !== null && speedAvg <= speedTargetMin * 60_000;
  const coolingTotal = cur.cooling.n + cur.vacuum.n;
  const funnel = [
    { label: 'Leads / Cotações Recebidas', n: cur.leads, color: 'bg-blue-600' },
    { label: 'Propostas Enviadas (c/ anexo ou termos)', n: cur.proposals, color: 'bg-sky-600' },
    { label: 'Em Negociação (réplicas)', n: cur.negotiation, color: 'bg-amber-500' },
    { label: 'Pedidos Fechados (PO / Aprovado)', n: cur.closed, color: 'bg-emerald-500' },
  ];
  const funnelMax = Math.max(1, cur.leads);
  const linkCls = local ? 'hover:underline' : 'cursor-default';

  return (
    <div className="space-y-5">
      {/* Caixas comerciais consideradas (só nos dados deste computador) */}
      {local ? (
        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="font-semibold text-slate-700 mr-1">Caixas comerciais:</span>
          {allAccounts.map((a) => {
            const on = boxes.includes(a.id);
            return (
              <button
                key={a.id}
                type="button"
                aria-pressed={on}
                onClick={() => onToggleBox(a.id)}
                className={`dashboard-chip${on ? ' is-active' : ''} inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-semibold transition-colors cursor-pointer`}
                title={on ? 'Tirar das caixas comerciais' : 'Incluir nas caixas comerciais'}
              >
                {on && <Check className="w-3 h-3 shrink-0" />}
                {a.email}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-slate-500">
          Caixas comerciais: {c.boxes.length > 0 ? c.boxes.map((b) => b.email).join(' · ') : 'nenhuma marcada nos computadores'}
        </p>
      )}

      {/* 2.1 Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-4">
        <div className={`${card} p-4 space-y-2`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Cotações Recebidas</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Inbox className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-bold text-slate-900">{nf(cur.leads)}</span>
            <Trend pct={trendPct(cur.leads, prev?.leads ?? null)} goodWhenUp />
          </div>
          <button
            type="button"
            disabled={cur.awaitingQuote.n === 0 || !local}
            onClick={() => onDrillDown('Cotações aguardando orçamento', cur.awaitingQuote)}
            className="text-[11px] text-slate-400 hover:text-brand-600 disabled:hover:text-slate-400 disabled:cursor-default text-left"
          >
            {nf(cur.awaitingQuote.n)} aguardando orçamento
          </button>
        </div>

        <div className={`${card} p-4 space-y-2`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500" title="Tempo médio entre a chegada da cotação e a 1ª resposta da equipe, só em horário comercial">
              Speed-to-Lead (1ª Resposta)
            </span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-bold text-slate-900">{speedAvg === null ? '—' : formatDuration(speedAvg)}</span>
            <Trend pct={trendPct(speedAvg, prevSpeed)} goodWhenUp={false} />
          </div>
          <p className="text-[11px] text-slate-400 flex items-center gap-1 flex-wrap">
            Meta: &lt;
            <TargetSelect value={speedTargetMin} options={SPEED_TARGETS} title="Mudar a meta de speed-to-lead" onChange={onSpeedTargetChange} />
            {speedAvg !== null && (
              <span className={speedOk ? 'text-emerald-600' : 'text-rose-600'}>| {speedOk ? 'Dentro da meta' : 'Acima da meta'}</span>
            )}
          </p>
        </div>

        <div className={`${card} p-4 space-y-2`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500" title="Respostas com anexo .pdf/.xlsx/.docx ou com termos de proposta">
              Propostas Enviadas
            </span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-bold text-slate-900">{nf(cur.proposals)}</span>
            <Trend pct={trendPct(cur.proposals, prev?.proposals ?? null)} goodWhenUp />
          </div>
          <p className="text-[11px] text-slate-400">{pctLabel(served)} das cotações atendidas</p>
        </div>

        <div className={`${card} p-4 space-y-2`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500" title="Pedidos fechados ÷ propostas enviadas">
              Taxa de Conversão (PO)
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-bold text-slate-900">{pctLabel(conversion, 1)}</span>
            <Trend
              pct={trendPct(conversion === null ? null : Math.round(conversion * 10), prevConversion === null ? null : Math.round(prevConversion * 10))}
              goodWhenUp
            />
          </div>
          <p className="text-[11px] text-slate-400">
            {nf(cur.closed)} pedidos fechados ({nf(cur.closedPortal)} portal · {nf(cur.closed - cur.closedPortal)} direto)
          </p>
        </div>

        <div className={`${card} p-4 space-y-2 ${coolingTotal > 0 ? 'border-rose-200' : ''}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500" title="Propostas enviadas sem retorno do cliente">
              Orçamentos Esfriando (&gt; 48h)
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Snowflake className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-bold text-slate-900">{nf(coolingTotal)}</span>
            {coolingTotal > 0 && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10px] font-semibold bg-rose-50 text-rose-700 border-rose-200">
                <AlertTriangle className="w-3 h-3" /> Ação imediata
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 flex gap-2 flex-wrap">
            <button
              type="button"
              disabled={cur.cooling.n === 0 || !local}
              onClick={() => onDrillDown('Orçamentos esfriando (48–72h)', cur.cooling)}
              className={`text-amber-600 disabled:text-slate-400 disabled:cursor-default ${linkCls}`}
            >
              {nf(cur.cooling.n)} esfriando (48–72h)
            </button>
            <button
              type="button"
              disabled={cur.vacuum.n === 0 || !local}
              onClick={() => onDrillDown('Vácuo comercial (> 72h)', cur.vacuum)}
              className={`text-rose-600 disabled:text-slate-400 disabled:cursor-default ${linkCls}`}
            >
              {nf(cur.vacuum.n)} em vácuo (&gt; 72h)
            </button>
          </p>
        </div>
      </div>

      {/* 2.2 Funil + Ranking em cima, Volume & Gargalos embaixo deles; Radar à direita na altura dos dois */}
      <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 2xl:grid-rows-[auto_1fr] gap-4 items-start 2xl:items-stretch">
        <div className={`${card} p-5 space-y-3`}>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Briefcase className="w-4 h-4 text-brand-600" />
            Funil de Cotações por E-mail (Etapas Automáticas)
          </h2>
          <div className="grid grid-cols-4 gap-1.5 items-end h-36">
            {funnel.map((f) => {
              const h = Math.max(8, Math.round((f.n / funnelMax) * 100));
              return (
                <div key={f.label} className="flex flex-col items-center justify-end h-full gap-1">
                  <span className="text-lg font-extrabold text-slate-800">{nf(f.n)}</span>
                  <div
                    className={`w-full rounded-md ${f.color} flex items-center justify-center text-[11px] font-bold text-white`}
                    style={{ height: `${h}%`, minHeight: 22 }}
                  >
                    {cur.leads > 0 ? pctLabel((f.n / cur.leads) * 100, f.n === cur.leads ? 0 : 1) : '—'}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {funnel.map((f) => (
              <span key={f.label} className="text-[10px] leading-tight text-slate-500 text-center">
                {f.label}
              </span>
            ))}
          </div>
          <p className="text-[10px] text-slate-400">
            Mapeado automaticamente: anexos .pdf/.xlsx/.docx e termos de proposta, réplicas do cliente, pedidos de compra (PO,
            aprovado, faturar), portais SAP Ariba/REDESC e pedidos marcados à mão no e-mail.
          </p>
        </div>

        <div className={`${card} p-5 space-y-3`}>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-brand-600" />
            Ranking Comercial por Vendedor / Operador
          </h2>
          {teamView ? (
            c.ops.length === 0 ? (
              <p className="text-[11px] text-slate-400 py-4 text-center">Nenhuma proposta enviada pelos computadores no período.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {c.ops.slice(0, 10).map(({ o, p }, i) => (
                  <li key={`${o.slug}__${o.host}`} className="flex items-center gap-2 py-2">
                    <span className="w-5 text-[11px] font-bold text-slate-400">{i + 1}º</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-slate-800 truncate">{o.name || o.slug}</span>
                      <span className="block text-[10px] text-slate-500 truncate">
                        {o.host}
                        {o.accounts.length > 0 ? ` · ${o.accounts.join(' · ')}` : ''}
                      </span>
                      <span className="block text-[11px] text-slate-600 mt-0.5">
                        <strong>{nf(p.proposals)}</strong> propostas | SLA: {p.slaN > 0 ? formatDuration(p.slaSum / p.slaN) : '—'} | Conv:{' '}
                        {pctLabel(p.proposals > 0 ? (p.closed / p.proposals) * 100 : null)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )
          ) : cur.sellers.length === 0 ? (
            <p className="text-[11px] text-slate-400 py-4 text-center">Nenhuma proposta enviada no período.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {cur.sellers.slice(0, 8).map((s, i) => (
                <li key={s.key} className="flex items-center gap-2 py-2">
                  <span className="w-5 text-[11px] font-bold text-slate-400">{i + 1}º</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-slate-800 truncate">{s.name}</span>
                    <span className="block text-[10px] text-slate-500 truncate">{s.email}</span>
                    <span className="block text-[11px] text-slate-600 mt-0.5">
                      <strong>{nf(s.proposals)}</strong> propostas | SLA: {s.speedN > 0 ? formatDuration(s.speedSum / s.speedN) : '—'} | Conv:{' '}
                      {pctLabel(s.proposals > 0 ? (s.closed / s.proposals) * 100 : null)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[10px] text-slate-400">
            {teamView
              ? 'Operador = quem estava no computador que enviou a proposta (configurado em Sincronização & Rede).'
              : 'Vendedor = nome de quem enviou a proposta. Numa caixa compartilhada com um só nome, todos aparecem juntos.'}
          </p>
        </div>

        <div className={`${card} p-5 space-y-3 2xl:col-span-2 2xl:col-start-1 2xl:row-start-2`}>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-brand-600" />
            Volume & Gargalos por Caixa Comercial
          </h2>
          {c.boxes.length === 0 && cur.portals.length === 0 ? (
            <p className="text-[11px] text-slate-400 py-4 text-center">
              {local ? 'Marque acima quais caixas são comerciais.' : 'Nenhuma caixa comercial nos dados escolhidos.'}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {c.boxes.map((b) => (
                <li key={b.key} className="flex items-center gap-2 py-2">
                  <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-slate-800 truncate">{b.email}</span>
                    <span className="block text-[10px] text-slate-500">
                      {nf(b.p?.leads || 0)} cotações | {nf(b.p?.unanswered.n || 0)} sem resposta | {nf(b.p?.aging.n || 0)} &gt; 48h
                    </span>
                  </span>
                  {(b.p?.aging.n || 0) > 0 && (
                    <button
                      type="button"
                      disabled={!local}
                      onClick={() => b.p && onDrillDown(`Cotações sem resposta > 48h · ${b.email}`, b.p.aging)}
                      className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:hover:bg-rose-50 disabled:cursor-default shrink-0"
                    >
                      {nf(b.p?.aging.n || 0)} &gt; 48h
                    </button>
                  )}
                </li>
              ))}
              {cur.portals.map((p) => (
                <li key={p.portal} className="flex items-center gap-2 py-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-slate-800 truncate">{p.portal}</span>
                    <span className="block text-[10px] text-slate-500">
                      {nf(p.quotes)} cotações · {nf(p.orders)} pedidos pelo portal
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-700 shrink-0">
                    <CheckCircle2 className="w-3 h-3" /> Integração ativa
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={`${card} p-5 space-y-3 2xl:col-start-3 2xl:row-start-1 2xl:row-span-2`}>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Radar className="w-4 h-4 text-brand-600" />
            Radar de Oportunidades
          </h2>
          {c.radar.length === 0 ? (
            <p className="text-[11px] text-slate-400 py-6 text-center">Nenhuma oportunidade pedindo ação agora.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {c.radar.map((ev, i) => {
                const s = RADAR_STYLE[ev.kind];
                return (
                  <li key={`${ev.kind}-${ev.emailId || i}-${ev.ts}`}>
                    <button
                      type="button"
                      disabled={!local || !ev.emailId}
                      onClick={() => onDrillDown(`Radar: ${ev.name}`, { n: 1, ids: [ev.emailId] })}
                      className="w-full flex items-start gap-2 py-2 text-left hover:bg-slate-50 disabled:hover:bg-transparent disabled:cursor-default rounded-lg px-1"
                    >
                      <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${s.dot}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-slate-800 truncate">{ev.name}</span>
                        <span className="block text-[10px] text-slate-500 truncate" title={ev.detail}>
                          {ev.detail}
                        </span>
                      </span>
                      <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${s.badge}`}>{s.label}</span>
                      <span className="text-[10px] text-slate-400 shrink-0 w-10 text-right">{timeLabel(ev.ts, now)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-[10px] text-slate-400">
            Sem pixel de rastreamento: “Follow-up” usa a confirmação de leitura do cliente ou a falta de retorno há mais de 48h.
          </p>
        </div>
      </div>
    </div>
  );
};
