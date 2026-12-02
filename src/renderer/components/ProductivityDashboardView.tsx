import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  Clock,
  Flame,
  FolderOpen,
  Gauge,
  Inbox,
  Mail,
  Newspaper,
  Repeat,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Tags,
  Target,
  TrendingDown,
  TrendingUp,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { EmailItem, TaskItem } from '@/types/email';
import { AccountSettings } from '@/types/settings';
import { SenderAvatar } from './SenderAvatar';
import { CommercialDashboard, SPEED_TARGETS } from './CommercialDashboard';
import { card, loadNumber, nf, pctLabel, saveNumber, TargetSelect, Trend } from './dashboardUi';
import {
  HEAT_BANDS,
  HEAT_DAYS,
  TOPICS,
  formatDuration,
  healthScore,
  loadBusinessHours,
  loadLeftInboxAt,
  saveBusinessHours,
  trendPct,
  type BusinessHours,
  type DashRange,
} from '../utils/dashboardMetrics';
import { detectCommercialAccounts, loadCommercialAccounts, saveCommercialAccounts } from '../utils/commercialMetrics';
import {
  buildSnapshot,
  computeLocalModels,
  consolidate,
  isSnapshot,
  lastSevenDays,
  mergeGeneral,
  mergeNow,
  mergeOperatorPeriods,
  rangeKeyOf,
  slugify,
  snapshotId,
  upcomingEventsCount,
  type Cnt,
  type GeneralPeriod,
  type MetricsSnapshot,
  type OperatorPeriod,
} from '../utils/dashboardModel';
import { loadSentHere } from '../utils/sentHere';

/** Configuração da rede deste computador (Configurações → Sincronização & Rede). */
export interface DashboardNetSync {
  enabled: boolean;
  profile: 'colaborador' | 'gestor';
  operatorName: string;
  operatorEmail: string;
  host: string;
  uncPath: string;
  lastWriteAt?: number;
  lastWriteOk?: boolean;
  lastError?: string;
}

interface ProductivityDashboardViewProps {
  emails: EmailItem[];
  tasks: TaskItem[];
  accounts: AccountSettings[];
  /** Conta dos e-mails antigos que não têm conta gravada. */
  defaultAccountId?: string;
  offlineQueueCount?: number;
  onFilterBySender?: (senderEmail: string) => void;
  onOpenModule?: (module: 'mail' | 'calendar' | 'tasks') => void;
  /** Clique para agir: abre a Caixa de Entrada só com estes e-mails. */
  onDrillDown?: (label: string, ids: string[]) => void;
  /** E-mails marcados à mão como pedido fechado (aba Comercial). */
  wonIds?: Set<string>;
  /** Sincronização de métricas pela rede local (perfil Gestor ganha o seletor da equipe). */
  netSync?: DashboardNetSync | null;
}

type DashView = { kind: 'me' } | { kind: 'team' } | { kind: 'member'; id: string };
const SPEED_KEY = 'anectta_dashboard_speed_target_min';
const ONLINE_MS = 2 * 3_600_000;

/** Gestor: lê os arquivos da equipe na pasta da rede (ao abrir e a cada 2 minutos). */
function useTeamSnapshots(enabled: boolean) {
  const [state, setState] = useState<{
    snapshots: MetricsSnapshot[];
    files: number;
    /** Criptografados para outra chave (não abrem neste PC). */
    otherKey: number;
    /** Arquivos sem criptografia (versão antiga do app). */
    plain: number;
    error?: string;
    readAt?: number;
    loading: boolean;
  }>({ snapshots: [], files: 0, otherKey: 0, plain: 0, loading: false });
  const reload = useCallback(async () => {
    const api = window.electronAPI;
    if (!enabled || !api?.netSyncReadTeam) return;
    setState((s) => ({ ...s, loading: true }));
    try {
      const r = await api.netSyncReadTeam();
      const snapshots = r.files.map((f) => f.data).filter(isSnapshot);
      setState({
        snapshots,
        files: r.files.length,
        otherKey: (r.otherKey || 0) + (r.invalid || 0),
        plain: r.plain || 0,
        error: r.ok ? undefined : r.error,
        readAt: Date.now(),
        loading: false,
      });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: (err as Error)?.message || 'Falha ao ler a pasta da rede.' }));
    }
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    void reload();
    const t = window.setInterval(() => void reload(), 120_000);
    return () => window.clearInterval(t);
  }, [enabled, reload]);
  return { ...state, reload };
}

