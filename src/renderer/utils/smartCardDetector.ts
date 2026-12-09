export type SmartCardType = 'boleto' | 'rastreio' | 'nf' | 'reuniao';

export interface SmartCard {
  type: SmartCardType;
  label: string;
  main: string;
  sub: string;
  tags: string[];
  action?: string;
}

// --- Boleto ---
const RE_BOLETO_LINHA = /\b(\d{5}\.\d{5}\s+\d{5}\.\d{6}\s+\d{5}\.\d{6}\s+\d\s+\d{10}|\d{47,48})\b/;
const RE_BOLETO_VALOR = /R\$\s*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2})/i;
const RE_BOLETO_VENC = /vencimento\s*[:\-]?\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/i;
const RE_BOLETO_SUBJ = /\b(boleto|fatura|cobran[cç]a|cobrança)\b/i;

// --- Rastreio ---
const RE_TRACKING_CODE = /\b([A-Z]{2}\d{9}[A-Z]{2})\b/;
const RE_TRACKING_SUBJ = /\b(rastreio|rastreamento|entrega|enviado|despachado|pedido\s+enviado)\b/i;

// --- NF-e ---
const RE_NF_SUBJ = /\b(nf-?e|nota\s*fiscal|danfe)\b/i;
const RE_NF_NUM = /n[oóº°]?\s*\.?\s*(\d{3}[.,]\d{3}|\d{4,9})/i;
const RE_NF_KEY = /\b(\d{44})\b/;
const RE_NF_VALOR = /R\$\s*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2})/i;

// --- Reunião ---
const RE_MEET_SUBJ = /\b(reunião|reuni[aã]o|alinhamento|call|meeting|convite\s+de|videoconfer[eê]ncia|webinar)\b/i;
const RE_MEET_DATETIME = /(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?)\s*(?:às?|at|[,·])\s*(\d{1,2}h\d{0,2}|\d{1,2}:\d{2})/i;
const RE_MEET_GOOGLE = /meet\.google\.com\/([a-z]+-[a-z]+-[a-z]+)/i;
const RE_MEET_ZOOM = /zoom\.us\/j\/(\d+)/i;
const RE_MEET_TEAMS = /teams\.microsoft\.com\/l\/meetup-join\/([^\s"'<>]+)/i;

function daysUntil(dateStr: string): number | null {
  const parts = dateStr.split(/[\/\-.]/);
  if (parts.length < 2) return null;
  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const rawYear = parts[2] ? parseInt(parts[2], 10) : new Date().getFullYear();
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  const due = new Date(year, month, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.floor((due.getTime() - today.getTime()) / 86400000);
}

export function detectSmartCards(email: {
  subject?: string;
  body?: string;
}): SmartCard[] {
  const subj = email.subject || '';
  const body = email.body || '';
  const full = `${subj}\n${body}`;
  const cards: SmartCard[] = [];

  // ── BOLETO ──
  if (RE_BOLETO_SUBJ.test(subj) || RE_BOLETO_LINHA.test(body)) {
    const valorM = RE_BOLETO_VALOR.exec(full);
    const vencM = RE_BOLETO_VENC.exec(body);
    if (valorM || vencM) {
      const valor = valorM ? `R$ ${valorM[1]}` : 'Boleto identificado';
      const venc = vencM ? vencM[1] : null;
      const urgTags: string[] = [];
      if (venc) {
        const d = daysUntil(venc);
        if (d !== null) {
          if (d < 0) urgTags.push('⚠ Vencido');
          else if (d === 0) urgTags.push('🚨 Vence hoje');
          else if (d <= 3) urgTags.push(`🚨 Vence em ${d} dias`);
          else if (d <= 10) urgTags.push(`⚠ Vence em ${d} dias`);
          else urgTags.push(`Vence em ${d} dias`);
        }
      }
      cards.push({
        type: 'boleto',
        label: 'Boleto Bancário',
        main: valor,
        sub: venc ? `Vencimento: ${venc}` : 'Verifique o PDF em anexo',
        tags: urgTags,
      });
    }
  }

  // ── RASTREIO ──
  const trackM = RE_TRACKING_CODE.exec(full);
  if (trackM || RE_TRACKING_SUBJ.test(subj)) {
    const code = trackM ? trackM[1] : null;
    if (code) {
      cards.push({
        type: 'rastreio',
        label: 'Encomenda',
        main: `Código ${code}`,
        sub: 'Clique em "Rastrear" para acompanhar',
        tags: ['Em trânsito'],
        action: `https://rastreamento.correios.com.br/app/index.php?objeto=${code}`,
      });
    }
  }

  // ── NOTA FISCAL ──
  if (RE_NF_SUBJ.test(subj)) {
    const nfNumM = RE_NF_NUM.exec(full);
    const nfKeyM = RE_NF_KEY.exec(body);
    const valorM = RE_NF_VALOR.exec(body);
    if (nfNumM || nfKeyM) {
      const nfNum = nfNumM ? nfNumM[1] : null;
      const valor = valorM ? ` · R$ ${valorM[1]}` : '';
      const attTags: string[] = [];
      if (/\.xml\b/i.test(body) || /\bxml\b/i.test(subj)) attTags.push('📎 XML');
      if (/\bdanfe\b/i.test(full)) attTags.push('📎 DANFE');
      cards.push({
        type: 'nf',
        label: 'Nota Fiscal Eletrônica',
        main: `${nfNum ? `NF-e nº ${nfNum}` : 'Nota Fiscal'}${valor}`,
        sub: nfKeyM ? `Chave: ${nfKeyM[1].slice(0, 10)}...` : 'Documento fiscal eletrônico',
        tags: attTags.length > 0 ? attTags : ['Documento fiscal'],
      });
    }
  }

  // ── REUNIÃO ──
  if (RE_MEET_SUBJ.test(subj)) {
    const dtM = RE_MEET_DATETIME.exec(full);
    const googleM = RE_MEET_GOOGLE.exec(body);
    const zoomM = RE_MEET_ZOOM.exec(body);
    const teamsM = RE_MEET_TEAMS.exec(body);
    const link = googleM
      ? `https://meet.google.com/${googleM[1]}`
      : zoomM
      ? `https://zoom.us/j/${zoomM[1]}`
      : teamsM
      ? `https://teams.microsoft.com/l/meetup-join/${teamsM[1]}`
      : null;
    if (dtM || link) {
      const platform = googleM ? 'Google Meet' : zoomM ? 'Zoom' : teamsM ? 'Teams' : null;
      const when = dtM ? `${dtM[1]} às ${dtM[2]}` : null;
      cards.push({
        type: 'reuniao',
        label: 'Convite de Reunião',
        main: subj.length <= 60 ? subj : `${subj.slice(0, 57)}…`,
        sub: [when, platform].filter(Boolean).join(' · '),
        tags: link ? ['🔗 Link disponível'] : [],
        action: link || undefined,
      });
    }
  }

  return cards;
}
