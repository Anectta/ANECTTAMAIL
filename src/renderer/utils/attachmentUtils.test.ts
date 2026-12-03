import { describe, expect, it } from 'vitest';
import { filterRealAttachments, isSignatureOrInlineAttachment } from './attachmentUtils';

describe('attachmentUtils', () => {
  it('preserva anexos reais marcados explicitamente no envio mesmo com nomes de imagem de assinatura', () => {
    const outgoing = [
      { id: '1', name: 'logo.png', size: 12000, contentType: 'image/png', isSignature: false, isInline: false },
      { id: '2', name: 'image001.jpg', size: 18000, contentType: 'image/jpeg', isSignature: false, isInline: false },
      { id: '3', name: 'boleto.pdf', size: 38000, contentType: 'application/pdf', isSignature: false, isInline: false },
    ];
    expect(filterRealAttachments(outgoing)).toHaveLength(3);
  });

  it('filtra imagens de assinatura e inline recebidas em e-mails', () => {
    expect(isSignatureOrInlineAttachment({ name: 'image001.png', size: 12000 })).toBe(true);
    expect(isSignatureOrInlineAttachment({ name: 'logo.png', size: 15000 })).toBe(true);
    expect(isSignatureOrInlineAttachment({ name: 'foto.png', size: 50000, isInline: true })).toBe(true);
    expect(isSignatureOrInlineAttachment({ name: 'nfse.pdf', size: 85000, contentType: 'application/pdf' })).toBe(false);
  });
});
