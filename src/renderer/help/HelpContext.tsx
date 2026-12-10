import { createContext, useContext } from 'react';
import type { HelpTarget } from './helpTargets';

/**
 * Ponto único para abrir a Central de Ajuda de qualquer componente
 * (sem passar funções de tela em tela). O App fornece o valor real.
 */
export interface HelpContextValue {
  /** Abre a Central; com `target`, já entra no artigo, categoria ou pesquisa indicados. */
  openHelp: (target?: HelpTarget) => void;
}

export const HelpContext = createContext<HelpContextValue>({ openHelp: () => {} });

export const useHelp = (): HelpContextValue => useContext(HelpContext);
