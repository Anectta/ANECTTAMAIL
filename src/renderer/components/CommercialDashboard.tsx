import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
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
import type { EmailItem } from '@/types/email';
import type { AccountSettings } from '@/types/settings';
import {
  buildThreads,
  formatDuration,
  periodWindow,
  trendPct,
  type BusinessHours,
  type DashContext,
  type DashRange,
} from '../utils/dashboardMetrics';
import {
  boxStats,
  buildLeads,
  computeCommercial,
  computeRadar,
  detectCommercialAccounts,
  loadCommercialAccounts,
  portalStats,
  saveCommercialAccounts,
  sellerRanking,
  type RadarKind,
} from '../utils/commercialMetrics';
import { card, loadNumber, nf, pctLabel, saveNumber, TargetSelect, Trend } from './dashboardUi';

const SPEED_KEY = 'anectta_dashboard_speed_target_min';
const SPEED_TARGETS = [15, 30, 60, 120, 240];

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
  emails: EmailItem[];
  accounts: AccountSettings[];
  defaultAccountId: string;
  rangeDays: DashRange;
  businessHours: BusinessHours;
  wonIds: Set<string>;
  onDrillDown: (label: string, ids: string[]) => void;
}

/** Aba Comercial do Dashboard: funil de cotações, speed-to-lead, radar, vendedores e caixas. */
export const CommercialDashboard: React.FC<Props> = ({
  emails,
  accounts,
  defaultAccountId,
  rangeDays,
  businessHours,
  wonIds,
  onDrillDown,
}) => {
  const [boxes, setBoxes] = useState<string[]>(() => {
    const saved = loadCommercialAccounts();
    if (saved) return saved;
    const detected = detectCommercialAccounts(accounts);
    return detected.length > 0 ? detected : accounts.map((a) => a.id);
  });
  const [speedTargetMin, setSpeedTargetMin] = useState(() => loadNumber(SPEED_KEY, SPEED_TARGETS, 15));
  const toggleBox = (id: string) => {
    const next = boxes.includes(id) ? boxes.filter((b) => b !== id) : [...boxes, id];
    setBoxes(next);
    saveCommercialAccounts(next);
  };

  const c = useMemo(() => {
    const now = Date.now();
    const ctx: DashContext = {
      now,
      myAddresses: new Set(accounts.map((a) => (a.email || '').trim().toLowerCase()).filter(Boolean)),
    };
    const boxSet = new Set(boxes);
    const leads = buildLeads(buildThreads(emails, ctx, defaultAccountId), boxSet, wonIds);
    const win = periodWindow(rangeDays, now);
    const prevWin = rangeDays === 0 ? null : periodWindow(rangeDays, now, 1);
    return {
      now,
      cur: computeCommercial(leads, win, now, businessHours),
      prev: prevWin ? computeCommercial(leads, prevWin, now, businessHours) : null,
      radar: computeRadar(leads, now, businessHours, speedTargetMin * 60_000, formatDuration),
      sellers: sellerRanking(leads, win, businessHours).slice(0, 8),
      boxes: boxStats(leads, boxes, win, now),
      portals: portalStats(leads, win),
    };
  }, [emails, accounts, defaultAccountId, rangeDays, businessHours, wonIds, boxes, speedTargetMin]);

  const { cur, prev } = c;
  const speedOk = cur.speedAvgMs !== null && cur.speedAvgMs <= speedTargetMin * 60_000;
  const coolingTotal = cur.coolingIds.length + cur.vacuumIds.length;
  const funnel = [
    { label: 'Leads / Cotações Recebidas', n: cur.leads, color: 'bg-blue-600' },
    { label: 'Propostas Enviadas (c/ anexo ou termos)', n: cur.proposals, color: 'bg-sky-600' },
    { label: 'Em Negociação (réplicas)', n: cur.negotiation, color: 'bg-amber-500' },
    { label: 'Pedidos Fechados (PO / Aprovado)', n: cur.closed, color: 'bg-emerald-500' },
  ];
  const funnelMax = Math.max(1, cur.leads);
  const accName = (id: string) => {
    const a = accounts.find((x) => x.id === id);
    return a ? a.email : id;
  };

  return (
    <div className="space-y-5">
      {/* Caixas comerciais consideradas */}
      <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
        <span className="font-semibold text-slate-500 mr-1">Caixas comerciais:</span>
        {accounts.map((a) => {
          const on = boxes.includes(a.id);
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => toggleBox(a.id)}
              className={`px-2 py-0.5 rounded-md border font-semibold transition-colors ${
                on ? 'bg-brand-50 border-brand-300 text-brand-700' : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600'
              }`}
              title={on ? 'Tirar das caixas comerciais' : 'Incluir nas caixas comerciais'}
            >
              {a.email}
            </button>
          );
        })}
      </div>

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
            disabled={cur.awaitingQuote === 0}
            onClick={() => onDrillDown('Cotações aguardando orçamento', cur.awaitingQuoteIds)}
            className="text-[11px] text-slate-400 hover:text-brand-600 disabled:hover:text-slate-400 disabled:cursor-default text-left"
          >
            {nf(cur.awaitingQuote)} aguardando orçamento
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
            <span className="text-2xl font-bold text-slate-900">{cur.speedAvgMs === null ? '—' : formatDuration(cur.speedAvgMs)}</span>
            <Trend pct={trendPct(cur.speedAvgMs, prev?.speedAvgMs ?? null)} goodWhenUp={false} />
          </div>
          <p className="text-[11px] text-slate-400 flex items-center gap-1 flex-wrap">
            Meta: &lt;
            <TargetSelect
              value={speedTargetMin}
              options={SPEED_TARGETS}
              title="Mudar a meta de speed-to-lead"
              onChange={(v) => {
                setSpeedTargetMin(v);
                saveNumber(SPEED_KEY, v);
              }}
            />
            {cur.speedAvgMs !== null && (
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
          <p className="text-[11px] text-slate-400">{pctLabel(cur.servedPct)} das cotações atendidas</p>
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
            <span className="text-2xl font-bold text-slate-900">{pctLabel(cur.conversionPct, 1)}</span>
            <Trend
              pct={trendPct(
                cur.conversionPct === null ? null : Math.round(cur.conversionPct * 10),
                prev?.conversionPct == null ? null : Math.round(prev.conversionPct * 10)
              )}
              goodWhenUp
            />
          </div>
          <p className="text-[11px] text-slate-400">
            {nf(cur.closed)} pedidos fechados ({nf(cur.closedPortal)} portal · {nf(cur.closedDirect)} direto)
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
              disabled={cur.coolingIds.length === 0}
              onClick={() => onDrillDown('Orçamentos esfriando (48–72h)', cur.coolingIds)}
              className="text-amber-600 disabled:text-slate-400 disabled:cursor-default hover:underline"
            >
              {nf(cur.coolingIds.length)} esfriando (48–72h)
            </button>
            <button
              type="button"
              disabled={cur.vacuumIds.length === 0}
              onClick={() => onDrillDown('Vácuo comercial (> 72h)', cur.vacuumIds)}
              className="text-rose-600 disabled:text-slate-400 disabled:cursor-default hover:underline"
            >
              {nf(cur.vacuumIds.length)} em vácuo (&gt; 72h)
            </button>
          </p>
        </div>
      </div>

      {/* 2.2 Funil + Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className={`lg:col-span-2 ${card} p-5 space-y-4`}>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Briefcase className="w-4 h-4 text-brand-600" />
            Funil de Cotações por E-mail (Etapas Automáticas)
          </h2>
          <div className="grid grid-cols-4 gap-1.5 items-end h-44">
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
            <Radar className="w-4 h-4 text-brand-600" />
            Radar de Oportunidades
          </h2>
          {c.radar.length === 0 ? (
            <p className="text-[11px] text-slate-400 py-6 text-center">Nenhuma oportunidade pedindo ação agora.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {c.radar.map((ev) => {
                const s = RADAR_STYLE[ev.kind];
                return (
                  <li key={`${ev.kind}-${ev.emailId}`}>
                    <button
                      type="button"
                      onClick={() => onDrillDown(`Radar: ${ev.name}`, [ev.emailId])}
                      className="w-full flex items-start gap-2 py-2 text-left hover:bg-slate-50 rounded-lg px-1"
                    >
                      <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${s.dot}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-slate-800 truncate">{ev.name}</span>
                        <span className="block text-[10px] text-slate-500 truncate" title={ev.detail}>
                          {ev.detail}
                        </span>
                      </span>
                      <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${s.badge}`}>{s.label}</span>
                      <span className="text-[10px] text-slate-400 shrink-0 w-10 text-right">{timeLabel(ev.ts, c.now)}</span>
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

      {/* 2.3 Vendedores + Caixas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${card} p-5 space-y-3`}>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-brand-600" />
            Ranking Comercial por Vendedor / Operador
          </h2>
          {c.sellers.length === 0 ? (
            <p className="text-[11px] text-slate-400 py-4 text-center">Nenhuma proposta enviada no período.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {c.sellers.map((s, i) => (
                <li key={s.key} className="flex items-center gap-2 py-2">
                  <span className="w-5 text-[11px] font-bold text-slate-400">{i + 1}º</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-slate-800 truncate">{s.name}</span>
                    <span className="block text-[10px] text-slate-500 truncate">{s.email}</span>
                  </span>
                  <span className="text-[11px] text-slate-600 shrink-0 text-right">
                    <strong>{nf(s.proposals)}</strong> propostas | SLA: {s.speedAvgMs === null ? '—' : formatDuration(s.speedAvgMs)} | Conv:{' '}
                    {pctLabel(s.conversionPct)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[10px] text-slate-400">
            Vendedor = nome e endereço de quem enviou a proposta. Numa caixa compartilhada com um só nome, todos aparecem juntos.
          </p>
        </div>

        <div className={`${card} p-5 space-y-3`}>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-brand-600" />
            Volume & Gargalos por Caixa Comercial
          </h2>
          {c.boxes.length === 0 && c.portals.length === 0 ? (
            <p className="text-[11px] text-slate-400 py-4 text-center">Marque acima quais caixas são comerciais.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {c.boxes.map((b) => (
                <li key={b.accountId} className="flex items-center gap-2 py-2">
                  <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-slate-800 truncate">{accName(b.accountId)}</span>
                    <span className="block text-[10px] text-slate-500">
                      {nf(b.leads)} cotações | {nf(b.unansweredIds.length)} sem resposta | {nf(b.agingIds.length)} &gt; 48h
                    </span>
                  </span>
                  {b.agingIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onDrillDown(`Cotações sem resposta > 48h · ${accName(b.accountId)}`, b.agingIds)}
                      className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700 hover:bg-rose-100 shrink-0"
                    >
                      {nf(b.agingIds.length)} &gt; 48h
                    </button>
                  )}
                </li>
              ))}
              {c.portals.map((p) => (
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
      </div>
    </div>
  );
};
