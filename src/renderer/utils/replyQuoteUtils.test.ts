import { describe, it, expect } from 'vitest';
import type { EmailItem } from '@/types/email';
import {
  buildReplyQuoteContext,
  sanitizeQuotedEmailHtml,
  buildQuotedHtmlForSend,
  buildQuotedPlainTextForSend,
  computeComposeFieldsForMode,
} from './replyQuoteUtils';

const mkEmail = (extra: Partial<EmailItem> = {}): EmailItem =>
  ({
    id: 'mail-1',
    sender: 'Contabilidade',
    senderEmail: 'contabilidade@empresa.com',
    recipient: 'eu@anectta.com.br',
    subject: 'Guia do Simples Nacional',
    snippet: 'Segue em anexo a guia',
    body: 'Prezado(a),\nSegue a guia para pagamento.',
    timestamp: '06:08',
    dateStr: new Date(2026, 11, 2, 6, 8, 0, 0).toISOString(),
    period: 'today',
    folder: 'inbox',
    priority: 'medium',
    isRead: true,
    ...extra,
  }) as EmailItem;

describe('replyQuoteUtils', () => {
  it('monta o contexto com data ISO formatada, remetente, destinatário, cc e corpos', () => {
    const ctx = buildReplyQuoteContext(
      mkEmail({
        cc: 'fiscal@empresa.com',
        receivedDateStr: new Date(2026, 11, 2, 7, 15, 0, 0).toISOString(),
        bodyHtml: '<p>Olá</p>',
      })
    );

    expect(ctx.id).toBe('mail-1');
    expect(ctx.sender).toBe('Contabilidade');
    expect(ctx.senderEmail).toBe('contabilidade@empresa.com');
    expect(ctx.recipient).toBe('eu@anectta.com.br');
    expect(ctx.cc).toBe('fiscal@empresa.com');
    expect(ctx.dateLabel).toBe('02/12/2026 às 07:15');
    expect(ctx.subject).toBe('Guia do Simples Nacional');
    expect(ctx.body).toContain('Segue a guia');
    expect(ctx.bodyHtml).toBe('<p>Olá</p>');
  });

  it('usa fallback de data quando não há ISO válido', () => {
    const ctx = buildReplyQuoteContext(
      mkEmail({ dateStr: undefined, receivedDateStr: undefined, timestamp: 'Ontem 14:30' })
    );
    expect(ctx.dateLabel).toBe('Ontem 14:30');
  });

  it('remove scripts e estilos globais mantendo formatação HTML segura', () => {
    const dirty =
      '<style>body{color:red}</style><script>alert(1)</script><p onclick="evil()"><b>Aviso</b></p><table><tr><td>Valor</td></tr></table><a href="https://anectta.com.br">Link</a>';
    const clean = sanitizeQuotedEmailHtml(dirty);

    expect(clean).not.toContain('<style');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
    expect(clean).toContain('<b>Aviso</b>');
    expect(clean).toContain('<table><tr><td>Valor</td></tr></table>');
    expect(clean).toContain('<a href="https://anectta.com.br">Link</a>');
  });

  it('gera citação HTML e texto puro escapando cabeçalhos e prefixando linhas com >', () => {
    const ctx = buildReplyQuoteContext(
      mkEmail({
        sender: 'Ana <Silva>',
        senderEmail: 'ana@empresa.com',
        body: 'Linha 1\nLinha 2',
      })
    );

    const htmlQuote = buildQuotedHtmlForSend(ctx);
    expect(htmlQuote).toContain('Em 02/12/2026 às 06:08, Ana &lt;Silva&gt; &lt;ana@empresa.com&gt; escreveu:');
    expect(htmlQuote).toContain('<blockquote');
    expect(htmlQuote).toContain('Linha 1<br/>Linha 2');

    const plainQuote = buildQuotedPlainTextForSend(ctx);
    expect(plainQuote).toContain('Em 02/12/2026 às 06:08, Ana <Silva> <ana@empresa.com> escreveu:');
    expect(plainQuote).toContain('> Linha 1\n> Linha 2');
  });

  it('alterna campos entre reply, replyAll e forward sem duplicar prefixos e preservando thread apenas em respostas', () => {
    const ctx = buildReplyQuoteContext(
      mkEmail({
        senderEmail: 'remetente@empresa.com',
        replyTo: 'respostas@empresa.com',
        recipient: 'eu@anectta.com.br, colega@empresa.com',
        cc: 'gestor@empresa.com, respostas@empresa.com',
        subject: 'Re: Enc: Proposta Comercial',
      }),
      { inReplyTo: '<msg-1@empresa.com>', references: ['<msg-1@empresa.com>'] }
    );

    const reply = computeComposeFieldsForMode(ctx, 'reply', 'eu@anectta.com.br');
    expect(reply).toEqual({
      recipient: 'respostas@empresa.com',
      cc: '',
      subject: 'Re: Proposta Comercial',
      inReplyTo: '<msg-1@empresa.com>',
      references: ['<msg-1@empresa.com>'],
    });

    const replyAll = computeComposeFieldsForMode(ctx, 'replyAll', 'eu@anectta.com.br');
    expect(replyAll.recipient).toBe('respostas@empresa.com');
    expect(replyAll.cc).toBe('colega@empresa.com, gestor@empresa.com');
    expect(replyAll.subject).toBe('Re: Proposta Comercial');
    expect(replyAll.inReplyTo).toBe('<msg-1@empresa.com>');

    const fwd = computeComposeFieldsForMode(ctx, 'forward', 'eu@anectta.com.br');
    expect(fwd).toEqual({
      recipient: '',
      cc: '',
      subject: 'Enc: Proposta Comercial',
      inReplyTo: undefined,
      references: undefined,
    });

    const backToReply = computeComposeFieldsForMode(ctx, 'reply', 'eu@anectta.com.br');
    expect(backToReply.recipient).toBe('respostas@empresa.com');
    expect(backToReply.inReplyTo).toBe('<msg-1@empresa.com>');
  });

  it('direciona para os destinatários originais quando o e-mail é da pasta Enviados', () => {
    const ctx = buildReplyQuoteContext(
      mkEmail({
        folder: 'sent',
        senderEmail: 'eu@anectta.com.br',
        recipient: 'cliente@parceiro.com',
        cc: 'diretoria@parceiro.com',
        subject: 'Orçamento',
      })
    );

    const reply = computeComposeFieldsForMode(ctx, 'reply', 'eu@anectta.com.br');
    expect(reply.recipient).toBe('cliente@parceiro.com');
    expect(reply.cc).toBe('');

    const replyAll = computeComposeFieldsForMode(ctx, 'replyAll', 'eu@anectta.com.br');
    expect(replyAll.recipient).toBe('cliente@parceiro.com');
    expect(replyAll.cc).toBe('diretoria@parceiro.com');
  });

  it('gera cabeçalho de mensagem encaminhada em HTML e texto puro no modo forward', () => {
    const ctx = buildReplyQuoteContext(
      mkEmail({
        sender: 'Contabilidade',
        senderEmail: 'contabilidade@empresa.com',
        recipient: 'eu@anectta.com.br',
        body: 'Segue documento.',
      })
    );

    const htmlFwd = buildQuotedHtmlForSend(ctx, 'forward');
    expect(htmlFwd).toContain('---------- Mensagem encaminhada ----------');
    expect(htmlFwd).toContain('Contabilidade &lt;contabilidade@empresa.com&gt;');
    expect(htmlFwd).toContain('eu@anectta.com.br');

    const plainFwd = buildQuotedPlainTextForSend(ctx, 'forward');
    expect(plainFwd).toContain('---------- Mensagem encaminhada ----------');
    expect(plainFwd).toContain('De: Contabilidade <contabilidade@empresa.com>');
    expect(plainFwd).toContain('Para: eu@anectta.com.br');
    expect(plainFwd).toContain('Segue documento.');
  });

  it('corrige contraste de texto cinza claro na citação HTML para preto preservando cor e fonte escolhidas', () => {
    const ctx = buildReplyQuoteContext(
      mkEmail({
        body: 'Prezada Lena',
        bodyHtml:
          '<div style="color: #e2e8f0; font-family: Georgia, serif;">Prezada Lena <span style="color: #2563eb;">PAGAMENTO ANUAL</span></div>',
      })
    );

    const htmlQuote = buildQuotedHtmlForSend(ctx, 'reply');
    expect(htmlQuote).toContain('color: #000000');
    expect(htmlQuote).not.toContain('#e2e8f0');
    expect(htmlQuote).toContain('font-family: Georgia, serif');
    expect(htmlQuote).toContain('#2563eb');
  });
});
