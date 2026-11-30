import { domainToASCII } from 'url';

/**
 * Nome com que o alloM@il se apresenta ao servidor de envio (comando EHLO do SMTP).
 * Usado no envio de verdade (mailService) e no teste da conta (connectionTest): os dois
 * precisam se apresentar igual, senão o teste acusa um erro que o envio não tem.
 *
 * Sem um nome, a biblioteca de envio usa o nome do computador e, quando ele não tem ponto (a
 * maioria dos Windows, ex.: "DESKTOP-AB12CD"), se apresenta como "[127.0.0.1]". Servidores como
 * o do Terra recusam essa apresentação como suspeita ("550 5.7.1 connection rejected" na porta
 * 587, conexão fechada na 465).
 *
 * Regra: o domínio do login (ex.: cotacao@empresa.com.br → empresa.com.br). Contas
 * @terra.com.br e logins sem domínio válido usam um nome neutro.
 */
export const SMTP_EHLO_FALLBACK = 'client.anecttamail.local';

export function smtpEhloName(login: string): string {
  const value = String(login || '').trim();
  const rawDomain = value.includes('@') ? value.split('@')[1].trim().toLowerCase() : '';
  // Domínio com acento (ex.: ação.com.br) vai em ASCII (punycode); inválido vira ''
  const domain = rawDomain ? domainToASCII(rawDomain) : '';
  const valid = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain);
  // O servidor do Terra não aceita ser chamado pelo próprio domínio
  return valid && domain !== 'terra.com.br' ? domain : SMTP_EHLO_FALLBACK;
}
