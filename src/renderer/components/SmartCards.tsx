import React from 'react';
import { FileText, Package, Receipt, CalendarDays, ExternalLink } from 'lucide-react';
import type { SmartCard, SmartCardType } from '../utils/smartCardDetector';

interface SmartCardsProps {
  cards: SmartCard[];
  onOpenLink: (href: string) => void;
}

const CARD_STYLES: Record<SmartCardType, {
  bg: string; border: string; accent: string; iconColor: string; tagBg: string; tagText: string; tagBorder: string;
}> = {
  boleto: {
    bg: 'bg-amber-950/30', border: 'border-amber-800/30', accent: 'bg-amber-500',
    iconColor: 'text-amber-400', tagBg: 'bg-amber-900/30', tagText: 'text-amber-300', tagBorder: 'border-amber-800/40',
  },
  rastreio: {
    bg: 'bg-emerald-950/30', border: 'border-emerald-800/30', accent: 'bg-emerald-500',
    iconColor: 'text-emerald-400', tagBg: 'bg-emerald-900/30', tagText: 'text-emerald-300', tagBorder: 'border-emerald-800/40',
  },
  nf: {
    bg: 'bg-blue-950/30', border: 'border-blue-800/30', accent: 'bg-blue-500',
    iconColor: 'text-blue-400', tagBg: 'bg-blue-900/30', tagText: 'text-blue-300', tagBorder: 'border-blue-800/40',
  },
  reuniao: {
    bg: 'bg-violet-950/30', border: 'border-violet-800/30', accent: 'bg-violet-500',
    iconColor: 'text-violet-400', tagBg: 'bg-violet-900/30', tagText: 'text-violet-300', tagBorder: 'border-violet-800/40',
  },
};

const CARD_ICONS: Record<SmartCardType, React.ReactNode> = {
  boleto:  <FileText className="w-4 h-4 shrink-0" />,
  rastreio: <Package className="w-4 h-4 shrink-0" />,
  nf:      <Receipt className="w-4 h-4 shrink-0" />,
  reuniao: <CalendarDays className="w-4 h-4 shrink-0" />,
};

const ACTION_LABELS: Record<SmartCardType, string> = {
  boleto:  'Abrir anexo',
  rastreio: 'Rastrear',
  nf:      'Ver chave',
  reuniao: 'Entrar',
};

export const SmartCards: React.FC<SmartCardsProps> = ({ cards, onOpenLink }) => {
  if (cards.length === 0) return null;

  return (
    <div className="flex flex-col gap-2 py-3">
      {cards.map((card, i) => {
        const s = CARD_STYLES[card.type];
        return (
          <div
            key={i}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border ${s.bg} ${s.border} relative overflow-hidden`}
          >
            {/* faixa lateral */}
            <div className={`absolute left-0 top-0 bottom-0 w-[3px] rounded-l-xl ${s.accent}`} />

            {/* ícone */}
            <div className={`ml-1 shrink-0 ${s.iconColor}`}>
              {CARD_ICONS[card.type]}
            </div>

            {/* conteúdo */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-0.5">
                <span className={`text-[9px] font-bold uppercase tracking-widest ${s.iconColor}`}>
                  {card.label}
                </span>
                {card.tags.map((tag, j) => (
                  <span
                    key={j}
                    className={`px-1.5 py-px rounded text-[9px] font-semibold border ${s.tagBg} ${s.tagText} ${s.tagBorder}`}
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <div className="text-[13px] font-semibold text-slate-100 leading-snug truncate">
                {card.main}
              </div>
              {card.sub && (
                <div className="text-[11px] text-slate-400 leading-snug truncate mt-px">
                  {card.sub}
                </div>
              )}
            </div>

            {/* botão de ação */}
            {card.action && (
              <button
                type="button"
                onClick={() => onOpenLink(card.action!)}
                className={`shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${s.tagBg} ${s.tagBorder} ${s.tagText} hover:opacity-80`}
              >
                <ExternalLink className="w-3 h-3" />
                {ACTION_LABELS[card.type]}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};
