import { describe, expect, it } from 'vitest';
import {
  adaptHtmlForDark,
  adaptHtmlForLight,
  adaptTextColor,
  adaptTextColorForLight,
  isSimpleEmailHtml,
  luminance,
  parseCssColor,
} from './smartDarkEmail';

describe('cores', () => {
  it('lê hex, rgb e nomes', () => {
    expect(parseCssColor('#000')).toEqual([0, 0, 0]);
    expect(parseCssColor('#1F2937')).toEqual([31, 41, 55]);
    expect(parseCssColor('rgb(255, 255, 255)')).toEqual([255, 255, 255]);
    expect(parseCssColor('navy')).toEqual([0, 0, 128]);
    expect(parseCssColor('transparent')).toBeNull();
    expect(parseCssColor('rgba(0,0,0,0)')).toBeNull();
  });
  it('clareia só cores escuras', () => {
    expect(adaptTextColor('#000000')).toBe('#e5e7eb');
    expect(adaptTextColor('#333')).toBe('#e5e7eb');
    expect(adaptTextColor('#ffcc00')).toBe('#ffcc00'); // já clara
    const navy = parseCssColor(adaptTextColor('navy'))!;
    expect(navy[2]).toBeGreaterThan(200); // azul-marinho vira azul claro
  });
});

describe('e-mail simples ou elaborado', () => {
  it('texto, listas e links: simples', () => {
    expect(isSimpleEmailHtml('<p>Olá Ana,</p><ul><li>Item</li></ul><p><a href="https://x.com">link</a></p>')).toBe(true);
    expect(isSimpleEmailHtml('<div style="color:#333;font-family:Arial">Bom dia</div>')).toBe(true);
    expect(isSimpleEmailHtml('<div style="background-color:#ffffff">texto</div>')).toBe(true);
  });
  it('newsletter, fundos coloridos e imagem de fundo: elaborado', () => {
    expect(isSimpleEmailHtml('<table width="600"><tr><td>Oferta</td></tr></table>')).toBe(false);
    expect(isSimpleEmailHtml('<td bgcolor="#0b3d91">Banco</td>')).toBe(false);
    expect(isSimpleEmailHtml('<div style="background:#f97316;padding:8px">Promo</div>')).toBe(false);
    expect(isSimpleEmailHtml('<div style="background-image:url(x.png)">x</div>')).toBe(false);
    expect(isSimpleEmailHtml('<table></table><table></table><table></table><table></table>')).toBe(false);
    expect(isSimpleEmailHtml('<img src=a><img src=b><img src=c><img src=d><img src=e>')).toBe(false);
  });
});

describe('adaptação para o tema escuro', () => {
  it('clareia texto escuro, tira fundo branco e mantém o resto', () => {
    const out = adaptHtmlForDark(
      '<div style="color:#000;background-color:#FFFFFF;font-size:14px"><font color="#1f2937">a</font><span style="color:#ffcc00">b</span></div><td bgcolor="#ffffff">c</td>'
    );
    expect(out).toContain('color: #e5e7eb');
    expect(out).toContain('background-color: transparent');
    expect(out).toContain('font-size:14px');
    expect(out).toContain('color="#e5e7eb"');
    expect(out).toContain('color: #ffcc00');
    expect(out).not.toMatch(/bgcolor/i);
  });
});

describe('adaptação para fundo branco (contraste de leitura)', () => {
  it('escurece cinzas claros/lavados para preto (#000000) e preserva cores e fontes escolhidas pelo usuário', () => {
    expect(adaptTextColorForLight('#e5e7eb')).toBe('#000000');
    expect(adaptTextColorForLight('#cbd5e1')).toBe('#000000');
    expect(adaptTextColorForLight('rgb(226, 232, 240)')).toBe('#000000');
    expect(adaptTextColorForLight('#94a3b8')).toBe('#000000');
    expect(adaptTextColorForLight('white')).toBe('#000000');

    expect(adaptTextColorForLight('#111827')).toBe('#111827');
    expect(adaptTextColorForLight('#64748b')).toBe('#64748b');
    expect(adaptTextColorForLight('#0284c7')).toBe('#0284c7');
    expect(adaptTextColorForLight('#2563eb')).toBe('#2563eb');
    expect(adaptTextColorForLight('#dc2626')).toBe('#dc2626');

    const pastelBlue = parseCssColor(adaptTextColorForLight('#7dd3fc'))!;
    expect(luminance(pastelBlue)).toBeLessThan(0.3);
  });

  it('ajusta apenas cor de texto clara no HTML mantendo destaques, fonte escolhida e fundos intactos', () => {
    const out = adaptHtmlForLight(
      '<div style="color: rgb(229, 231, 235); font-family: Georgia, serif; background-color: #ffffff; border-color: #e2e8f0"><font color="#e2e8f0">Prezada Lena</font><a style="color: #0284c7">PAGAMENTO ANUAL</a></div>'
    );
    expect(out).toContain('color: #000000');
    expect(out).toContain('color="#000000"');
    expect(out).toContain('font-family: Georgia, serif');
    expect(out).toContain('color: #0284c7');
    expect(out).toContain('background-color: #ffffff');
    expect(out).toContain('border-color: #e2e8f0');
  });
});
