export type CategoryTag = 'urgente' | 'suporte';

export interface EmailCategoryTag {
  tag: CategoryTag;
  label: string;
  /** Tailwind classes for chip background */
  chipBg: string;
  /** Tailwind classes for chip text */
  chipText: string;
  chipBorder: string;
}

const TAG_META: Record<CategoryTag, Omit<EmailCategoryTag, 'tag'>> = {
  urgente: { label: 'Urgente', chipBg: 'bg-rose-900/40', chipText: 'text-rose-300', chipBorder: 'border-rose-700/40' },
  suporte: { label: 'Suporte', chipBg: 'bg-sky-900/40', chipText: 'text-sky-300', chipBorder: 'border-sky-700/40' },
};

const RE_URGENTE =
  /\b(urgente|urgência|urgencia|imediato|imediata|prazo hoje|atenção urgente|resposta urgente|reply asap|asap|critical|crítico)\b/i;

const RE_SUPORTE = /\b(chamado|ticket|atendimento|suporte|reclamação|reclamacao|solicitação|solicitacao|abertura de chamado|protocolo|n[°o]? de chamado|help ?desk|service ?desk)\b/i;

export function detectCategoryTags(email: {
  subject?: string;
  body?: string;
  priority?: string;
}): EmailCategoryTag[] {
  const text = `${email.subject || ''}\n${(email.body || '').slice(0, 2000)}`;
  const tags: EmailCategoryTag[] = [];

  if (email.priority === 'high' || RE_URGENTE.test(text)) {
    tags.push({ tag: 'urgente', ...TAG_META.urgente });
  }
  if (RE_SUPORTE.test(text)) {
    tags.push({ tag: 'suporte', ...TAG_META.suporte });
  }

  return tags;
}
