import { describe, expect, it } from 'vitest';
import type { EmailItem } from '@/types/email';
import {
  buildRagContextBlock,
  extractRagKeywords,
  rankEmailsForQuestion,
} from './localAiRag';

function makeEmail(partial: Partial<EmailItem> & { id: string }): EmailItem {
  return {
    sender: 'Contato',
    senderEmail: 'contato@empresa.com',
    recipient: 'eu@empresa.com',
    subject: 'Assunto padrão',
    snippet: 'Prévia padrão',
    body: 'Corpo padrão',
    timestamp: '2026-12-07T10:00:00.000Z',
    dateStr: '07/12 10:00',
    period: 'today',
    folder: 'inbox',
    priority: 'medium',
    isRead: true,
    isStarred: false,
    ...partial,
  };
}

describe('localAiRag (Pergunte à sua Caixa)', () => {
  it('extrai palavras-chave úteis ignorando stopwords e preservando termos relevantes', () => {
    const kw = extractRagKeywords('Qual foi o valor do boleto da Vivo para dezembro?');
    expect(kw).toContain('valor');
    expect(kw).toContain('boleto');
    expect(kw).toContain('vivo');
    expect(kw).toContain('dezembro');
    expect(kw).not.toContain('qual');
    expect(kw).not.toContain('para');
  });

  it('ranqueia priorizando resultados FTS, nome de anexo e exclui lixeira/spam', () => {
    const e1 = makeEmail({
      id: 'e1',
      sender: 'Vivo Empresas',
      senderEmail: 'fatura@vivo.com.br',
      subject: 'Fatura mensal',
      body: 'Segue boleto em anexo.',
      attachments: [{ id: 'a1', name: 'boleto_vivo_dezembro.pdf', size: 1200, contentType: 'application/pdf' }],
    });
    const e2 = makeEmail({
      id: 'e2',
      sender: 'Newsletter',
      subject: 'Ofertas',
      body: 'Catálogo promocional da semana.',
    });
    const eTrash = makeEmail({
      id: 'e-trash',
      folder: 'trash',
      subject: 'Boleto antigo na lixeira',
      body: 'Fatura da Vivo excluída',
    });
    const eJunk = makeEmail({
      id: 'e-junk',
      folder: 'junk',
      subject: 'Boleto falso spam',
      body: 'Vivo spam',
    });

    const ranked = rankEmailsForQuestion(
      'Quando vence o boleto da Vivo?',
      [e2, eTrash, eJunk, e1],
      ['e1', 'e-trash'],
      5
    );
    expect(ranked.map((e) => e.id)).toEqual(['e1']);
  });

  it('monta contexto numerado limpando HTML/links longos, usando bodiesById e respeitando maxChars', () => {
    const longUrl = 'https://tracking.example.org/click/' + 'a'.repeat(80);
    const e1 = makeEmail({
      id: 'e1',
      sender: 'Financeiro',
      senderEmail: 'fin@fornecedor.com.br',
      subject: 'Orçamento #440',
      body: '',
      snippet: 'Resumo curto',
    });
    const e2 = makeEmail({
      id: 'e2',
      sender: 'Carlos Silva',
      senderEmail: 'carlos@cliente.com',
      subject: 'Prazo de entrega',
      body: 'Confirmado para sexta-feira às 14h.',
    });

    const { contextText, citations } = buildRagContextBlock(
      [e1, e2],
      {
        e1: {
          bodyHtml: `<style>.x{color:red}</style><p>Valor total R$ 4.850,00. Clique em ${longUrl}</p>`,
        },
      },
      900
    );

    expect(citations).toHaveLength(2);
    expect(citations[0]).toMatchObject({ index: 1, id: 'e1', subject: 'Orçamento #440' });
    expect(citations[1]).toMatchObject({ index: 2, id: 'e2', subject: 'Prazo de entrega' });
    expect(contextText).toContain('[1]');
    expect(contextText).toContain('[2]');
    expect(contextText).toContain('R$ 4.850,00');
    expect(contextText).toContain('[link]');
    expect(contextText).not.toContain('<style>');
    expect(contextText).not.toContain('tracking.example.org');
    expect(contextText.length).toBeLessThanOrEqual(900);
  });
});
