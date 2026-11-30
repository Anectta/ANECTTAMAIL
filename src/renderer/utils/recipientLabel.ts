/**
 * Destinatários de um e-mail para mostrar na lista (Itens Enviados, Rascunhos, Caixa de Saída):
 * nomes quando houver, senão o endereço.
 *
 * Aceita os formatos que chegam ao app:
 *  - cabeçalho: `"Karen Lima" <karen@x.com>, Fabiani <f@x.com>, leo@x.com`
 *  - Outlook (.pst): `'Karen Lima'; 'Fabiani Coelho'; 'leo@x.com'`
 *  - nome com vírgula entre aspas: `"Silva, João" <joao@x.com>`
 */

export interface RecipientEntry {
  name: string;
  email: string;
}

const stripQuotes = (s: string) => s.trim().replace(/^["']+|["']+$/g, '').trim();
const EMAIL_RE = /[^\s<>"',;]+@[^\s<>"',;]+\.[^\s<>"',;]+/;

/** Separa a lista de destinatários (vírgula ou ponto e vírgula fora de aspas duplas e de <>). */
export function parseRecipients(raw?: string | null): RecipientEntry[] {
  if (!raw) return [];
  const parts: string[] = [];
  let cur = '';
  let inQuotes = false;
  let inAngle = false;
  for (const ch of raw) {
    if (ch === '"' && !inAngle) inQuotes = !inQuotes;
    else if (ch === '<' && !inQuotes) inAngle = true;
    else if (ch === '>' && !inQuotes) inAngle = false;
    if ((ch === ',' || ch === ';') && !inQuotes && !inAngle) {
      parts.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  parts.push(cur);

  const out: RecipientEntry[] = [];
  for (const part of parts) {
    const p = part.trim();
    if (!p) continue;
    const angle = p.match(/<([^>]*)>/);
    if (angle) {
      const email = angle[1].trim();
      const name = stripQuotes(p.slice(0, p.indexOf('<')));
      out.push({ name: name || email, email });
    } else {
      const value = stripQuotes(p);
      if (!value) continue;
      const email = value.match(EMAIL_RE)?.[0] || '';
      out.push({ name: value, email });
    }
  }
  return out;
}

/** "Karen Lima, Fabiani Coelho, leo@x.com" */
export function recipientsLabel(raw?: string | null): string {
  return parseRecipients(raw)
    .map((r) => r.name)
    .join(', ');
}

/** Pastas em que a lista mostra para quem o e-mail foi (e não quem enviou). */
export const isOutgoingFolder = (folder?: string) => folder === 'sent' || folder === 'drafts' || folder === 'outbox';
