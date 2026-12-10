import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  HardDrive,
  HelpCircle,
  Inbox,
  LayoutGrid,
  LifeBuoy,
  Lightbulb,
  Maximize2,
  Minimize2,
  Pencil,
  Rocket,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  HELP_ARTICLES,
  HELP_CATEGORIES,
  HELP_FAQS,
  HELP_START_HERE,
  HelpAction,
  HelpArticle,
  HelpBlock,
  getHelpArticle,
  getHelpCategory,
} from '@/help/helpContent';
import { normalizeHelpText, searchHelp } from '@/help/helpSearch';
import type { HelpTarget } from '@/help/helpTargets';

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  start: Rocket,
  accounts: Server,
  read: Inbox,
  write: Pencil,
  astro: Sparkles,
  ai: Cpu,
  security: ShieldCheck,
  calendar: CalendarDays,
  apps: LayoutGrid,
  backup: HardDrive,
  trouble: Wrench,
};

const WIDE_KEY = 'allomail.help.wide';
const FEEDBACK_KEY = 'allomail.help.feedback';

type View =
  | { screen: 'home' }
  | { screen: 'category'; id: string }
  | { screen: 'article'; id: string };

interface HelpCenterProps {
  isOpen: boolean;
  onClose: () => void;
  /** Executa a ação de um artigo (abrir uma aba das Configurações, o assistente de conta etc.). */
  onAction: (action: HelpAction) => void;
  /** Abre um e-mail para o suporte; `topic` é a pesquisa ou o artigo em que o usuário estava. */
  onContactSupport: (topic?: string) => void;
  /** Pedido de navegação (F1 contextual, ícone "?" de uma tela, "Como resolver"); `nonce` muda a cada pedido. */
  request?: (HelpTarget & { nonce: number }) | null;
  /** Abre por cima das janelas (Configurações, Regras, assistente, nova mensagem) em vez de ao lado da lista. */
  elevated?: boolean;
}

/** Converte [[tecla]] e **negrito** em elementos. */
const renderInline = (text: string): React.ReactNode[] =>
  text.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith('[[') && part.endsWith(']]')) {
      return (
        <kbd
          key={i}
          className="inline-block min-w-[1.4em] px-1.5 py-px mx-px rounded-md border border-b-2 border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[var(--text-primary)] text-[11px] font-semibold text-center align-baseline"
        >
          {part.slice(2, -2)}
        </kbd>
      );
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });

/** Destaca os termos pesquisados, ignorando acentos e maiúsculas. */
const highlight = (text: string, terms: string[]): React.ReactNode => {
  if (terms.length === 0) return text;
  // Mapa: posição no texto normalizado -> posição no texto original.
  let normalized = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const n = normalizeHelpText(text[i]);
    for (let k = 0; k < n.length; k += 1) {
      normalized += n[k];
      map.push(i);
    }
  }
  const marks = new Array(text.length).fill(false);
  for (const term of terms) {
    let from = 0;
    while (term && from <= normalized.length) {
      const at = normalized.indexOf(term, from);
      if (at < 0) break;
      for (let j = at; j < at + term.length; j += 1) marks[map[j]] = true;
      from = at + term.length;
    }
  }
  const out: React.ReactNode[] = [];
  let buf = '';
  let inMark = false;
  const flush = (key: number) => {
    if (!buf) return;
    out.push(
      inMark ? (
        <mark key={key} className="bg-[color-mix(in_srgb,var(--accent-primary)_25%,transparent)] text-inherit rounded-sm px-px">
          {buf}
        </mark>
      ) : (
        <React.Fragment key={key}>{buf}</React.Fragment>
      )
    );
    buf = '';
  };
  for (let i = 0; i < text.length; i += 1) {
    if (marks[i] !== inMark) {
      flush(i);
      inMark = marks[i];
    }
    buf += text[i];
  }
  flush(text.length);
  return out;
};

