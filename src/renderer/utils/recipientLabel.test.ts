import { describe, expect, it } from 'vitest';
import { isOutgoingFolder, parseRecipients, recipientsLabel } from './recipientLabel';

describe('destinatários na lista (Itens Enviados)', () => {
  it('formato do Outlook (.pst), como no print', () => {
    expect(recipientsLabel("'Karen Lima'; 'Fabiani Coelho'; 'leonardolucas@prestymedick.com.br'")).toBe(
      'Karen Lima, Fabiani Coelho, leonardolucas@prestymedick.com.br'
    );
    expect(recipientsLabel("'atendimento@ohub.com.br'")).toBe('atendimento@ohub.com.br');
  });

  it('formato de cabeçalho, com e sem nome', () => {
    expect(recipientsLabel('"Karen Lima" <karen@x.com>, Fabiani <f@x.com>, leo@x.com')).toBe('Karen Lima, Fabiani, leo@x.com');
    expect(recipientsLabel('<so@endereco.com>')).toBe('so@endereco.com');
  });

  it('vírgula dentro do nome entre aspas não separa', () => {
    expect(parseRecipients('"Silva, João" <joao@x.com>; ana@x.com')).toEqual([
      { name: 'Silva, João', email: 'joao@x.com' },
      { name: 'ana@x.com', email: 'ana@x.com' },
    ]);
  });

  it('apóstrofo no nome fica', () => {
    expect(recipientsLabel("Maria D'Ávila <m@x.com>")).toBe("Maria D'Ávila");
  });

  it('vazio e pastas', () => {
    expect(recipientsLabel('')).toBe('');
    expect(recipientsLabel(undefined)).toBe('');
    expect(isOutgoingFolder('sent')).toBe(true);
    expect(isOutgoingFolder('drafts')).toBe(true);
    expect(isOutgoingFolder('outbox')).toBe(true);
    expect(isOutgoingFolder('inbox')).toBe(false);
  });
});
