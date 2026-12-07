import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Plus,
  Search,
  Calendar as CalendarIcon,
  Mail,
  Trash2,
  CheckCircle2,
  Circle,
  Clock,
  LayoutGrid,
  List as ListIcon,
  Flag,
  ArrowRight,
  Zap,
  Hourglass,
  Lightbulb,
  Send,
} from 'lucide-react';
import { GtdBucket, PriorityLevel, TaskItem } from '@/types/email';
import { getTaskGtdBucket } from '../utils/gtdUtils';

interface TasksViewProps {
  tasks: TaskItem[];
  onAddTask: (task: Omit<TaskItem, 'id' | 'createdAt'>) => void;
  onUpdateTask: (id: string, updates: Partial<TaskItem>) => void;
  onDeleteTask: (id: string) => void;
  onOpenSourceEmail?: (emailId: string) => void;
  onSyncTaskToCalendar?: (task: TaskItem) => void;
  gtdMode?: boolean;
  initialGtdFocus?: GtdBucket | null;
  onFollowUpDelegatedTask?: (task: TaskItem) => void;
}

const PRIORITY_STYLES: Record<PriorityLevel, { label: string; badge: string; dot: string }> = {
  high: {
    label: 'Alta',
    badge: 'bg-rose-500/15 text-rose-500 border-rose-500/35',
    dot: 'bg-rose-500',
  },
  medium: {
    label: 'Média',
    badge: 'bg-amber-500/15 text-amber-500 border-amber-500/35',
    dot: 'bg-amber-500',
  },
  low: {
    label: 'Baixa',
    badge: 'bg-[var(--bg-hover)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
    dot: 'bg-slate-400',
  },
};