const loadFeedback = (): Record<string, 'yes' | 'no'> => {
  try {
    return JSON.parse(localStorage.getItem(FEEDBACK_KEY) || '{}') || {};
  } catch {
    return {};
  }
};

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
    {children}
  </h3>
);

const ArticleBlock: React.FC<{ block: HelpBlock }> = ({ block }) => {
  if (block.type === 'p') {
    return <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">{renderInline(block.text)}</p>;
  }
  if (block.type === 'steps') {
    return (
      <ol className="space-y-2.5">
        {block.items.map((item, i) => (
          <li key={i} className="flex gap-3">
            <span className="mt-px w-6 h-6 shrink-0 rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast,#fff)] text-xs font-bold flex items-center justify-center">
              {i + 1}
            </span>
            <span className="text-[13px] leading-relaxed text-[var(--text-primary)]">{renderInline(item)}</span>
          </li>
        ))}
      </ol>
    );
  }
  if (block.type === 'list') {
    return (
      <ul className="space-y-1.5">
        {block.items.map((item, i) => (
          <li key={i} className="flex gap-2 text-[13px] leading-relaxed text-[var(--text-primary)]">
            <span className="mt-2 w-1.5 h-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" aria-hidden="true" />
            <span>{renderInline(item)}</span>
          </li>
        ))}
      </ul>
    );
  }
  const isTip = block.type === 'tip';
  const Icon = isTip ? Lightbulb : AlertTriangle;
  return (
    <div
      className={`flex gap-2.5 rounded-xl border px-3 py-2.5 ${
        isTip ? 'border-emerald-500/35 bg-emerald-500/10' : 'border-amber-500/40 bg-amber-500/10'
      }`}
    >
      <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${isTip ? 'text-emerald-500' : 'text-amber-500'}`} />
      <p className="text-[13px] leading-relaxed text-[var(--text-primary)]">{renderInline(block.text)}</p>
    </div>
  );
};

export const HelpCenter: React.FC<HelpCenterProps> = ({
  isOpen,
  onClose,
  onAction,
  onContactSupport,
  request,
  elevated = false,
}) => {
  const [history, setHistory] = useState<View[]>([{ screen: 'home' }]);
  const [query, setQuery] = useState('');
  const [activeResult, setActiveResult] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Record<string, 'yes' | 'no'>>(loadFeedback);
  const [wide, setWide] = useState(() => localStorage.getItem(WIDE_KEY) === '1');
  const searchRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const view = history[history.length - 1];

  useEffect(() => {
    if (isOpen) requestAnimationFrame(() => searchRef.current?.focus());
  }, [isOpen]);

  // Pedido de navegação vindo de fora (F1 contextual, "?" de uma tela, "Como resolver").
  useEffect(() => {
    if (!request) return;
    if (request.articleId && getHelpArticle(request.articleId)) {
      setQuery('');
      setHistory([{ screen: 'home' }, { screen: 'article', id: request.articleId }]);
    } else if (request.categoryId && getHelpCategory(request.categoryId)) {
      setQuery('');
      setHistory([{ screen: 'home' }, { screen: 'category', id: request.categoryId }]);
    } else if (request.query) {
      setHistory([{ screen: 'home' }]);
      setQuery(request.query);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.nonce]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [view, query]);

  const results = useMemo(() => searchHelp(query), [query]);
  const terms = useMemo(
    () => normalizeHelpText(query).split(/[^a-z0-9]+/).filter((t) => t.length > 1),
    [query]
  );
  const isSearching = query.trim().length > 0;

  useEffect(() => setActiveResult(0), [query]);

  const countByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of HELP_ARTICLES) map[a.categoryId] = (map[a.categoryId] || 0) + 1;
    return map;
  }, []);

  if (!isOpen) return null;

  const go = (next: View) => {
    setQuery('');
    setHistory((prev) => [...prev, next]);
  };
  const openArticle = (id: string) => go({ screen: 'article', id });
  const goBack = () => {
    if (isSearching) {
      setQuery('');
      return;
    }
    setHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };
  const goHome = () => {
    setQuery('');
    setHistory([{ screen: 'home' }]);
  };

  const toggleWide = () => {
    setWide((prev) => {
      localStorage.setItem(WIDE_KEY, prev ? '0' : '1');
      return !prev;
    });
  };

  const vote = (articleId: string, value: 'yes' | 'no') => {
    const next = { ...feedback, [articleId]: value };
    setFeedback(next);
    try {
      localStorage.setItem(FEEDBACK_KEY, JSON.stringify(next));
    } catch {
      /* armazenamento cheio: o voto vale só nesta sessão */
    }
  };

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isSearching) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveResult((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveResult((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[activeResult]) {
      e.preventDefault();
      openArticle(results[activeResult].id);
    }
  };

  const onPanelKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (isSearching) setQuery('');
    else onClose();
  };

  const showBack = isSearching || history.length > 1;

  const articleRow = (a: HelpArticle, opts?: { showCategory?: boolean; active?: boolean }) => (
    <button
      key={a.id}
      type="button"
      onClick={() => openArticle(a.id)}
      className={`w-full text-left rounded-xl px-3 py-2.5 flex items-center gap-3 transition-colors ${
        opts?.active ? 'bg-[var(--bg-hover)]' : 'hover:bg-[var(--bg-hover)]'
      }`}
    >
      <span className="flex-1 min-w-0">
        {opts?.showCategory && (
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)] mb-0.5">
            {getHelpCategory(a.categoryId)?.name}
          </span>
        )}
        <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
          {opts?.showCategory ? highlight(a.title, terms) : a.title}
        </span>
        <span className="block text-xs text-[var(--text-secondary)] leading-snug mt-0.5">
          {opts?.showCategory ? highlight(a.summary, terms) : a.summary}
        </span>
      </span>
      <ChevronRight className="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
    </button>
  );

  const renderHome = () => (
    <div className="space-y-6">
      <section>
        <SectionTitle>Comece por aqui</SectionTitle>
        <div className={`grid gap-2 ${wide ? 'grid-cols-4' : 'grid-cols-2'}`}>
          {HELP_START_HERE.map((id) => getHelpArticle(id))
            .filter((a): a is HelpArticle => Boolean(a))
            .map((a) => {
              const Icon = CATEGORY_ICONS[a.categoryId] || HelpCircle;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => openArticle(a.id)}
                  className="text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--accent-primary)] p-3 flex flex-col gap-2 transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-[color-mix(in_srgb,var(--accent-primary)_15%,transparent)] text-[var(--accent-primary)] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="text-[13px] font-semibold leading-snug text-[var(--text-primary)]">{a.title}</span>
                </button>
              );
            })}
        </div>
      </section>

      <section>
        <SectionTitle>Navegar por categoria</SectionTitle>
        <div className={`grid gap-1 ${wide ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {HELP_CATEGORIES.map((c) => {
            const Icon = CATEGORY_ICONS[c.id] || HelpCircle;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => go({ screen: 'category', id: c.id })}
                className="text-left rounded-xl px-2.5 py-2 min-h-[44px] flex items-center gap-2.5 hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Icon className="w-4 h-4 shrink-0 text-[var(--accent-primary)]" />
                <span className="flex-1 text-[13px] leading-tight text-[var(--text-primary)]">{c.name}</span>
                <span className="text-[11px] text-[var(--text-secondary)]">{countByCategory[c.id] || 0}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle>Perguntas frequentes</SectionTitle>
        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {HELP_FAQS.map((f, i) => {
            const open = openFaq === i;
            return (
              <div key={f.question}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenFaq(open ? null : i)}
                  className="w-full text-left py-3 px-1 flex items-center gap-2 text-[13px] text-[var(--text-primary)]"
                >
                  <span className="flex-1">{f.question}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 text-[var(--text-secondary)] transition-transform ${open ? 'rotate-180' : ''}`}
                  />
                </button>
                {open && (
                  <div className="pb-3 px-1 space-y-2">
                    <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">{f.answer}</p>
                    {f.articleId && (
                      <button
                        type="button"
                        onClick={() => openArticle(f.articleId!)}
                        className="text-xs font-semibold text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1"
                      >
                        Ler o artigo completo <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );

  const renderCategory = (id: string) => {
    const cat = getHelpCategory(id);
    if (!cat) return null;
    const Icon = CATEGORY_ICONS[cat.id] || HelpCircle;
    const articles = HELP_ARTICLES.filter((a) => a.categoryId === cat.id);
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[color-mix(in_srgb,var(--accent-primary)_15%,transparent)] text-[var(--accent-primary)] flex items-center justify-center">
            <Icon className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">{cat.name}</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {cat.description} · {articles.length} artigos
            </p>
          </div>
        </div>
        <div className="space-y-0.5">{articles.map((a) => articleRow(a))}</div>
      </div>
    );
  };

  const renderArticle = (id: string) => {
    const article = getHelpArticle(id);
    if (!article) return null;
    const cat = getHelpCategory(article.categoryId);
    const voted = feedback[article.id];
    return (
      <article className="space-y-4">
        <nav aria-label="Caminho" className="text-xs text-[var(--text-secondary)] flex items-center gap-1 flex-wrap">
          <button type="button" onClick={goHome} className="hover:text-[var(--text-primary)] hover:underline">
            Ajuda
          </button>
          <ChevronRight className="w-3 h-3" />
          {cat && (
            <button
              type="button"
              onClick={() => go({ screen: 'category', id: cat.id })}
              className="hover:text-[var(--text-primary)] hover:underline"
            >
              {cat.name}
            </button>
          )}
        </nav>
        <header className="space-y-1">
          <h2 className="text-lg font-bold leading-snug text-[var(--text-primary)]">{article.title}</h2>
          <p className="text-[13px] text-[var(--text-secondary)]">{article.summary}</p>
        </header>

        <div className="space-y-3.5">
          {article.blocks.map((b, i) => (
            <ArticleBlock key={i} block={b} />
          ))}
        </div>

        {article.actions && article.actions.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {article.actions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => {
                  if (action.kind === 'support') onContactSupport(article.title);
                  else onAction(action);
                }}
                className="h-9 px-3 rounded-xl border border-[var(--accent-primary)] text-[var(--accent-primary)] hover:bg-[color-mix(in_srgb,var(--accent-primary)_10%,transparent)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                {action.label}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>
        )}

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2.5">
          {voted ? (
            <p className="text-xs text-[var(--text-secondary)]">
              {voted === 'yes' ? (
                'Obrigado! Que bom que ajudou.'
              ) : (
                <>
                  Obrigado pelo retorno.{' '}
                  <button
                    type="button"
                    onClick={() => onContactSupport(article.title)}
                    className="font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    Conte ao suporte o que faltou
                  </button>
                  .
                </>
              )}
            </p>
          ) : (
            <div className="flex items-center gap-2">
              <span className="flex-1 text-xs text-[var(--text-primary)]">Este artigo ajudou?</span>
              {(['yes', 'no'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => vote(article.id, v)}
                  className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-primary)]"
                >
                  {v === 'yes' ? 'Sim' : 'Não'}
                </button>
              ))}
            </div>
          )}
        </div>

        {article.related && article.related.length > 0 && (
          <section>
            <SectionTitle>Artigos relacionados</SectionTitle>
            <div className="space-y-0.5">
              {article.related
                .map((r) => getHelpArticle(r))
                .filter((a): a is HelpArticle => Boolean(a))
                .map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openArticle(a.id)}
                    className="w-full text-left rounded-lg px-2.5 py-2 text-[13px] text-[var(--accent-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    {a.title}
                  </button>
                ))}
            </div>
          </section>
        )}
      </article>
    );
  };

  const renderSearch = () => (
    <div className="space-y-2">
      <p className="text-xs text-[var(--text-secondary)]" aria-live="polite">
        {results.length === 1 ? '1 resultado' : `${results.length} resultados`}
      </p>
      {results.length > 0 ? (
        <div className="space-y-0.5">
          {results.map((a, i) => articleRow(a, { showCategory: true, active: i === activeResult }))}
        </div>
      ) : (
        <div className="text-center py-10 px-4 flex flex-col items-center gap-2.5">
          <Search className="w-9 h-9 text-[var(--text-muted)]" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">Nada encontrado para “{query.trim()}”</p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Tente outras palavras ou fale com a nossa equipe. Sua pesquisa vai junto na mensagem.
          </p>
          <button
            type="button"
            onClick={() => onContactSupport(query.trim())}
            className="mt-1 h-9 px-4 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-contrast,#fff)] text-xs font-semibold"
          >
            Falar com o suporte
          </button>
        </div>
      )}
    </div>
  );

  return (
    <aside
      aria-label="Central de Ajuda"
      onKeyDown={onPanelKeyDown}
      className={`${
        elevated ? 'fixed top-0 right-0 bottom-0 z-[80]' : 'relative shrink-0 h-full'
      } flex flex-col overflow-hidden border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[-12px_0_32px_rgba(0,0,0,0.25)]`}
      style={{ width: wide ? 720 : 420, maxWidth: '60vw' }}
    >
      <div className="app-no-drag px-4 pt-4 pb-3 border-b border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center gap-2">
          {showBack && (
            <button
              type="button"
              onClick={goBack}
              aria-label="Voltar"
              title="Voltar"
              className="w-8 h-8 rounded-lg flex items-center justify-center bg-[var(--bg-hover)] hover:opacity-80"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div className="flex-1 min-w-0">
            <h1 className="text-[15px] font-bold leading-tight">Central de Ajuda</h1>
            <p className="text-[11px] text-[var(--text-secondary)]">Guias, tutoriais e respostas rápidas</p>
          </div>
          <button
            type="button"
            onClick={toggleWide}
            aria-label={wide ? 'Reduzir painel' : 'Expandir painel'}
            title={wide ? 'Reduzir painel' : 'Expandir painel'}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {wide ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Central de Ajuda"
            title="Fechar (Esc)"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <label className="flex items-center gap-2 h-10 px-3 rounded-xl border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] bg-[var(--bg-input)]">
          <Search className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" />
          <span className="sr-only">Pesquisar na ajuda</span>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder="Pesquisar: senha de app, spam, backup…"
            className="flex-1 min-w-0 bg-transparent outline-none text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          <kbd className="px-1.5 py-px rounded-md border border-[var(--border-subtle)] text-[10px] font-semibold text-[var(--text-secondary)]">
            F1
          </kbd>
        </label>
      </div>

      <div ref={bodyRef} className="flex-1 overflow-y-auto custom-scroll px-4 py-4">
        {isSearching
          ? renderSearch()
          : view.screen === 'home'
          ? renderHome()
          : view.screen === 'category'
          ? renderCategory(view.id)
          : renderArticle(view.id)}
      </div>

      <div className="px-4 py-3 border-t border-[var(--border-subtle)] flex items-center gap-3">
        <LifeBuoy className="w-5 h-5 shrink-0 text-[var(--accent-primary)]" />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold">Não achou o que procurava?</p>
          <p className="text-[11px] text-[var(--text-secondary)]">Nossa equipe responde por e-mail.</p>
        </div>
        <button
          type="button"
          onClick={() => onContactSupport(isSearching ? query.trim() : undefined)}
          className="h-9 px-3 rounded-xl bg-[var(--bg-hover)] hover:opacity-85 text-xs font-semibold"
        >
          Falar com o suporte
        </button>
      </div>
    </aside>
  );
};
