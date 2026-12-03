export interface DraftSnapshot {
  recipient: string;
  cc?: string;
  bcc?: string;
  subject: string;
  bodyText: string;
  bodyHtml?: string;
  hasRichBody: boolean;
  attachmentsCount: number;
}

export interface AutoFilledBaseline {
  recipient: string;
  cc: string;
  bcc: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
}

/**
 * Gera um identificador único para um rascunho recém-criado, evitando colisão
 * mesmo quando dois salvamentos ocorrem no mesmo milissegundo.
 */
export function generateDraftId(): string {
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Decide se a janela de composição atual deve ser salva em Rascunhos.
 * Evita salvar mensagens completamente vazias ou respostas/encaminhamentos
 * abertos por acaso (ex.: duplo clique) e fechados sem nenhuma edição do usuário.
 */
export function shouldPersistComposeDraft(params: {
  snapshot: DraftSnapshot;
  existingDraftId?: string;
  baseline?: AutoFilledBaseline | null;
  auto: boolean;
}): boolean {
  const { snapshot, existingDraftId, baseline, auto } = params;
  const recipient = (snapshot.recipient || '').trim();
  const cc = (snapshot.cc || '').trim();
  const bcc = (snapshot.bcc || '').trim();
  const subject = (snapshot.subject || '').trim();
  const bodyText = (snapshot.bodyText || '').trim();
  const bodyHtml = (snapshot.bodyHtml || '').trim();

  if (
    !recipient &&
    !cc &&
    !bcc &&
    !subject &&
    !snapshot.hasRichBody &&
    snapshot.attachmentsCount === 0
  ) {
    return false;
  }

  if (!auto) {
    return true;
  }

  if (existingDraftId?.trim()) {
    return true;
  }

  if (baseline) {
    const untouched =
      !snapshot.hasRichBody &&
      snapshot.attachmentsCount === 0 &&
      recipient === (baseline.recipient || '').trim() &&
      cc === (baseline.cc || '').trim() &&
      bcc === (baseline.bcc || '').trim() &&
      subject === (baseline.subject || '').trim() &&
      bodyText === (baseline.bodyText || '').trim() &&
      bodyHtml === (baseline.bodyHtml || '').trim();
    return !untouched;
  }

  return true;
}