export const TasksView: React.FC<TasksViewProps> = ({
  tasks,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onOpenSourceEmail,
  onSyncTaskToCalendar,
  gtdMode = false,
  initialGtdFocus = null,
  onFollowUpDelegatedTask,
}) => {
  const [viewMode, setViewMode] = useState<'gtd' | 'kanban' | 'list'>(
    gtdMode || initialGtdFocus ? 'gtd' : 'kanban'
  );
  const [focusedBucket, setFocusedBucket] = useState<GtdBucket | null>(initialGtdFocus);
  const [filterMode, setFilterMode] = useState<'all' | 'open' | 'done' | 'from_email'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Quick-add form
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPriority, setNewPriority] = useState<PriorityLevel>('medium');
  const [newGtdBucket, setNewGtdBucket] = useState<GtdBucket>('next_action');
  const [newDelegatedTo, setNewDelegatedTo] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newDueTime, setNewDueTime] = useState('09:00');
  const [showExtraFields, setShowExtraFields] = useState(false);

  useEffect(() => {
    if (initialGtdFocus) {
      setViewMode('gtd');
      setFocusedBucket(initialGtdFocus);
    }
  }, [initialGtdFocus]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filterMode === 'open' && t.status === 'done') return false;
      if (filterMode === 'done' && t.status !== 'done') return false;
      if (filterMode === 'from_email' && !t.sourceEmailId) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.sourceEmailSubject || '').toLowerCase().includes(q) ||
        (t.sourceEmailSender || '').toLowerCase().includes(q)
      );
    });
  }, [tasks, filterMode, searchQuery]);

  const stats = useMemo(() => {
    const todo = tasks.filter((t) => t.status === 'todo').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
    const done = tasks.filter((t) => t.status === 'done').length;
    const overdue = tasks.filter((t) => {
      if (t.status === 'done' || !t.dueDate) return false;
      const today = new Date().toISOString().slice(0, 10);
      return t.dueDate < today;
    }).length;
    return { todo, inProgress, done, overdue };
  }, [tasks]);

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddTask({
      title: newTitle.trim(),
      description: newDesc.trim() || undefined,
      status: 'todo',
      priority: newPriority,
      gtdBucket: viewMode === 'gtd' ? newGtdBucket : undefined,
      delegatedTo: viewMode === 'gtd' && newGtdBucket === 'waiting' && newDelegatedTo.trim()
        ? newDelegatedTo.trim()
        : undefined,
      dueDate: newDueDate || undefined,
      dueTime: newDueDate ? newDueTime || '09:00' : undefined,
    });
    setNewTitle('');
    setNewDesc('');
    setNewDueDate('');
    setNewDelegatedTo('');
    setNewPriority('medium');
    setShowExtraFields(false);
  };

  const toggleDone = (task: TaskItem) => {
    const nextStatus = task.status === 'done' ? 'todo' : 'done';
    onUpdateTask(task.id, {
      status: nextStatus,
      completedAt: nextStatus === 'done' ? new Date().toISOString() : undefined,
    });
  };

  const cycleStatus = (task: TaskItem) => {
    const order: TaskItem['status'][] = ['todo', 'in_progress', 'done'];
    const idx = order.indexOf(task.status);
    const next = order[(idx + 1) % order.length];
    onUpdateTask(task.id, {
      status: next,
      completedAt: next === 'done' ? new Date().toISOString() : undefined,
    });
  };

  const renderTaskCard = (task: TaskItem) => {
    const prio = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.medium;
    const today = new Date().toISOString().slice(0, 10);
    const isOverdue = Boolean(task.dueDate && task.dueDate < today && task.status !== 'done');

    return (
      <div
        key={task.id}
        className={`group rounded-xl border p-3.5 transition-all bg-[var(--bg-card)] shadow-2xs hover:shadow-sm ${
          task.status === 'done'
            ? 'border-[var(--border-subtle)] opacity-70'
            : isOverdue
            ? 'border-rose-500/45 bg-rose-500/5'
            : 'border-[var(--border-subtle)] hover:border-[var(--border-highlight)]'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <button
            type="button"
            onClick={() => toggleDone(task)}
            className={`mt-0.5 shrink-0 transition-colors cursor-pointer ${
              task.status === 'done'
                ? 'text-emerald-500'
                : 'text-[var(--text-muted)] hover:text-[var(--accent-primary)]'
            }`}
            title={task.status === 'done' ? 'Marcar como pendente' : 'Concluir tarefa'}
          >
            {task.status === 'done' ? (
              <CheckCircle2 className="w-4.5 h-4.5" />
            ) : (
              <Circle className="w-4.5 h-4.5" />
            )}
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <p
                className={`text-xs font-semibold leading-snug ${
                  task.status === 'done'
                    ? 'line-through text-[var(--text-muted)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {task.title}
              </p>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${prio.badge}`}
              >
                <Flag className="w-2.5 h-2.5" />
                {prio.label}
              </span>
            </div>

            {task.description && (
              <p className="text-[11px] text-[var(--text-secondary)] mt-1 line-clamp-2">
                {task.description}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
              {task.dueDate && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                    isOverdue
                      ? 'bg-rose-500/15 text-rose-500 border-rose-500/35'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <Clock className="w-2.5 h-2.5" />
                  {task.dueDate.split('-').reverse().join('/')}
                  {task.dueTime ? ` às ${task.dueTime}` : ''}
                </span>
              )}

              {task.sourceEmailId && (
                <button
                  type="button"
                  onClick={() => onOpenSourceEmail?.(task.sourceEmailId!)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-500/15 text-sky-500 border border-sky-500/35 hover:bg-sky-500/25 transition-colors max-w-[200px] truncate cursor-pointer"
                  title={`Abrir e-mail de origem: ${task.sourceEmailSubject || ''}`}
                >
                  <Mail className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">
                    {task.sourceEmailSender || task.sourceEmailSubject || 'Ver E-mail'}
                  </span>
                </button>
              )}

              {task.syncedToCalendar && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-500 border border-emerald-500/35">
                  <CalendarIcon className="w-2.5 h-2.5" />
                  No Calendário
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => cycleStatus(task)}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
                title="Avançar etapa"
              >
                <ArrowRight className="w-3 h-3" />
                <span>
                  {task.status === 'todo'
                    ? 'Mover para Em andamento'
                    : task.status === 'in_progress'
                    ? 'Concluir'
                    : 'Reabrir'}
                </span>
              </button>

              <div className="flex items-center gap-1">
                {onSyncTaskToCalendar && !task.syncedToCalendar && (
                  <button
                    type="button"
                    onClick={() => onSyncTaskToCalendar(task)}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-[var(--bg-hover)] rounded transition-colors cursor-pointer"
                    title="Adicionar prazo ao Calendário"
                  >
                    <CalendarIcon className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteTask(task.id)}
                  className="p-1 text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/15 rounded transition-colors cursor-pointer"
                  title="Excluir tarefa"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)] overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast)] flex items-center justify-center shadow-xs">
            <CheckSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-[var(--text-primary)]">Tarefas & Pendências</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {stats.todo} a fazer · {stats.inProgress} em andamento · {stats.done} concluída(s)
              {stats.overdue > 0 ? ` · ${stats.overdue} atrasada(s)` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar tarefas..."
              className="pl-8 pr-3 py-1.5 text-xs bg-[var(--bg-input)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-lg focus:outline-none focus:border-[var(--border-highlight)] w-48"
            />
          </div>

          <div className="flex items-center bg-[var(--bg-app)] p-0.5 rounded-lg border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => {
                setViewMode('gtd');
                setFocusedBucket(null);
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'gtd'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>GTD</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ListIcon className="w-3.5 h-3.5" />
              <span>Lista</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick Create + Filter Bar */}
      <div className="px-6 py-3 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] space-y-2.5 shrink-0">
        <form onSubmit={handleQuickCreate} className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onFocus={() => setShowExtraFields(true)}
              placeholder="Nova tarefa... (ex.: Enviar contrato revisado para cliente)"
              className="flex-1 min-w-[240px] px-3 py-2 text-xs bg-[var(--bg-input)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-lg focus:outline-none focus:border-[var(--border-highlight)]"
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as PriorityLevel)}
              className="px-2.5 py-2 text-xs bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg focus:outline-none focus:border-[var(--border-highlight)]"
              title="Prioridade"
            >
              <option value="high">Alta</option>
              <option value="medium">Média</option>
              <option value="low">Baixa</option>
            </select>
            {viewMode === 'gtd' && (
              <select
                value={newGtdBucket}
                onChange={(e) => setNewGtdBucket(e.target.value as GtdBucket)}
                className="px-2.5 py-2 text-xs bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg focus:outline-none focus:border-[var(--border-highlight)]"
                title="Raia GTD"
              >
                <option value="next_action">Próxima Ação</option>
                <option value="waiting">Aguardando Resposta</option>
                <option value="someday">Algum Dia / Talvez</option>
              </select>
            )}
            {viewMode === 'gtd' && newGtdBucket === 'waiting' && (
              <input
                type="text"
                value={newDelegatedTo}
                onChange={(e) => setNewDelegatedTo(e.target.value)}
                placeholder="Responsável (e-mail/nome)"
                className="px-2.5 py-2 text-xs bg-[var(--bg-input)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-lg w-44 focus:outline-none focus:border-[var(--border-highlight)]"
              />
            )}
            <input
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              className="px-2.5 py-2 text-xs bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg focus:outline-none focus:border-[var(--border-highlight)]"
              title="Prazo"
            />
            {newDueDate && (
              <input
                type="time"
                value={newDueTime}
                onChange={(e) => setNewDueTime(e.target.value)}
                className="px-2 py-2 text-xs bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-lg focus:outline-none focus:border-[var(--border-highlight)]"
                title="Horário"
              />
            )}
            <button
              type="submit"
              disabled={!newTitle.trim()}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-[var(--accent-contrast)] text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar</span>
            </button>
          </div>
          {showExtraFields && (
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Notas ou detalhes opcionais..."
              className="w-full px-3 py-1.5 text-xs bg-[var(--bg-input)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-lg focus:outline-none focus:border-[var(--border-highlight)]"
            />
          )}
        </form>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'open', label: 'Pendentes' },
              { id: 'done', label: 'Concluídas' },
              { id: 'from_email', label: 'Vindas de E-mail' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                filterMode === f.id
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] border-transparent'
                  : 'bg-[var(--bg-app)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {filteredTasks.length === 0 ? (
          <div className="max-w-md mx-auto mt-12 text-center bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-8">
            <CheckSquare className="w-10 h-10 text-[var(--text-muted)] mx-auto mb-3" />
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Nenhuma tarefa encontrada</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Crie uma tarefa acima ou clique em <strong>Criar Tarefa</strong> ao abrir qualquer e-mail.
            </p>
          </div>
        ) : viewMode === 'gtd' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            {(
              [
                { key: 'next_action', title: 'Próximas Ações', color: 'bg-amber-500', icon: Zap },
                { key: 'waiting', title: 'Aguardando Resposta', color: 'bg-sky-500', icon: Hourglass },
                { key: 'someday', title: 'Algum Dia / Talvez', color: 'bg-violet-500', icon: Lightbulb },
                { key: 'done', title: 'Concluídas', color: 'bg-emerald-500', icon: CheckCircle2 },
              ] as const
            ).map((col) => {
              const colItems = filteredTasks.filter((t) => getTaskGtdBucket(t) === col.key);
              const isHighlighted = focusedBucket && col.key === focusedBucket;
              return (
                <div
                  key={col.key}
                  className={`rounded-2xl p-3 space-y-2.5 min-h-[260px] border transition-colors ${
                    isHighlighted
                      ? 'bg-[var(--selection-bg)] border-[var(--selection-border)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${col.color}`} />
                      <h3 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                        {col.title}
                      </h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-secondary)]">
                      {colItems.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {colItems.map((task) => (
                      <div key={task.id} className="space-y-1.5">
                        {renderTaskCard(task)}
                        {col.key === 'waiting' && (
                          <div className="flex items-center justify-between gap-1.5 px-1">
                            {task.delegatedTo ? (
                              <span className="text-[11px] text-[var(--text-secondary)] truncate">
                                Com: <strong className="text-[var(--text-primary)]">{task.delegatedTo}</strong>
                              </span>
                            ) : (
                              <span className="text-[11px] text-[var(--text-muted)]">Aguardando retorno</span>
                            )}
                            {onFollowUpDelegatedTask && (
                              <button
                                type="button"
                                onClick={() => onFollowUpDelegatedTask(task)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 border border-amber-500/35 text-[11px] font-semibold shrink-0 transition-colors cursor-pointer"
                              >
                                <Send className="w-3 h-3" />
                                Cobrar agora
                              </button>
                            )}
                          </div>
                        )}
                        {col.key === 'someday' && (
                          <div className="flex justify-end px-1">
                            <button
                              type="button"
                              onClick={() => onUpdateTask(task.id, { gtdBucket: 'next_action' })}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--accent-primary)]/15 hover:bg-[var(--accent-primary)]/25 text-[var(--accent-primary)] border border-[var(--accent-primary)]/35 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Zap className="w-3 h-3" />
                              Mover para Próximas Ações
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === 'kanban' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            {(
              [
                { key: 'todo', title: 'A Fazer', color: 'bg-slate-400' },
                { key: 'in_progress', title: 'Em Andamento', color: 'bg-blue-500' },
                { key: 'done', title: 'Concluídas', color: 'bg-emerald-500' },
              ] as const
            ).map((col) => {
              const colItems = filteredTasks.filter((t) => t.status === col.key);
              return (
                <div
                  key={col.key}
                  className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-3 space-y-2.5 min-h-[260px]"
                >
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${col.color}`} />
                      <h3 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                        {col.title}
                      </h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-secondary)]">
                      {colItems.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {colItems.map(renderTaskCard)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="max-w-none space-y-2.5">
            {filteredTasks.map(renderTaskCard)}
          </div>
        )}
      </div>
    </div>
  );
};
