import path from 'path';
import { pathToFileURL } from 'url';
import { describe, expect, it } from 'vitest';
import {
  buildAppCspHeader,
  isDefaultSessionPermissionAllowed,
  isTrustedAppUrl,
  parseSafeExternalUrl,
} from './electronSecurity';

describe('electronSecurity — blindagem do processo Main', () => {
  describe('parseSafeExternalUrl', () => {
    it('aceita https, http e mailto válidos', () => {
      const httpsRes = parseSafeExternalUrl('https://anectta.com.br/suporte?id=1');
      expect(httpsRes.ok).toBe(true);
      if (httpsRes.ok) {
        expect(httpsRes.protocol).toBe('https:');
        expect(httpsRes.hostname).toBe('anectta.com.br');
      }

      const mailtoRes = parseSafeExternalUrl('mailto:contato@anectta.com.br');
      expect(mailtoRes.ok).toBe(true);
      if (mailtoRes.ok) {
        expect(mailtoRes.protocol).toBe('mailto:');
      }
    });

    it('bloqueia esquemas perigosos e caracteres de controle', () => {
      expect(parseSafeExternalUrl('file:///C:/Windows/System32/calc.exe').ok).toBe(false);
      expect(parseSafeExternalUrl('javascript:alert(1)').ok).toBe(false);
      expect(parseSafeExternalUrl('ms-msdt:/id PCWDiagnostic').ok).toBe(false);
      expect(parseSafeExternalUrl('search-ms:query=test').ok).toBe(false);
      expect(parseSafeExternalUrl('data:text/html,<script>alert(1)</script>').ok).toBe(false);
      expect(parseSafeExternalUrl('https://anectta.com.br\r\nX-Injected: 1').ok).toBe(false);
      expect(parseSafeExternalUrl('').ok).toBe(false);
    });
  });

  describe('isTrustedAppUrl', () => {
    const appIndex = path.resolve('dist', 'index.html');
    const appIndexUrl = pathToFileURL(appIndex).href;

    it('em produção aceita apenas o index.html real do app (inclusive com hash) e rejeita localhost', () => {
      expect(isTrustedAppUrl(appIndexUrl, appIndex, false)).toBe(true);
      expect(isTrustedAppUrl(`${appIndexUrl}#notifier`, appIndex, false)).toBe(true);
      expect(isTrustedAppUrl(`${appIndexUrl}#quick-compose`, appIndex, false)).toBe(true);

      // Valida caminho empacotado com espaços e app.asar no Windows
      const asarIndex = path.resolve('C:\\Users\\Carlos Amoroso\\AppData\\Local\\Programs\\alloMail\\resources\\app.asar\\dist\\index.html');
      const asarUrl = `${pathToFileURL(asarIndex).href}#splash`;
      expect(isTrustedAppUrl(asarUrl, asarIndex, false)).toBe(true);

      expect(isTrustedAppUrl('http://localhost:5173', appIndex, false)).toBe(false);
      expect(isTrustedAppUrl('http://localhost:5173/#notifier', appIndex, false)).toBe(false);
      expect(
        isTrustedAppUrl(pathToFileURL(path.resolve('other.html')).href, appIndex, false)
      ).toBe(false);
      expect(isTrustedAppUrl('https://web.whatsapp.com', appIndex, false)).toBe(false);
    });

    it('em desenvolvimento aceita localhost:5173 além do index.html local', () => {
      expect(isTrustedAppUrl('http://localhost:5173/', appIndex, true)).toBe(true);
      expect(isTrustedAppUrl('http://localhost:5173/#splash', appIndex, true)).toBe(true);
      expect(isTrustedAppUrl(appIndexUrl, appIndex, true)).toBe(true);
      expect(isTrustedAppUrl('https://evil.example.com', appIndex, true)).toBe(false);
    });
  });

  describe('buildAppCspHeader', () => {
    it('inclui diretivas reforçadas de segurança em produção sem abrir localhost', () => {
      const csp = buildAppCspHeader(false);
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("base-uri 'self'");
      expect(csp).toContain("form-action 'self'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toContain('localhost:5173');
    });

    it('libera HMR localhost apenas em desenvolvimento', () => {
      const csp = buildAppCspHeader(true);
      expect(csp).toContain('ws://localhost:5173');
      expect(csp).toContain("frame-ancestors 'none'");
    });
  });

  describe('isDefaultSessionPermissionAllowed', () => {
    it('permite apenas clipboard e bloqueia sensores/dispositivos sensíveis', () => {
      expect(isDefaultSessionPermissionAllowed('clipboard-read')).toBe(true);
      expect(isDefaultSessionPermissionAllowed('clipboard-sanitized-write')).toBe(true);
      expect(isDefaultSessionPermissionAllowed('media')).toBe(false);
      expect(isDefaultSessionPermissionAllowed('geolocation')).toBe(false);
      expect(isDefaultSessionPermissionAllowed('usb')).toBe(false);
      expect(isDefaultSessionPermissionAllowed('hid')).toBe(false);
      expect(isDefaultSessionPermissionAllowed('display-capture')).toBe(false);
      expect(isDefaultSessionPermissionAllowed('notifications')).toBe(false);
    });
  });
});
