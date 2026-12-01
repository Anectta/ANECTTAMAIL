import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

/**
 * Registra um erro da tela no arquivo renderer-errors.log (pasta de dados do app), para
 * podermos achar a causa depois. Nunca lança erro.
 */
export function reportRendererError(where: string, error: unknown, componentStack?: string): void {
  try {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error(`[alloM@il] erro em ${where}:`, err, componentStack || '');
    void window.electronAPI?.logRendererError?.({
      where,
      message: String(err.message || err).slice(0, 2000),
      stack: String(err.stack || '').slice(0, 6000),
      componentStack: String(componentStack || '').slice(0, 6000),
    });
  } catch {
    // o registro nunca pode derrubar o app
  }
}

interface Props {
  /** Onde fica (vai para o registro): "app", "leitura do e-mail"... */
  name: string;
  /** Ao mudar (ex.: outro e-mail aberto), a área tenta mostrar de novo sozinha. */
  resetKey?: string | number;
  /** "screen": tela inteira (com Recarregar) · "pane": só a área afetada (com Tentar de novo). */
  variant?: 'screen' | 'pane';
  children: React.ReactNode;
}

interface State {
  error: Error | null;
  /** Último resetKey visto: quando muda (outro e-mail), a área tenta de novo. */
  prevResetKey?: string | number;
}

/**
 * Proteção contra tela preta: se algo dentro dela der erro ao desenhar, mostra um aviso com
 * "Tentar de novo"/"Recarregar" (em vez de apagar o app inteiro) e grava o erro no registro.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { error: null, prevResetKey: props.resetKey };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    // Outro e-mail (ou outra tela): tenta mostrar de novo
    if (props.resetKey !== state.prevResetKey) return { prevResetKey: props.resetKey, error: null };
    return null;
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportRendererError(this.props.name, error, info.componentStack || undefined);
  }

  private retry = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;

    if (this.props.variant === 'screen') {
      return (
        <div className="fixed inset-0 flex items-center justify-center p-6 bg-slate-950 text-slate-200">
          <div className="max-w-md w-full rounded-2xl border border-amber-500/30 bg-slate-900 p-6 space-y-3 text-center shadow-2xl">
            <AlertTriangle className="w-8 h-8 mx-auto text-amber-400" />
            <p className="text-base font-bold text-white">O alloM@il encontrou um problema ao mostrar a tela.</p>
            <p className="text-sm text-slate-400">
              Seus e-mails estão salvos. Clique em Recarregar para voltar. O erro foi registrado para correção.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold"
            >
              <RotateCw className="w-4 h-4" />
              Recarregar
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex-1 flex items-center justify-center p-6 text-slate-300">
        <div className="max-w-sm w-full rounded-xl border border-amber-500/30 bg-slate-900/80 p-5 space-y-3 text-center">
          <AlertTriangle className="w-7 h-7 mx-auto text-amber-400" />
          <p className="text-sm font-bold text-white">Não foi possível mostrar esta parte da tela.</p>
          <p className="text-xs text-slate-400">O restante do app continua funcionando. O erro foi registrado para correção.</p>
          <button
            type="button"
            onClick={this.retry}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Tentar de novo
          </button>
        </div>
      </div>
    );
  }
}