const agoLabel = (ts?: number) => {
  if (!ts) return '—';
  const min = Math.round((Date.now() - ts) / 60_000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)} h`;
  return `há ${Math.round(min / 1440)} d`;
};

const NO_WON = new Set<string>();

const SLA_TARGET_KEY = 'anectta_dashboard_sla_target_min';
const SLA_TARGETS = [60, 120, 180, 240, 480, 1440];
const TAB_KEY = 'anectta_dashboard_tab_v1';
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const HOURS = Array.from({ length: 25 }, (_, i) => i);

const bhLabel = (bh: BusinessHours) => {
  const d = [...bh.days].sort();
  const days = d.join() === '1,2,3,4,5' ? 'Seg–Sex' : d.join() === '0,1,2,3,4,5,6' ? 'Todos os dias' : d.map((x) => WEEKDAYS[x]).join(', ');
  return `${days}, ${String(bh.start).padStart(2, '0')}h–${String(bh.end).padStart(2, '0')}h`;
};

export const ProductivityDashboardView: React.FC<ProductivityDashboardViewProps> = ({
  emails,
  tasks,
  accounts,
  defaultAccountId = '',
  onFilterBySender,
  onOpenModule,
  onDrillDown,
  wonIds = NO_WON,
  netSync = null,
}) => {
  const [tab, setTab] = useState<'geral' | 'comercial'>(() => {
    try {
      return localStorage.getItem(TAB_KEY) === 'comercial' ? 'comercial' : 'geral';
    } catch {
      return 'geral';
    }
  });
  const changeTab = (t: 'geral' | 'comercial') => {
    setTab(t);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {
      /* só não lembra */
    }
  };
  const [rangeDays, setRangeDays] = useState<DashRange>(30);
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  const [slaTargetMin, setSlaTargetMin] = useState<number>(() => loadNumber(SLA_TARGET_KEY, SLA_TARGETS, 180));
  const [businessHours, setBusinessHours] = useState<BusinessHours>(loadBusinessHours);
  const [bhOpen, setBhOpen] = useState(false);
  const updateBh = (next: BusinessHours) => {
    if (next.end <= next.start || next.days.length === 0) return;
    setBusinessHours(next);
    saveBusinessHours(next);
  };
  const defaultAcc = defaultAccountId || accounts[0]?.id || '';
  const rk = rangeKeyOf(rangeDays);

  // ----- Visão do gestor: Minhas métricas / Toda a equipe / um colaborador -----
  const isManager = Boolean(netSync?.enabled && netSync.profile === 'gestor');
  const [view, setView] = useState<DashView>({ kind: 'me' });
  const [viewOpen, setViewOpen] = useState(false);
  const [includeMine, setIncludeMine] = useState(false);
  const team = useTeamSnapshots(isManager);
  const myId = netSync ? `${slugify(netSync.operatorName)}__${netSync.host}` : '';
  const effectiveView: DashView = isManager ? view : { kind: 'me' };

  // ----- Aba Comercial: caixas comerciais e meta de speed-to-lead deste computador -----
  const [boxes, setBoxes] = useState<string[]>(() => {
    const saved = loadCommercialAccounts();
    if (saved) return saved;
    const detected = detectCommercialAccounts(accounts);
    return detected.length > 0 ? detected : accounts.map((a) => a.id);
  });
  const toggleBox = (id: string) => {
    const next = boxes.includes(id) ? boxes.filter((b) => b !== id) : [...boxes, id];
    setBoxes(next);
    saveCommercialAccounts(next);
  };
  const [speedTargetMin, setSpeedTargetMin] = useState(() => loadNumber(SPEED_KEY, SPEED_TARGETS, 15));

  // Dados deste computador (com os ids para o clique para agir)
  const local = useMemo(() => {
    const now = Date.now();
    return computeLocalModels({
      emails,
      tasks,
      accounts,
      defaultAccountId: defaultAcc,
      now,
      ranges: [rangeDays],
      businessHours,
      leftInboxAt: loadLeftInboxAt(),
      wonIds,
      commercialAccountIds: new Set(boxes),
      speedTargetMs: speedTargetMin * 60_000,
      sentHereIds: loadSentHere(),
      upcomingEvents: upcomingEventsCount(now),
      operator: {
        name: netSync?.operatorName || '',
        email: netSync?.operatorEmail || '',
        slug: slugify(netSync?.operatorName || ''),
        host: netSync?.host || '',
      },
      withIds: true,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emails, tasks, accounts, defaultAcc, rangeDays, businessHours, wonIds, boxes, speedTargetMin, netSync?.operatorName, netSync?.operatorEmail, netSync?.host]);

  const selected = useMemo(() => {
    if (effectiveView.kind === 'me') return { accounts: local.accounts, operators: [local.operator], canDrill: true };
    if (effectiveView.kind === 'member') {
      const s = team.snapshots.find((x) => snapshotId(x) === effectiveView.id);
      return { accounts: s?.accounts || [], operators: s ? [s.operator] : [], canDrill: false };
    }
    // Equipe: o arquivo deste gestor na pasta fica de fora; com a caixinha marcada, entram os dados ao vivo
    const others = team.snapshots.filter((s) => snapshotId(s) !== myId);
    const mine = includeMine ? [buildSnapshot(local, { profile: 'gestor', now: Date.now() })] : [];
    const c = consolidate([...others, ...mine]);
    return { accounts: c.accounts, operators: c.operators, canDrill: false };
  }, [effectiveView, local, team.snapshots, includeMine, myId]);

  const filterAccount = accountFilter ? selected.accounts.find((a) => a.key === accountFilter) || null : null;

  const m = useMemo(() => {
    const now = Date.now();
    const accs = accountFilter ? selected.accounts.filter((a) => a.key === accountFilter) : selected.accounts;
    const curList = accs.map((a) => a.general[rk]?.cur).filter((x): x is GeneralPeriod => Boolean(x));
    const prevList = accs.map((a) => a.general[rk]?.prev).filter((x): x is GeneralPeriod => Boolean(x));
    const g = mergeGeneral(curList);
    const gp = rangeDays === 0 || prevList.length === 0 ? null : mergeGeneral(prevList);
    const ops = selected.operators;
    const opCur = mergeOperatorPeriods(ops.map((o) => o.ranges[rk]?.cur).filter((x): x is OperatorPeriod => Boolean(x)));
    const opPrevList = ops.map((o) => o.ranges[rk]?.prev).filter((x): x is OperatorPeriod => Boolean(x));
    const opPrev = opPrevList.length ? mergeOperatorPeriods(opPrevList) : null;
    const nowM = mergeNow(accs.map((a) => a.now));

    const toPeriod = (p: GeneralPeriod, op: OperatorPeriod | null) => ({
      received: p.received,
      sent: p.sent,
      unreadReceived: p.unreadReceived,
      slaAvgMs: p.slaN > 0 ? p.slaSum / p.slaN : null,
      fcrThreads: p.fcr,
      fcrEligible: p.fcrEligible,
      fcrPct: p.fcrEligible > 0 ? (p.fcr / p.fcrEligible) * 100 : null,
      reopenPct: p.replied > 0 ? (p.reopened / p.replied) * 100 : null,
      actionable: p.actionable,
      resolved: p.resolved,
      waiting: p.waiting,
      overdue: p.overdue,
      pingPong: p.pingPong,
      resolutionPct: p.actionable > 0 ? (p.resolved.n / p.actionable) * 100 : null,
      backlog: p.backlog,
      tasksDone: op?.tasksDone ?? 0,
    });

    const byDay = new Map(nowM.days.map((d) => [d.key, d]));
    const days = lastSevenDays(now).map((d) => ({ ...d, received: byDay.get(d.key)?.received || 0, sent: byDay.get(d.key)?.sent || 0 }));
    const totalTasks = ops.reduce((s, o) => s + o.tasksTotal, 0);
    const doneTasks = ops.reduce((s, o) => s + o.tasksDone, 0);
    const taskRate = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 100;
    const heatMax = Math.max(0, ...g.heat.flat());

    return {
      cur: toPeriod(g, opCur),
      prev: gp ? toPeriod(gp, opPrev) : null,
      unreadInbox: nowM.unreadInbox,
      readRate: nowM.inboxTotal > 0 ? Math.round(((nowM.inboxTotal - nowM.unreadInbox) / nowM.inboxTotal) * 100) : 100,
      priority: g.triage.priority,
      newsletters: g.triage.newsletters,
      notifications: g.triage.notifications,
      days,
      maxDayVol: Math.max(1, ...days.map((d) => Math.max(d.received, d.sent))),
      topics: {
        total: g.topicsTotal,
        topics: TOPICS.map((t) => ({
          id: t.id,
          label: t.label,
          count: g.topics[t.id].n,
          pct: g.topicsTotal > 0 ? Math.round((g.topics[t.id].n / g.topicsTotal) * 100) : 0,
          cnt: g.topics[t.id],
        })),
        urgent: g.urgent,
      },
      heat: { grid: g.heat, max: heatMax },
      senders: g.senders,
      accountStats: selected.accounts.map((a) => {
        const p = a.general[rk]?.cur;
        return { id: a.key, name: a.name, email: a.email, total: (p?.received || 0) + (p?.sent || 0), unread: a.now.unreadInbox, aging: a.now.aging };
      }),
      totalTasks,
      doneTasks,
      taskRate,
      upcomingEvents: ops.reduce((s, o) => s + o.upcomingEvents, 0),
      health: healthScore({
        overdueThreads: nowM.overdueNow,
        unreadInbox: nowM.unreadInbox,
        overdueTasks: ops.reduce((s, o) => s + o.tasksOverdue, 0),
      }),
      operatorRows: ops
        .map((o) => ({ o, p: o.ranges[rk]?.cur }))
        .sort((a, b) => (b.p?.sent || 0) - (a.p?.sent || 0)),
    };
  }, [selected, accountFilter, rk, rangeDays]);

  const { cur, prev } = m;
  const triageTotal = Math.max(1, m.priority + m.newsletters + m.notifications);
  const maxSenderCount = Math.max(1, m.senders[0]?.count || 1);
  const slaOk = cur.slaAvgMs !== null && cur.slaAvgMs <= slaTargetMin * 60_000;
  const canDrill = selected.canDrill;
  const drill = (label: string, c: Cnt | string[] | undefined) => {
    const ids = Array.isArray(c) ? c : c?.ids || [];
    if (!canDrill || ids.length === 0) return;
    onDrillDown?.(filterAccount ? `${label} · ${filterAccount.name}` : label, ids);
  };
  const resolvedN = cur.resolved.n;
  const waitingN = cur.waiting.n;
  const overdueN = cur.overdue.n;
  const actionableN = Math.max(1, cur.actionable);
  const share = (n: number) => Math.round((n / actionableN) * 100);
  const reopenHigh = cur.reopenPct !== null && cur.reopenPct > 10;
  const viewLabel =
    effectiveView.kind === 'me'
      ? 'Minhas métricas (individual)'
      : effectiveView.kind === 'team'
      ? `Toda a equipe (${team.snapshots.filter((s) => snapshotId(s) !== myId).length + (includeMine ? 1 : 0)})`
      : (() => {
          const s = team.snapshots.find((x) => snapshotId(x) === (effectiveView as { id: string }).id);
          return s ? s.operator.name || s.operator.slug : 'Colaborador';
        })();

  return (
    <div className="flex-1 flex flex-col bg-slate-50 overflow-y-auto">
      {/* Cabeçalho */}
      <div className="px-6 py-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-xs">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">Dashboard de Produtividade & Estatísticas</h1>
            <p className="text-xs text-slate-500">
              {tab === 'comercial'
                ? 'Visão Comercial & Vendas: funil de cotações, speed-to-lead e propostas — calculado no seu computador.'
                : 'Volume, agilidade (SLA), qualidade (FCR), fila e tópicos dos seus e-mails — calculado no seu computador.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isManager && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setViewOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700"
                title="Escolher de quem são as métricas"
              >
                <UserRound className="w-3.5 h-3.5" />
                Visualização: {viewLabel}
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {viewOpen && (
                <>
                  <div className="fixed inset-0 z-[60]" onClick={() => setViewOpen(false)} />
                  <div className="absolute left-0 top-full mt-1.5 z-[61] w-80 max-h-[70vh] overflow-y-auto rounded-xl bg-white border border-slate-200 shadow-xl p-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setView({ kind: 'me' });
                        setAccountFilter(null);
                        setViewOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg flex items-start gap-2 hover:bg-slate-50 ${effectiveView.kind === 'me' ? 'bg-slate-100' : ''}`}
                    >
                      <Check className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${effectiveView.kind === 'me' ? 'text-brand-600' : 'opacity-0'}`} />
                      <span>
                        <span className="block font-semibold text-slate-800">Minhas métricas (individual)</span>
                        <span className="block text-[10px] text-slate-500">
                          {netSync?.operatorName || 'Este computador'}
                          {netSync?.operatorEmail ? ` · ${netSync.operatorEmail}` : ''}
                        </span>
                      </span>
                    </button>
                    <div className={`rounded-lg ${effectiveView.kind === 'team' ? 'bg-slate-100' : ''}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setView({ kind: 'team' });
                          setAccountFilter(null);
                          setViewOpen(false);
                        }}
                        className="w-full text-left px-2.5 pt-2 pb-1 rounded-lg flex items-start gap-2 hover:bg-slate-50"
                      >
                        <Check className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${effectiveView.kind === 'team' ? 'text-brand-600' : 'opacity-0'}`} />
                        <span className="font-semibold text-slate-800 flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" /> Toda a equipe ({team.snapshots.filter((s) => snapshotId(s) !== myId).length} usuários)
                        </span>
                      </button>
                      <label className="flex items-center gap-1.5 pl-8 pb-2 text-[11px] text-slate-600 cursor-pointer">
                        <input type="checkbox" checked={includeMine} onChange={(e) => setIncludeMine(e.target.checked)} />
                        Incluir minhas métricas no total
                      </label>
                    </div>
                    <p className="px-2.5 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-t border-slate-100 mt-1">
                      Colaboradores (rede local)
                    </p>
                    {team.snapshots.filter((s) => snapshotId(s) !== myId).length === 0 ? (
                      <p className="px-2.5 py-2 text-[11px] text-slate-400">
                        {team.error || 'Nenhum arquivo de colaborador na pasta ainda.'}
                      </p>
                    ) : (
                      team.snapshots
                        .filter((s) => snapshotId(s) !== myId)
                        .sort((a, b) => (a.operator.name || a.operator.slug).localeCompare(b.operator.name || b.operator.slug, 'pt-BR'))
                        .map((s) => {
                          const id = snapshotId(s);
                          const active = effectiveView.kind === 'member' && effectiveView.id === id;
                          const stale = Date.now() - s.generatedAt > ONLINE_MS;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => {
                                setView({ kind: 'member', id });
                                setAccountFilter(null);
                                setViewOpen(false);
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-start gap-2 hover:bg-slate-50 ${active ? 'bg-slate-100' : ''}`}
                            >
                              <Check className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${active ? 'text-brand-600' : 'opacity-0'}`} />
                              <span className="min-w-0">
                                <span className="block font-semibold text-slate-800 truncate">{s.operator.name || s.operator.slug}</span>
                                <span className="block text-[10px] text-slate-500 truncate">
                                  {s.operator.accounts.join(' · ')} — {s.operator.host}
                                  <span className={stale ? ' text-amber-600' : ''}> · {agoLabel(s.generatedAt)}</span>
                                </span>
                              </span>
                            </button>
                          );
                        })
                    )}
                    <p className="px-2.5 pt-2 pb-1 text-[10px] text-slate-400 border-t border-slate-100 mt-1 flex items-center gap-1">
                      <FolderOpen className="w-3 h-3" /> Sincronizado via {netSync?.uncPath}
                    </p>
                  </div>
                </>
              )}
            </div>
          )}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            {(
              [
                { val: 'geral', label: 'Geral' },
                { val: 'comercial', label: 'Comercial' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => changeTab(opt.val)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  tab === opt.val ? 'bg-brand-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setBhOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:text-slate-900"
              title="Horário comercial usado no SLA e no speed-to-lead"
            >
              <Clock className="w-3.5 h-3.5" />
              {bhLabel(businessHours)}
            </button>
            {bhOpen && (
              <>
                <div className="fixed inset-0 z-[60]" onClick={() => setBhOpen(false)} />
                <div className="absolute right-0 top-full mt-1.5 z-[61] w-64 p-3 rounded-xl bg-white border border-slate-200 shadow-xl space-y-2.5">
                  <p className="text-[11px] font-bold text-slate-700">Horário comercial (SLA e speed-to-lead)</p>
                  <div className="flex flex-wrap gap-1">
                    {WEEKDAYS.map((d, i) => {
                      const on = businessHours.days.includes(i);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            updateBh({
                              ...businessHours,
                              days: on ? businessHours.days.filter((x) => x !== i) : [...businessHours.days, i].sort(),
                            })
                          }
                          className={`px-1.5 py-0.5 rounded-md border text-[11px] font-semibold ${
                            on ? 'bg-brand-50 border-brand-300 text-brand-700' : 'bg-white border-slate-200 text-slate-400'
                          }`}
                        >
                          {d}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                    Das
                    <select
                      value={businessHours.start}
                      onChange={(e) => updateBh({ ...businessHours, start: Number(e.target.value) })}
                      className="border border-slate-200 rounded-md px-1 py-0.5 text-[11px] bg-white text-slate-700 cursor-pointer"
                      style={{ colorScheme: 'light' }}
                    >
                      {HOURS.slice(0, 24).map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}h
                        </option>
                      ))}
                    </select>
                    às
                    <select
                      value={businessHours.end}
                      onChange={(e) => updateBh({ ...businessHours, end: Number(e.target.value) })}
                      className="border border-slate-200 rounded-md px-1 py-0.5 text-[11px] bg-white text-slate-700 cursor-pointer"
                      style={{ colorScheme: 'light' }}
                    >
                      {HOURS.slice(1).map((h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}h
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-[10px] text-slate-400">E-mails de madrugada ou do fim de semana só contam a partir da abertura.</p>
                </div>
              </>
            )}
          </div>
          {tab === 'geral' && filterAccount && (
            <span className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-lg bg-brand-50 border border-brand-200 text-[11px] font-semibold text-brand-700">
              Conta: {filterAccount.name}
              <button
                type="button"
                onClick={() => setAccountFilter(null)}
                className="p-0.5 rounded hover:bg-brand-100"
                title="Ver todas as contas"
                aria-label="Ver todas as contas"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            {(
              [
                { val: 7, label: '7 dias' },
                { val: 30, label: '30 dias' },
                { val: 0, label: 'Tudo' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setRangeDays(opt.val)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  rangeDays === opt.val ? 'bg-white text-brand-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {tab === 'comercial' ? (
        <div className="p-6 max-w-none w-full">
          <CommercialDashboard
            models={selected.accounts}
            operators={selected.operators}
            teamView={effectiveView.kind !== 'me'}
            rangeDays={rangeDays}
            local={canDrill}
            allAccounts={accounts}
            boxes={boxes}
            onToggleBox={toggleBox}
            speedTargetMin={speedTargetMin}
            onSpeedTargetChange={(v) => {
              setSpeedTargetMin(v);
              saveNumber(SPEED_KEY, v);
            }}
            onDrillDown={(label, c) => drill(label, c)}
          />
        </div>
      ) : (
      <div className="p-6 space-y-5 max-w-none w-full">
        {/* 1. KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
          <div className={`${card} p-4 space-y-2`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Recebidos / Enviados</span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Mail className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-bold text-slate-900">{nf(cur.received)}</span>
              <span className="text-xs font-semibold text-emerald-600 flex items-center gap-0.5">
                <Send className="w-3 h-3" /> {nf(cur.sent)} enviados
              </span>
              <Trend pct={trendPct(cur.received, prev?.received ?? null)} goodWhenUp />
            </div>
            <p className="text-[11px] text-slate-400">
              Taxa de leitura na Caixa: <strong className="text-slate-700">{m.readRate}%</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenModule?.('mail')}
            className={`${card} text-left hover:border-brand-300 p-4 space-y-2 transition-colors`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Não Lidos na Caixa</span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <Inbox className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-bold text-slate-900">{nf(m.unreadInbox)}</span>
              <Trend pct={trendPct(cur.unreadReceived, prev?.unreadReceived ?? null)} goodWhenUp={false} />
            </div>
            <p className="text-[11px] text-slate-400">
              {m.unreadInbox === 0 ? 'Parabéns! Caixa de entrada em dia.' : 'Clique para abrir a Caixa de Entrada'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenModule?.('tasks')}
            className={`${card} text-left hover:border-indigo-300 p-4 space-y-2 transition-colors`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Tarefas Concluídas</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckSquare className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-bold text-slate-900">
                {m.doneTasks}/{m.totalTasks}
              </span>
              <span className="text-xs font-semibold text-emerald-600">{m.taskRate}%</span>
              <Trend pct={trendPct(cur.tasksDone, prev?.tasksDone ?? null)} goodWhenUp />
            </div>
            <p className="text-[11px] text-slate-400">Gerenciar tarefas no Kanban/Lista</p>
          </button>

          <button
            type="button"
            onClick={() => onOpenModule?.('calendar')}
            className={`${card} text-left hover:border-violet-300 p-4 space-y-2 transition-colors`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Agenda (Próximos 7 dias)</span>
              <div className="w-8 h-8 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">{m.upcomingEvents}</span>
              <span className="text-xs font-semibold text-violet-600">compromisso(s)</span>
            </div>
            <p
              className="text-[11px] text-slate-400 flex items-center gap-1 flex-wrap"
              title={`Saúde da Caixa = 100 − atrasos > 48h (${m.health.penalties.overdue}) − não lidos (${m.health.penalties.unread}) − tarefas vencidas (${m.health.penalties.tasks})`}
            >
              <ShieldCheck className={`w-3 h-3 ${m.health.score >= 80 ? 'text-emerald-500' : 'text-amber-500'}`} />
              Saúde da Caixa: <strong className="text-slate-700">{m.health.score}/100</strong>
              <span className={m.health.score >= 80 ? 'text-emerald-600' : 'text-amber-600'}>({m.health.reason})</span>
            </p>
          </button>

          <div className={`${card} p-4 space-y-2`}>
            <div className="flex items-center justify-between">
              <span
                className="text-xs font-semibold text-slate-500"
                title={`Tempo médio entre o 1º e-mail do cliente na conversa e a 1ª resposta da equipe, contando só o horário comercial (${bhLabel(businessHours)})`}
              >
                Tempo Médio de Resposta (SLA)
              </span>
              <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-bold text-slate-900">
                {cur.slaAvgMs === null ? '—' : formatDuration(cur.slaAvgMs)}
              </span>
              <Trend pct={trendPct(cur.slaAvgMs, prev?.slaAvgMs ?? null)} goodWhenUp={false} />
            </div>
            <p className="text-[11px] text-slate-400 flex items-center gap-1 flex-wrap">
              <Target className="w-3 h-3" />
              Meta: &lt;
              <TargetSelect
                value={slaTargetMin}
                options={SLA_TARGETS}
                title="Mudar a meta de tempo de resposta"
                onChange={(v) => {
                  setSlaTargetMin(v);
                  saveNumber(SLA_TARGET_KEY, v);
                }}
              />
              {cur.slaAvgMs !== null && (
                <span className={slaOk ? 'text-emerald-600' : 'text-rose-600'}>| {slaOk ? 'Dentro da meta' : 'Acima da meta'}</span>
              )}
              {cur.slaAvgMs === null && <span>| sem respostas no período</span>}
            </p>
          </div>

          <div className={`${card} p-4 space-y-2`}>
            <div className="flex items-center justify-between">
              <span
                className="text-xs font-semibold text-slate-500"
                title="Conversas com uma única resposta da equipe e sem réplica do cliente em 72h (só entram as respondidas há mais de 72h)"
              >
                Resolução no 1º Contato (FCR)
              </span>
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                <Gauge className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-bold text-slate-900">{pctLabel(cur.fcrPct)}</span>
              <Trend
                pct={trendPct(cur.fcrPct === null ? null : Math.round(cur.fcrPct), prev?.fcrPct == null ? null : Math.round(prev.fcrPct))}
                goodWhenUp
              />
            </div>
            <p className="text-[11px] text-slate-400">
              {cur.fcrEligible > 0
                ? `${nf(cur.fcrThreads)} de ${nf(cur.fcrEligible)} conversas (respondidas há +72h)`
                : 'Nenhuma conversa respondida há mais de 72h'}
            </p>
          </div>
        </div>

        {/* 2. Fluxo diário + Triagem e tópicos */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className={`lg:col-span-2 ${card} p-5 space-y-4`}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-brand-600" />
                  <span>Fluxo de E-mails (Últimos 7 dias)</span>
                </h2>
                <p className="text-[11px] text-slate-500">Comparativo diário de mensagens recebidas e enviadas</p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-semibold">
                <span className="flex items-center gap-1 text-blue-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" /> Recebidos
                </span>
                <span className="flex items-center gap-1 text-emerald-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Enviados
                </span>
              </div>
            </div>
            <div className="h-44 flex items-end justify-between gap-2 pt-4">
              {m.days.map((d) => {
                const recPct = Math.max(4, Math.round((d.received / m.maxDayVol) * 100));
                const sentPct = Math.max(4, Math.round((d.sent / m.maxDayVol) * 100));
                return (
                  <div key={d.key} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <div className="w-full flex items-end justify-center gap-1.5 h-32">
                      <div
                        className="w-4 sm:w-5 rounded-t-md bg-blue-500/90 hover:bg-blue-600 transition-all relative"
                        style={{ height: `${d.received > 0 ? recPct : 3}%` }}
                        title={`${d.received} recebido(s)`}
                      >
                        {d.received > 0 && (
                          <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-[9px] font-bold text-slate-600">{d.received}</span>
                        )}
                      </div>
                      <div
                        className="w-4 sm:w-5 rounded-t-md bg-emerald-500/90 hover:bg-emerald-600 transition-all relative"
                        style={{ height: `${d.sent > 0 ? sentPct : 3}%` }}
                        title={`${d.sent} enviado(s)`}
                      >
                        {d.sent > 0 && (
                          <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-[9px] font-bold text-emerald-700">{d.sent}</span>
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 capitalize">{d.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className={`${card} p-5 space-y-4`}>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Triagem Inteligente & Tópicos</h2>
              <p className="text-[11px] text-slate-500">Distribuição automática das mensagens recebidas no período</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Prioritários', count: m.priority, icon: Sparkles, color: 'text-brand-600' },
                { label: 'Newsletters', count: m.newsletters, icon: Newspaper, color: 'text-amber-600' },
                { label: 'Notificações', count: m.notifications, icon: Bell, color: 'text-sky-600' },
              ].map((b) => (
                <div key={b.label} className="p-2 rounded-xl bg-slate-50 border border-slate-200/80 min-w-0">
                  <div className={`flex items-center gap-1 text-[10px] font-semibold ${b.color}`}>
                    <b.icon className="w-3 h-3 shrink-0" />
                    <span className="truncate">{b.label}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-800 mt-0.5">
                    {nf(b.count)} <span className="text-[10px] font-normal text-slate-400">({Math.round((b.count / triageTotal) * 100)}%)</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-2">
              <h3
                className="text-[11px] font-bold text-slate-700 flex items-center gap-1"
                title="Classificação automática por palavras-chave no assunto e no início do texto, feita no seu computador"
              >
                <Tags className="w-3.5 h-3.5 text-brand-600" />
                Tópicos e Sentimento (Astro)
              </h3>
              {m.topics.total === 0 ? (
                <p className="text-[11px] text-slate-400">Nenhum e-mail de pessoas no período.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {m.topics.topics.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      disabled={t.count === 0}
                      onClick={() => drill(`Tópico: ${t.label}`, t.cnt)}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-slate-50 disabled:hover:bg-transparent disabled:cursor-default text-left"
                      title={t.count > 0 ? `Ver os ${t.count} e-mails de ${t.label}` : undefined}
                    >
                      <span className="text-[11px] font-semibold text-slate-700 truncate">{t.label}</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-brand-50 text-brand-700 shrink-0">{t.pct}%</span>
                    </button>
                  ))}
                </div>
              )}
              {m.topics.urgent.n > 0 && (
                <button
                  type="button"
                  onClick={() => drill('Urgentes / Críticos', m.topics.urgent)}
                  className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                  title="Mensagens com tom de urgência ou insatisfação — clique para ver"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Urgentes / Críticos: {nf(m.topics.urgent.n)}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 3. Remetentes + contas */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${card} p-5 space-y-3`}>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-brand-600" />
              <span>Remetentes Mais Frequentes</span>
            </h2>
            {m.senders.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">Nenhum e-mail no período selecionado.</p>
            ) : (
              <div className="space-y-1.5">
                {m.senders.map((s) => {
                  const pct = Math.round((s.count / maxSenderCount) * 100);
                  const merged = s.addresses.length > 1;
                  return (
                    <button
                      key={s.email}
                      type="button"
                      onClick={() => (merged ? drill(`Remetente: ${s.name}`, s.ids) : onFilterBySender?.(s.email))}
                      className="w-full flex items-center gap-3 p-1.5 rounded-xl hover:bg-slate-50 transition-colors text-left"
                      title={merged ? `${s.name}: ${s.addresses.join(', ')}` : `Pesquisar e-mails de ${s.email}`}
                    >
                      <SenderAvatar name={s.name} email={s.email} avatar={s.avatar} size={30} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 truncate">{s.name}</span>
                          <span className="text-xs font-bold text-brand-600 shrink-0">{nf(s.count)} msgs</span>
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {s.email}
                          {merged && ` · +${s.addresses.length - 1} ${s.addresses.length === 2 ? 'endereço' : 'endereços'}`}
                        </div>
                        <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden mt-1">
                          <div className="h-full bg-brand-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className={`${card} p-5 space-y-3`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-indigo-600" />
                <span>Volume por Conta Conectada</span>
              </h2>
              {m.accountStats.length > 1 && (
                <span className="text-[10px] text-slate-400">Clique numa conta para filtrar o dashboard</span>
              )}
            </div>
            {m.accountStats.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">Nenhuma conta configurada.</p>
            ) : (
              <div className="space-y-2">
                {m.accountStats.map((acc) => {
                  const active = accountFilter === acc.id;
                  return (
                    <div
                      key={acc.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setAccountFilter(active ? null : acc.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setAccountFilter(active ? null : acc.id);
                        }
                      }}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        active ? 'bg-brand-50 border-brand-300' : 'bg-slate-50 border-slate-200/80 hover:border-slate-300'
                      }`}
                      title={active ? 'Ver todas as contas' : `Filtrar o dashboard por ${acc.email}`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">{acc.name}</div>
                        <div className="text-[11px] font-mono text-slate-500 truncate">{acc.email}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                        <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-700">
                          {nf(acc.total)} msgs
                        </span>
                        {acc.unread > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-xs font-bold text-amber-700">
                            {nf(acc.unread)} não lidos
                          </span>
                        )}
                        {acc.aging.n > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              drill(`Não lidos > 48h · ${acc.name}`, acc.aging);
                            }}
                            className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            title="Não lidos parados há mais de 48 horas — clique para ver"
                          >
                            {nf(acc.aging.n)} &gt; 48h
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Equipe / colaborador: o que cada operador fez (envios saídos do computador dele) */}
        {effectiveView.kind !== 'me' && (
          <div className={`${card} p-5 space-y-3`}>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-brand-600" />
              <span>Desempenho por Operador</span>
            </h2>
            {m.operatorRows.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">Nenhum operador nos arquivos da pasta.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {m.operatorRows.map(({ o, p }) => (
                  <li key={`${o.slug}__${o.host}`} className="flex items-center gap-3 py-2">
                    <SenderAvatar name={o.name || o.slug} email={o.email || `${o.slug}@local`} size={28} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-slate-800 truncate">
                        {o.name || o.slug} <span className="font-normal text-slate-400">— {o.host}</span>
                      </span>
                      <span className="block text-[10px] text-slate-500 truncate">{o.accounts.join(' · ')}</span>
                    </span>
                    <span className="text-[11px] text-slate-600 shrink-0 text-right">
                      <strong>{nf(p?.sent || 0)}</strong> enviados | {nf(p?.replies || 0)} respostas | SLA:{' '}
                      {p && p.slaN > 0 ? formatDuration(p.slaSum / p.slaN) : '—'}
                      {p && p.proposals > 0 ? ` | Conv: ${pctLabel((p.closed / p.proposals) * 100)}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[10px] text-slate-400">
              Contas compartilhadas configuradas em vários computadores entram uma vez nos números da caixa (pelo arquivo mais
              recente); envios, respostas e SLA são de cada operador. Os e-mails dos colaboradores não ficam neste computador,
              por isso os selos aqui não abrem a Caixa de Entrada.
            </p>
          </div>
        )}

        {/* 4. Horários de pico + Resolução e backlog */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${card} p-5 space-y-3`}>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-brand-600" />
                  <span>Horários de Pico (Recebimento)</span>
                </h2>
                <p className="text-[11px] text-slate-500">Concentração de e-mails recebidos por dia e faixa horária</p>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                Menor volume
                <span className="w-16 h-2 rounded-full" style={{ background: 'linear-gradient(90deg, rgba(37,99,235,0.08), rgba(37,99,235,1))' }} />
                Maior volume
              </div>
            </div>
            <div className="grid gap-1" style={{ gridTemplateColumns: `32px repeat(${HEAT_BANDS.length}, minmax(0, 1fr))` }}>
              <span />
              {HEAT_BANDS.map((b) => (
                <span key={b.label} className="text-[10px] font-semibold text-slate-500 text-center">
                  {b.label}
                </span>
              ))}
              {HEAT_DAYS.map((day, r) => (
                <React.Fragment key={day}>
                  <span className="text-[10px] font-semibold text-slate-500 self-center">{day}</span>
                  {HEAT_BANDS.map((b, c) => {
                    const v = m.heat.grid[r][c];
                    const alpha = m.heat.max > 0 && v > 0 ? 0.12 + 0.88 * (v / m.heat.max) : 0.05;
                    return (
                      <span
                        key={b.label}
                        className="h-5 rounded"
                        style={{ backgroundColor: `rgba(37, 99, 235, ${alpha.toFixed(3)})` }}
                        title={`${day}, ${b.label}: ${v} e-mail(s)`}
                      />
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className={`${card} p-5 space-y-3`}>
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Target className="w-4 h-4 text-brand-600" />
                <span>Taxa de Resolução & Backlog Líquido (Eficiência)</span>
              </h2>
              <p className="text-[11px] text-slate-500">E-mails de pessoas recebidos no período: tratados, aguardando e atrasados</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4">
              <div className="space-y-3 min-w-0">
                <div className="text-sm font-bold text-slate-800">
                  Taxa de Resolução: <span className="text-brand-700">{pctLabel(cur.resolutionPct)}</span>
                </div>
                <div className="w-full h-3 rounded-full overflow-hidden flex bg-slate-100">
                  {cur.actionable > 0 && (
                    <>
                      <div className="h-full bg-blue-500" style={{ width: `${(resolvedN / actionableN) * 100}%` }} />
                      <div className="h-full bg-amber-400" style={{ width: `${(waitingN / actionableN) * 100}%` }} />
                      <div className="h-full bg-rose-500" style={{ width: `${(overdueN / actionableN) * 100}%` }} />
                    </>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Resolvidos / Respondidos', n: resolvedN, ids: cur.resolved, dot: 'bg-blue-500', text: 'text-blue-700' },
                    { label: 'Aguardando resposta', n: waitingN, ids: cur.waiting, dot: 'bg-amber-400', text: 'text-amber-700' },
                    { label: 'Pendentes > 48h', n: overdueN, ids: cur.overdue, dot: 'bg-rose-500', text: 'text-rose-700' },
                  ].map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      disabled={s.n === 0}
                      onClick={() => drill(s.label, s.ids)}
                      className="text-left p-1.5 rounded-lg hover:bg-slate-50 disabled:hover:bg-transparent disabled:cursor-default min-w-0"
                      title={s.n > 0 ? `Ver os ${s.n} e-mails` : undefined}
                    >
                      <span className="flex items-start gap-1 text-[10px] leading-tight text-slate-500">
                        <span className={`w-2 h-2 mt-0.5 rounded-full shrink-0 ${s.dot}`} />
                        <span>{s.label}</span>
                      </span>
                      <span className="text-sm font-bold text-slate-800">
                        {nf(s.n)} <span className={`text-[11px] font-semibold ${s.text}`}>({share(s.n)}%)</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:w-48 p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div>
                  <div className="text-[11px] font-bold text-slate-700" title="Entradas (e-mails de pessoas recebidos) menos saídas (respondidos ou tirados da Caixa) no período">
                    Backlog Líquido: {cur.backlog > 0 ? '+' : ''}
                    {nf(cur.backlog)} e-mails
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${
                      cur.backlog < 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : cur.backlog > 0
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {cur.backlog < 0 ? <TrendingDown className="w-3 h-3" /> : cur.backlog > 0 ? <TrendingUp className="w-3 h-3" /> : <ArrowRight className="w-3 h-3" />}
                    {cur.backlog < 0 ? 'Fila reduzindo' : cur.backlog > 0 ? 'Fila acumulando' : 'Fila estável'}
                  </span>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {cur.backlog < 0 ? 'Mais saídas que entradas' : cur.backlog > 0 ? 'Mais entradas que saídas' : 'Entradas e saídas iguais'}
                  </p>
                </div>
                <div className="border-t border-slate-200 pt-2">
                  <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1" title="Conversas que você respondeu e o contato escreveu de novo depois">
                    <RotateCcw className="w-3 h-3" />
                    Taxa de Reabertura: {pctLabel(cur.reopenPct, 1)}
                  </div>
                  {cur.reopenPct !== null && (
                    <p className={`text-[10px] mt-0.5 ${reopenHigh ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {reopenHigh ? 'Acima do esperado' : 'Dentro do esperado'}
                    </p>
                  )}
                </div>
                <div className="border-t border-slate-200 pt-2">
                  <button
                    type="button"
                    disabled={cur.pingPong.n === 0}
                    onClick={() => drill('Loops ping-pong (> 6 mensagens em 7 dias)', cur.pingPong)}
                    className="text-[11px] font-bold text-slate-700 flex items-center gap-1 disabled:cursor-default hover:text-brand-700 disabled:hover:text-slate-700 text-left"
                    title="Conversas com mais de 6 mensagens em 7 dias — sinal de que o assunto não está se resolvendo por e-mail"
                  >
                    <Repeat className="w-3 h-3" />
                    Loops ping-pong: {nf(cur.pingPong.n)}
                  </button>
                  <p className={`text-[10px] mt-0.5 ${cur.pingPong.n > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {cur.pingPong.n > 0 ? 'Vale uma ligação ou reunião' : 'Nenhuma conversa travada'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Barra da rede local (só com a sincronização ligada) */}
      {netSync?.enabled && (
        <div className="mt-auto px-6 py-2 bg-white border-t border-slate-200 text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
          <FolderOpen className="w-3.5 h-3.5" />
          <span>
            Rede LAN: <span className="font-mono">{netSync.uncPath}</span>
          </span>
          {isManager && (
            <>
              <span>•</span>
              <span>
                {team.snapshots.filter((s) => Date.now() - s.generatedAt <= ONLINE_MS).length}/{team.snapshots.length} computadores
                atualizados nas últimas 2h
              </span>
              <span>•</span>
              <span>Última leitura da pasta: {agoLabel(team.readAt)}</span>
              {team.error && <span className="text-rose-600">• {team.error}</span>}
              {team.otherKey > 0 && (
                <span className="text-amber-600" title="Esses computadores usam outra chave do gestor: cole a chave pública deste computador neles">
                  • {team.otherKey} arquivo(s) com outra chave
                </span>
              )}
              {team.plain > 0 && <span className="text-amber-600">• {team.plain} sem criptografia (atualize o app nesses PCs)</span>}
            </>
          )}
          <span>•</span>
          <span className={netSync.lastWriteOk === false ? 'text-rose-600' : ''}>
            Envio deste computador: {netSync.lastWriteOk === false ? netSync.lastError || 'falhou (tentando de novo)' : agoLabel(netSync.lastWriteAt)}
          </span>
        </div>
      )}
    </div>
  );
};
