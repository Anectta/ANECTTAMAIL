# DOSSIÊ COMPLETO DO PROJETO — alloM@il Desktop
> Versão atual no repositório: **v1.0.491** (Latest para clientes) | Atualizado em: 17/12/2026

---

## 1. Visão Geral e Objetivo

**O que é:** O alloM@il é um cliente de e-mail desktop corporativo de alta performance, desenvolvido pela Anectta Enterprise. É uma aplicação Electron/React que roda nativamente no Windows (e tem build para Mac/Linux) e funciona **100% offline** — sem nenhum servidor próprio, sem VPS, sem backend.

**Problema que resolve:** Empresas precisam de um cliente de e-mail profissional, veloz e seguro que não dependa de serviços de terceiros (Gmail, Outlook), que agregue múltiplas contas, tenha assistente de IA local, segurança avançada e identidade visual corporativa própria.

**Público/Usuário Final:** Empresas e profissionais corporativos brasileiros. O produto tem versão Desktop (este projeto) e versão Mobile (projeto separado em `c:\ANECTTA MAIL MOBILE`).

**Ecossistema:**
- **Desktop:** `c:\ANECTTA MAIL` — este projeto, Electron + React + TypeScript
- **Mobile:** `c:\ANECTTA MAIL MOBILE` — React Native/Expo (Android)
- **Marca:** alloM@il by Anectta (renomeado de "Anectta MAIL" em 29/11/2026, versão v1.0.346)
- **App ID:** `br.com.allomail`
- **Repositório GitHub:** `https://github.com/Anectta/ANECTTAMAIL`
- **Domínios:** allomail.com.br / allomail.net / anectta.com.br

---

## 2. Regras de Negócio e Esclarecimentos do Usuário

### Distribuição e Atualização
- **Push na `main` = pre-release (beta).** Clientes só recebem após promoção manual: `gh release edit v<versão> --prerelease=false --latest`
- **Nunca promover para Latest sem pedido explícito do usuário.**
- **Canal de resgate (`update-policy.json`):** bloqueia versões com defeito remotamente. Alterar somente a pedido explícito do usuário.
- **Versões bloqueadas atualmente:** 1.0.220, 1.0.221, 1.0.222, 1.0.224, 1.0.225 (problemas graves no updater).
- **Teste obrigatório:** qualquer alteração em `updater.ts`, `build/installer.nsh` ou `build/installer-ui.ps1` exige teste real de atualização N→N+1 antes de liberar.

### Arquitetura Sem Servidor
- **Zero VPS/backend/pixel tracking.** Todo processamento é local no computador do usuário.
- Sincronização de equipe usa pasta de rede local (NetworkSync) — arquivos criptografados em disco compartilhado.
- Cloud Sync usa contas de e-mail IMAP como storage (sem servidor próprio).

### Identidade Visual e Marca
- **Nunca usar logotipos de provedores de e-mail de terceiros** (Gmail, Outlook, Apple Mail, Yahoo etc.).
- Provedores são identificados por **selos próprios** definidos em `src/renderer/utils/providerBadges.ts`.
- O mesmo arquivo de badges deve ser copiado para o projeto mobile.
- Código, design e copy devem ser 100% originais — sem plágio de concorrentes.

### Incremento de Versão e Build
- **Sempre** incrementar `"version"` no `package.json` antes de gerar o instalador.
- Executar `npm.cmd run dist` (não `npm run dist`) no PowerShell para evitar bloqueio de política.
- O instalador gerado fica em `release/alloMail-Setup-<versão>.exe`.
- O executável portátil fica em `release/win-unpacked/alloMail.exe`.
- Nomes históricos: até v1.0.345 era `Anectta MAIL Setup <versão>.exe`; até v1.0.348 era `Anectta MAIL.exe`.

### Commits e Push
- Sempre fazer commit + push no GitHub ao finalizar qualquer atualização.
- Nunca incluir tokens, credenciais ou binários pesados (pasta `release/` está no `.gitignore`).
- Mensagem de commit padrão: `chore: release v<versão>` ou `feat/fix/ui: descrição (v<versão>)`.

### Idioma
- **Respostas sempre em português**, inclusive notas curtas entre etapas. Nunca alternar para inglês.

---

## 3. Stack Tecnológica e Dependências

### Linguagens
- **TypeScript 5.7.2** — toda a codebase
- **TSX/JSX** — componentes React
- **CSS/Tailwind** — estilização

### Frameworks e Runtime
- **Electron 45.3.2** — runtime desktop (processo main + renderer)
- **React 18.3.1** — UI do renderer
- **Vite 6.0.3** — bundler do renderer
- **Tailwind CSS 3.4.16** — utilitários CSS

### Dependências de Produção (package.json)
| Pacote | Versão | Uso |
|--------|--------|-----|
| `imapflow` | ^2.11.0 | Cliente IMAP (recebimento de e-mails) |
| `nodemailer` | ^10.4.0 | Cliente SMTP (envio de e-mails) |
| `mailparser` | ^3.14.2 | Parsing de mensagens MIME |
| `electron-updater` | ^6.8.11 | Auto-updater via GitHub Releases |
| `openpgp` | ^6.3.3 | Criptografia PGP/GPG de e-mails |
| `node-forge` | ^1.4.3 | Criptografia S/MIME e certificados X.509 |
| `pst-extractor` | ^1.12.0 | Importação de arquivos .PST do Outlook |
| `minisearch` | ^7.2.0 | Índice de busca full-text local |
| `dompurify` | ^3.4.18 | Sanitização de HTML de e-mails |
| `lucide-react` | ^1.16.0 | Ícones SVG |
| `qrcode` | ^1.5.4 | Geração de QR codes |
| `clsx` + `tailwind-merge` | — | Utilitários de className |

### DevDependencies principais
- `electron-builder ^25.1.8` — empacotamento e instalador NSIS
- `vitest ^5.1.1` — testes unitários
- `typescript ^5.7.2`
- `autoprefixer`, `postcss`

### Build e Distribuição
- **Target Windows:** NSIS one-click installer, x64
- **Publicação:** GitHub Releases (owner: Anectta, repo: ANECTTAMAIL)
- **Assinatura de código:** configurável via variáveis de ambiente (atualmente pulada — sem certificado)
- **Timestamp server:** http://timestamp.digicert.com

---

## 4. Mapa de Arquivos e Arquitetura

### Visão Geral da Arquitetura
```
[Renderer - React/Vite]  <-->  [Preload - IPC Bridge]  <-->  [Main - Electron/Node.js]
         ↑                                                            ↓
    src/renderer/                                              src/main/
    components/                                               services/
    utils/                                                    main.ts
    hooks/                                                    updater.ts
    services/                                                 preload.ts
         ↑
    src/shared/        (código compartilhado desktop+mobile: Astro, tipos)
```

### Estrutura de Pastas

#### `src/main/` — Processo Principal (Node.js/Electron)
- **`main.ts`** — Ponto de entrada do Electron. Cria janelas, registra todos os handlers IPC, gerencia Tray, globalShortcuts, app lock, sessão e ciclo de vida.
- **`preload.ts`** — Bridge segura entre renderer e main. Expõe `window.electronAPI` via `contextBridge`. **Nota:** bloco mock legado (mockEmails + 7 funções fictícias) removido na v1.0.450 — arquivo contém apenas IPC real.
- **`updater.ts`** — **ARQUIVO CRÍTICO.** Todo o fluxo de atualização: electron-updater, detecção de falha de instalação, canal de resgate (update-policy.json). Regras R1–R5 no cabeçalho.
- **`legacyMigration.ts`** — Migração automática das pastas da instalação antiga ("Anectta MAIL" → "alloM@il") na primeira execução.

#### `src/main/services/` — Serviços do Main
| Arquivo | Função |
|---------|--------|
| `mailService.ts` | Orquestra IMAP (imapflow) e SMTP (nodemailer). Core de recebimento e envio. |
| `mailStore.ts` | Persistência local de e-mails em JSON (store por conta). |
| `imapIdleService.ts` | IMAP IDLE — notificações em tempo real de novos e-mails. |
| `searchIndexService.ts` | Índice MiniSearch para busca full-text local. |
| `networkSync.ts` | Sincronização de snapshot criptografado em pasta de rede compartilhada. |
| `cloudSyncService.ts` | Sincronização via IMAP (usa conta de e-mail como storage). |
| `accountDiscovery.ts` | Autodiscovery de servidores IMAP/SMTP por domínio. |
| `connectionTest.ts` | Teste de conectividade de conta antes de salvar. |
| `oauthService.ts` | Autenticação OAuth 2.0 (Gmail, Outlook). |
| `pgpService.ts` | Criptografia/assinatura PGP com OpenPGP.js. |
| `smimeService.ts` | Criptografia/assinatura S/MIME com node-forge. |
| `mailImport.ts` | Importação de .PST, .MBOX, .EML em background. |
| `emlExporterService.ts` | Exportação de e-mails para .EML. |
| `attachmentSafety.ts` | Segurança de anexos: Mark of the Web, extensões bloqueadas, executáveis disfarçados. |
| `electronSecurity.ts` | Blindagem do Electron: validação estrita de URLs externas, origem IPC confiável (`dist/index.html`), cabeçalho HTTP CSP e política `deny-by-default` de permissões. |
| `mailSecurity.ts` | Detecção de TLS implícito, configurações seguras. |
| `messageSecurity.ts` | Sanitização e análise de segurança de mensagens. |
| `translateService.ts` | Tradução de e-mails (serviço externo). |
| `aiAssistantService.ts` | Integração com IA para sugestões e respostas. |
| `storagePath.ts` | Resolução de caminhos de armazenamento (userData do Electron). |
| `legacyMigrationCore.ts` | Lógica de migração de pastas (reutilizável). |
| `pop3Client.ts` | Cliente POP3 para contas que não suportam IMAP. |
| `smtpEhlo.ts` | Verificação de capacidades SMTP via EHLO. |
| `tlsTrust.ts` | Gerenciamento de certificados TLS confiáveis customizados. |
| `mailboxCopy.ts` | Cópia de mailbox (.PST/.MBOX) em lotes uma vez por dia. |
| `astro/astroStore.ts` | Store do Astro Respostas Inteligentes (pares pergunta→resposta). |
| `astro/astroLearning.ts` | Motor de aprendizado do Astro (análise de histórico). |
| `localAi/localAiConfig.ts` | Catálogo Qwen 3 1.7B + runtime `llama.cpp`, hashes SHA-256 e detecção local de hardware. |
| `localAi/localAiDownloader.ts` | Download HTTPS sob demanda com retomada (`Range`) e verificação SHA-256 em disco local. |
| `localAi/localAiRuntime.ts` | Processo isolado `llama-server.exe` em loopback com token aleatório, streaming, fallback Vulkan -> CPU e auto-descarga de RAM. |
| `localAi/localAiPrompts.ts` | Prompts corporativos em português com `enable_thinking: false` e proteção anti-injection. |

#### `src/renderer/` — Processo Renderer (React)
- **`App.tsx`** — Componente raiz. Gerencia estado global, roteamento entre views, integração com IPC, App Lock, Astro Daily Panel, sincronizações.
- **`main.tsx`** — Entry point do renderer (monta React).
- **`index.css`** — Estilos globais e variáveis CSS de tema.

#### `src/renderer/components/` — Componentes Principais
| Componente | Função |
|------------|--------|
| `Sidebar.tsx` | Painel lateral com lista de contas, pastas IMAP e navegação. |
| `EmailList.tsx` | Lista de e-mails de uma pasta com virtualização e ordenação. |
| `EmailView.tsx` | Visualizador de e-mail com renderização segura de HTML. |
| `ComposeModal.tsx` | Editor de nova mensagem (rich text, assinatura, anexos, agendamento). |
| `SettingsModal.tsx` | Modal de configurações com múltiplas abas. |
| `AppRail.tsx` | Barra lateral de módulos (Mail, Calendário, Tarefas, etc.). |
| `TitleBar.tsx` | Barra de título customizada (Electron frameless). |
| `CommandPalette.tsx` | Paleta de comandos (busca global, atalhos). |
| `CalendarView.tsx` | Visualização de calendário integrado. |
| `ContactsView.tsx` | Gerenciamento de contatos corporativos. |
| `TasksView.tsx` | Lista de tarefas integrada. |
| `AccountSetupWizardView.tsx` | Wizard de configuração de nova conta. |
| `ProductivityDashboardView.tsx` | Dashboard de produtividade (métricas de e-mails). |
| `CommercialDashboard.tsx` | Dashboard comercial (CRM leve). |
| `AstroDailyPanel.tsx` | Painel diário do Astro (resumo do dia). |
| `AstroAgendaPanel.tsx` | Agenda e pendências do Astro. |
| `SkinGalleryPanel.tsx` / `SkinSelectorModal.tsx` | Seletor de temas/skins. |
| `RulesModal.tsx` | Regras de filtragem de e-mails. |
| `ForceUpdateModal.tsx` | Modal de atualização obrigatória. |
| `RescueUpdateBanner.tsx` | Banner de resgate para versões bloqueadas. |
| `LockScreen.tsx` | Tela de bloqueio (App Lock). |
| `SplashScreenView.tsx` | Tela de abertura animada. |
| `NotificationPopupView.tsx` | Popup de notificação de novo e-mail. |
| `FloatingWindowShell.tsx` | Shell para janelas flutuantes do Astro. |
| `WebAppPanel.tsx` | Painel de aplicativos web integrados (Dropbox, Drive, OneDrive, iCloud). |
| `WhatsAppPanel.tsx` | Painel de WhatsApp Web integrado. |
| `MailImportStep.tsx` | Interface de importação de .PST/.MBOX/.EML. |
| `NetworkSyncPanel.tsx` | Configuração da sincronização em rede. |
| `LocalAiSettingsPanel.tsx` | Configuração e gestão da IA Local Offline (Qwen 3 1.7B). |
| `PrivacyCenterPanel.tsx` | Central de privacidade e segurança. |
| `HelpCenter.tsx` | Central de Ajuda (painel lateral direito): início, categorias, artigos, FAQ e pesquisa. Conteúdo em `src/renderer/help/helpContent.ts` e busca em `src/renderer/help/helpSearch.ts`. |
| `SupportHelpPanel.tsx` | Aba Suporte & Ajuda das Configurações (feedback, atendimento, pacote de diagnóstico e botão "Abrir Central de Ajuda"). |
| `SignatureEditorPanel.tsx` | Editor e gerador de assinatura de e-mail. |
| `Ribbon.tsx` | Faixa/banner motivacional. |

#### `src/renderer/services/` — Serviços do Renderer
| Arquivo | Função |
|---------|--------|
| `themeService.ts` | Sistema de 17 skins (2 padrão + 7 claros + 8 escuros). Variáveis CSS, integração sonora. |
| `soundService.ts` | Efeitos sonoros por tema/skin. |
| `emailBodyCache.ts` | Cache de corpos de e-mails para renderização rápida. |
| `stationeryCompiler.ts` | Compilador de papéis de carta (backgrounds animados) para o ComposeModal. |
| `rulesService.ts` | Lógica de regras de filtragem aplicadas localmente. |
| `quickRepliesService.ts` | Snippets/respostas rápidas configuráveis. |
| `motivationalQuotesService.ts` | Frases motivacionais diárias. |

#### `src/renderer/utils/` — Utilitários do Renderer
| Arquivo | Função |
|---------|--------|
| `providerBadges.ts` | **CRÍTICO:** Selos visuais próprios por provedor. Nunca usar logos de Gmail/Outlook/etc. |
| `phishingDetector.ts` | Detector de phishing e e-mails suspeitos com alerta visual (inclui Punycode/IDN `xn--` e divergência texto/domínio). |
| `emailCssSanitizer.ts` | Neutralização de `url(...)` externos, `image-set`, `expression` e `@import` em atributos `style` inline (anti-CSS Exfiltration). |
| `massSend.ts` | Envio em massa com lotes e intervalos. |
| `sendLimits.ts` | Limites de envio por conta (por hora e por dia). |
| `contactGroups.ts` | Grupos de contatos para envio em massa. |
| `appLock.ts` | App Lock (bloqueio por senha/PIN). |
| `mailHygiene.ts` | Limpeza automática e purga de e-mails antigos. |
| `vipContacts.ts` | Contatos VIP com prioridade na caixa de entrada. |
| `threadUtils.ts` | Agrupamento de e-mails em conversas/threads (RFC 5322 + fallback inteligente), escopo configurável (`all`/`folder`) via `groupEmailsIntoThreadsWithScope` e cálculo de profundidade hierárquica (`computeThreadDepths`). |
| `astroAgenda.ts` | Lógica de agenda e pendências do Astro. |
| `astroCleanup.ts` | Sugestões de limpeza de caixa pelo Astro. |
| `assistantInsights.ts` | Insights rápidos do assistente (data, horário, contexto). |
| `gmailRateLimit.ts` | Detecção e formatação de erros de rate limit do Gmail. |
| `icsRsvpUtils.ts` | RSVP de convites de calendário (.ics). |
| `composeDraftUtils.ts` | Gerenciamento de rascunhos do ComposeModal. |
| `emailDedupe.ts` | Deduplicação de e-mails importados. |
| `importMerge.ts` / `importReconcile.ts` | Reconciliação de e-mails importados com os já existentes. |
| `dashboardMetrics.ts` / `dashboardModel.ts` | Métricas e modelo do dashboard de produtividade. |
| `commercialMetrics.ts` | Detecção e métricas de contas comerciais (CRM). |
| `builtInApps.ts` | Lista de aplicativos web integrados (Dropbox, Drive, etc.). |
| `secureSettingsStorage.ts` | Armazenamento seguro de configurações via safeStorage do Electron. |
| `pgpKeyring.ts` | Gerenciamento do keyring PGP local. |
| `smimeStore.ts` | Armazenamento de certificados S/MIME. |
| `richTextUtils.ts` | Utilitários para o editor rich text. |
| `imageShrink.ts` | Redimensionamento de imagens antes do envio. |
| `serverFolderSync.ts` | Sincronização de pastas IMAP com o servidor. |
| `newMailDetect.ts` | Detecção de novos e-mails para notificações. |
| `smartDarkEmail.ts` | Modo escuro inteligente para e-mails recebidos com fundo branco. |
| `localAiRag.ts` | Busca IA local ("Pergunte à sua Caixa"): extração de palavras-chave, ranking sobre `MiniSearch` e montagem de contexto com fontes clicáveis. |
| `localAiRuleParser.ts` | Catálogo de pastas e parser JSON validado para o Criador de Regras por frase no `RulesModal`. |

#### `src/renderer/hooks/` — Hooks React
| Hook | Função |
|------|--------|
| `useImapServerSync.ts` | Sincronização IMAP periódica e ao focar a janela. |
| `useMailPersistence.ts` | Persistência de e-mails no store local. |
| `useMailBackfill.ts` | Backfill de e-mails antigos em background. |
| `useAstroAutoLearning.ts` | Aprendizado automático do Astro em background. |
| `useAstroAgenda.ts` | Agenda e pendências do Astro. |
| `useKeyboardShortcuts.ts` | Atalhos globais de teclado. |
| `useDraggableDialog.ts` | Janelas de diálogo arrastáveis. |
| `useBackgroundMailImport.ts` | Importação de e-mails em background. |

#### `src/shared/` — Código Compartilhado (Desktop + Mobile)
- **`src/shared/astro/`** — Todo o núcleo do Astro Respostas Inteligentes:
  - `replyEngine.ts` — Motor de decisão de respostas
  - `replyConfig.ts` — Configuração e normalização
  - `replyGuard.ts` — Travas de segurança e chaves de thread
  - `patternSearch.ts` — Busca de casos parecidos (RAG local)
  - `pairing.ts` — Pareamento de histórico de e-mails
  - `styleProfile.ts` — Perfil de estilo de escrita do usuário
  - `feedback.ts` — Comparação de rascunhos com sugestão
  - `categorize.ts` — Categorização de e-mails
  - `textClean.ts` — Limpeza de texto de e-mails
  - `htmlText.ts` — Extração de texto de HTML
  - `leakGuard.ts` — Proteção contra vazamento de dados
  - `labels.ts` — Rótulos e categorias
  - `previewText.ts` — Texto de preview de e-mails
- **`src/shared/text/`** — Utilitários de texto compartilhados
- **`src/shared/search/searchText.ts`** (+ testes) — Regras únicas da pesquisa de e-mails, usadas pelo banco (`mailStore.search`) e pela lista (`EmailList.tsx`): texto visível do corpo (sem links, estilos e blocos escondidos), correspondência pelo começo da palavra sem acentos, todas as palavras obrigatórias, trecho e destaque

#### `src/types/` — Tipos TypeScript Globais
- `electron.d.ts` — Tipagem da API do Electron exposta pelo preload
- `images.d.ts` — Tipagem de imports de imagens

#### Arquivos Raiz
| Arquivo | Função |
|---------|--------|
| `package.json` | Configuração do projeto, scripts, dependências e configuração do electron-builder. |
| `vite.config.ts` | Configuração do Vite para o renderer. |
| `tsconfig.json` | TypeScript para o renderer. |
| `tsconfig.electron.json` | TypeScript para o processo main. |
| `tailwind.config.js` | Configuração do Tailwind CSS. |
| `update-policy.json` | Canal de resgate remoto — versões bloqueadas e mensagem de emergência. |
| `AGENTS.md` | Regras obrigatórias para IAs que trabalham no projeto. |
| `build/installer.nsh` | Script NSIS do instalador (encerra app antigo antes de instalar). |
| `build/installer-ui.ps1` | UI PowerShell da tela de instalação/atualização. |

---

## 5. O Que Já Está Pronto e Funcionando

### Core de E-mail
- Suporte a múltiplas contas simultaneamente (IMAP + SMTP + POP3)
- IMAP IDLE (notificações em tempo real de novos e-mails)
- OAuth 2.0 para Gmail e Outlook
- Autodiscovery de servidores por domínio
- Envio, resposta, encaminhamento, responder a todos
- Pastas customizadas e subpastas com ordem alfabética automática
- Caixa Unificada (todos os e-mails de todas as contas)
- Threads/conversas (agrupamento por cabeçalhos RFC 5322 + assunto) com árvore expansível na lista via balão duplo autoral abaixo do avatar, seleção múltipla no lugar do avatar ao passar o mouse, escopo configurável (`Todas as pastas` / `Pasta atual`), autoexpansão opcional ao clicar, inversão `Remetente <-> Assunto` e recuo hierárquico na lista e na leitura
- Busca local (v1.0.484): índice SQLite FTS5 traz candidatos e cada um é conferido contra o que a pessoa vê (remetente, assunto, destinatários, anexos e texto visível do corpo); palavra pelo começo, sem acentos, todas obrigatórias; mais novos primeiro (até 1.000); a linha mostra o trecho do corpo onde a palavra aparece e destaca a palavra (sem chips). MiniSearch só como reserva, sem palavras "parecidas"
- Importação de .PST (Outlook), .MBOX e .EML em background
- Exportação para .EML
- Rascunhos com persistência (sem rascunhos fantasma)

### Segurança
- Criptografia PGP (OpenPGP.js)
- Criptografia S/MIME (node-forge)
- Detector de phishing e e-mails suspeitos com alerta visual piscante e inspeção anti-IDN/homograph (`xn--` e divergência de domínio) no corpo principal, em threads expandidas e em links de reunião de convites
- Sanitização de HTML com DOMPurify + bloqueio de CSS Exfiltration em `style="..."` inline (`emailCssSanitizer.ts`, preservando apenas `data:image/` seguro)
- Cabeçalho HTTP `Content-Security-Policy` injetado via `onHeadersReceived` (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`) aliado à `<meta>` CSP
- Política `deny-by-default` de permissões na sessão principal (`session.defaultSession`), mantendo isoladas as partições `persist:whatsapp` e apps web
- Rejeição automática de certificados TLS inválidos/autoassinados em janelas e webviews (`app.on('certificate-error')`), sem interferir no `tlsTrust.ts` de contas IMAP/SMTP
- Validação estrita com `new URL()` (`parseSafeExternalUrl`) antes de todo `shell.openExternal`, permitindo apenas `https:`, `http:` e `mailto:`
- Guarda centralizada de origem IPC em `ipcMain.handle` restrita ao `dist/index.html` legítimo em produção
- Mark of the Web para anexos baixados
- Bloqueio de extensões perigosas em anexos
- Detecção de executáveis disfarçados
- TLS Trust customizado para servidores de e-mail
- App Lock (bloqueio por senha/PIN)
- Proxy server configurável

### Envio Avançado
- Envio em massa com lotes e intervalos configuráveis
- Limites de envio por conta (por hora e por dia) com log de uso
- Grupos de Contatos para envio em massa
- Agendamento de envio
- Confirmação de leitura (read receipt)

### Interface e UX
- 17 skins (temas): 2 padrão, 7 claros, 8 escuros
- Efeitos sonoros por skin
- Modo escuro inteligente para e-mails recebidos com fundo branco
- Barra de título customizada (frameless Electron)
- Command Palette (busca global e atalhos)
- Zoom configurável
- Pastas com ordem alfabética automática
- Caixa de Entrada começa recolhida (exceto primeira conta)
- Botões fixos do Astro na barra superior (Resumo do dia e Pendências)
- Ícones de abrir/visualizar nos Anexos Inteligentes
- Tooltips nos botões de ação
- Selos visuais próprios por provedor (nunca logos de terceiros)
- Seleção em intervalo na lista: caixa de seleção + `Shift + ↓/↑` (ao voltar, desmarca), `Ctrl + clique` avulso e `Esc` para desmarcar tudo (v1.0.475–v1.0.477)

### Central de Ajuda (v1.0.480 – Fase 1; v1.0.481 – Fase 2)
- Painel lateral direito (`HelpCenter.tsx`), aberto pelo ícone **?** ao lado da engrenagem na barra lateral (expandida e recolhida), pela tecla **F1** ou em Configurações → Suporte & Ajuda → **Abrir Central de Ajuda** (substituiu os 4 tópicos fixos da antiga "Base de Conhecimento")
- Conteúdo 100% embutido e offline (`src/renderer/help/helpContent.ts`): **71 artigos em 11 categorias** e **8 perguntas frequentes**, com textos conferidos contra os nomes reais de menus, abas e atalhos do app
- Telas: Início ("Comece por aqui", categorias com contagem, FAQ em sanfona), Categoria, Artigo (passos numerados, teclas desenhadas, dicas/alertas, botões de ação, artigos relacionados) e Busca
- Pesquisa MiniSearch local (`helpSearch.ts`): sem acentos, tolerante a erro de digitação, por prefixo e com sinônimos populares (ex.: "spam" → Lixo eletrônico, "zap" → WhatsApp); navegação ↑↓ + Enter; estado vazio com "Falar com o suporte"
- Botões de ação abrem a aba certa das Configurações, o assistente de nova conta ou as Regras; "Falar com o suporte" abre e-mail para suporte@anectta.com.br com o tema pesquisado/lido
- "Este artigo ajudou?" e largura do painel (normal/expandido) salvos apenas em `localStorage` (sem servidor)
- **Fase 2 (v1.0.481) — ajuda contextual:**
  - Ponto único `HelpContext` (`src/renderer/help/HelpContext.tsx`, hook `useHelp().openHelp(target)`) e mapa tela → artigo em `src/renderer/help/helpTargets.ts` (testado em `helpTargets.test.ts`)
  - **F1 contextual** (`resolveContextualHelp`, a janela mais "por cima" vence): assistente de conta → "Adicionar sua primeira conta"; Regras → "Regras automáticas"; Configurações → artigo da aba aberta (`SETTINGS_TAB_HELP`, aba informada via `onActiveTabChange`); nova mensagem → categoria "Escrever e enviar"; Calendário/Contatos/Tarefas → categoria própria; pasta Lixo eletrônico → "Por que um e-mail foi para o Lixo Eletrônico?"; demais telas → início da Central
  - Ícone **?** no cabeçalho de Configurações, Regras e assistente de conta
  - **"Como resolver"** no assistente (usuário/senha → "Senha recusada pelo servidor"; servidor/porta → "Configurar IMAP e SMTP manualmente", via `isAuthErrorMessage`) e na janela de mensagem **apenas em falha real de envio SMTP** (avisos como "falta destinatário" não ganham o link)
  - **Linha discreta na pesquisa de e-mails** (`EmailList.tsx`): só quando a pesquisa não achou e-mails ou parece pergunta (`isHelpQuestion`: "como…", "onde…", "por que…", "…?"), após ~450 ms sem digitar; usa pesquisa estrita (todas as palavras, sem tolerância a erro) e abre a Central já pesquisada. **Ctrl+K e / continuam só focando a pesquisa de e-mails** (a `CommandPalette.tsx` antiga segue sem uso — nunca é aberta)
  - Pesquisa ignora palavras de pergunta (`STOPWORDS` em `helpSearch.ts`)
  - Com Configurações, Regras, assistente ou nova mensagem abertos, o painel abre **por cima** (`elevated`, `fixed z-[80]`) sem fechá-los; Esc dentro do painel não fecha a janela de baixo
  - Botões de ação com as Configurações já abertas só trocam de aba (`navigateToTab`), **sem recarregar o formulário** (o efeito de `initialTab` do `SettingsModal` reseta `formData`, por isso não é usado nesse caso)

### Astro Respostas Inteligentes (IA Local)
- Aprendizado automático baseado no histórico de e-mails enviados
- Motor de decisão com modo sombra (shadow mode) para validação
- Busca de casos parecidos (RAG local com MiniSearch)
- Perfil de estilo de escrita do usuário
- Painel diário (Resumo do dia)
- Painel de agenda e pendências
- Janelas flutuantes arrastáveis para o Astro
- Separação de pendências por conta
- Núcleo em `src/shared/` (reutilizável no mobile)

### Calendário e Produtividade
- Calendário integrado com visualização
- RSVP de convites .ICS
- Tarefas integradas com visões `Kanban` (`A Fazer`, `Em Andamento`, `Concluídas`) e `Lista`, adaptadas às variáveis de tema dos 17 skins do aplicativo

### IA Local Offline (Qwen 3 1.7B — Fases 1 e Busca/Regras, v1.0.456–v1.0.459)
- Motor isolado `llama-server.exe` (`llama.cpp`, MIT) + modelo `Qwen3-1.7B-Q4_K_M.gguf` baixados sob demanda via HTTPS com retomada e validação obrigatória SHA-256 em disco local (`%APPDATA%\allomail\ai-local`, nunca em pasta UNC de rede)
- Na `v1.0.457`, controle conservador de orçamento de contexto, limpeza de `<style>`/`<script>`/HTML residual, compactação de URLs extensas (`[link]`) e retry automático contra `exceed_context_size_error`
- Instalador Windows mantém ~127 MB; sem uso, o processo descarrega da RAM automaticamente (padrão 5 min -> `0 MB`), com fallback automático Vulkan -> CPU
- Isolamento em loopback (`127.0.0.1` + porta efêmera + `--api-key` aleatório) e delimitação `<email_nao_confiavel>` contra *prompt injection* (sem autonomia de envio ou exclusão)
- Aba **IA Local (Offline)** em `Configurações` (diagnóstico de hardware, download/desinstalação, teste rápido, chaves por área incluindo `useInSearch` e `useInRules`, tom/tamanho padrão e opções avançadas de memória/CPU/GPU)
- **ComposeModal:** redator por intenção, correção gramatical, ajuste de tom, encurtamento e tradução offline com streaming e revisão antes de inserir
- **EmailView:** botão `Resumir` (conversas/e-mails em 3 blocos offline com streaming, independente do Astro) e tradução 100% offline prioritária
- **EmailList (v1.0.459):** botão `IA` ("Pergunte à sua Caixa") que combina índice `MiniSearch`, ranqueamento local e carregamento sob demanda dos corpos no banco para responder perguntas com citações clicáveis
- **RulesModal (v1.0.459):** bloco **Montar regra por frase** que traduz frases em português para JSON validado e preenche o formulário de regra para revisão antes de salvar
- Dashboard de produtividade com métricas
- Dashboard comercial (CRM leve com detecção de contas comerciais)

### Configurações
- Regras automáticas de filtragem de e-mails (`RulesModal.tsx`, `rulesService.ts` — v1.0.461–v1.0.462): filtro por conta, busca, ordem de prioridade (`#1`, `#2`, ...) com Subir/Descer/Duplicar, leitura natural `QUANDO/SE/ENTÃO` com edição inline, simulação ao vivo de e-mails atingidos, execução seletiva por regra/pasta, matching em `bodyHtml` e acentos, ação `copyToFolder`, resolução segura multi-conta e sincronização IMAP pré-regra via `seedServerBaselines`
- Editor e gerador de assinatura com logo
- Snippets/Respostas Rápidas customizáveis
- Contatos corporativos com grupos
- Contatos VIP com prioridade
- Notificações nativas do sistema
- Central de Privacidade e Segurança
- Configurações de Backup
- Configurações de Proxy
- Configurações de Calendário
- Configurações de Sons e Aparência

### Aplicativos Integrados
- Dropbox (painel integrado)
- Google Drive (painel integrado)
- OneDrive (painel integrado)
- iCloud Drive (painel integrado)
- WhatsApp Web (painel integrado)

### Sincronização
- NetworkSync: snapshots criptografados em pasta de rede compartilhada (equipes)
- CloudSync: sincronização via IMAP (usa conta de e-mail como storage)
- Cópia automática de mailbox (.PST/.MBOX) em lotes uma vez por dia

### Atualização e Distribuição
- Auto-updater via GitHub Releases (electron-updater)
- Canal de resgate remoto (`update-policy.json`) para bloquear versões defeituosas
- Tela de instalação personalizada (UI PowerShell) igual à abertura do app
- Migração automática de pastas da instalação antiga ("Anectta MAIL" → "alloM@il")
- Instalador NSIS one-click (encerra versão antiga antes de instalar)

### Limpeza de Código, Blindagem e IA Local (v1.0.450 – v1.0.465)
- **v1.0.450:** Bloco mock legado removido do `preload.ts`: `mockEmails` (8 e-mails fictícios de protótipo) e 7 funções inativas (`fetchEmails`, `sendEmail`, `archiveEmail`, `snoozeEmail`, `deleteEmail`, `markAsRead`, `simulateIncomingEmail`), além das tipagens correspondentes em `electron.d.ts`.
- **v1.0.451:** Remoção dos ícones legados da marca antiga (`installerIcon.ico` e `uninstallerIcon.ico`).
- **v1.0.452:** Blindagem cirúrgica do Electron e do visualizador de e-mails (`electronSecurity.ts`, `emailCssSanitizer.ts`, `main.ts`, `index.html`, `EmailView.tsx`).
- **v1.0.453:** Modo Triagem GTD completo 100% local (`gtdUtils.ts`, `Sidebar.tsx`, `EmailList.tsx`, `EmailView.tsx`, `TasksView.tsx`, `SettingsModal.tsx`, `App.tsx`) preservando intacto o fluxo do Assistente Astro *(posteriormente removido na v1.0.458)*.
- **v1.0.454:** Bloqueio completo de sincronização, download automático em segundo plano (`useMailBackfill`), push (`IMAP IDLE` + `mail:stop-idle`), sincronização de flags (`useImapServerSync`) e abertura de pasta em contas marcadas como Arquivo (`archiveOnly`).
- **v1.0.455:** Parametrização do `Modo GTD` movida para `Configurações → Aplicativos` e seção `APLICATIVOS` da barra lateral com switch `Ativo / Off` (barra superior limpa) + `TasksView.tsx` adaptado às variáveis de tema dos 17 skins *(parte GTD removida na v1.0.458; adaptação aos temas mantida)*.
- **v1.0.456:** Fase 1 da IA Local Offline com Qwen 3 (1.7B) via `llama-server.exe` isolado (`localAi/`), download sob demanda com SHA-256, painel em Configurações e integração com streaming no `ComposeModal` e `EmailView`, com 457 testes unitários aprovados.
- **v1.0.457:** Correção do erro `HTTP 400 exceed_context_size_error` na IA Local (limpeza de HTML/scripts/links longos, orçamento dinâmico por `contextSize` e retry automático em `localAiPrompts.ts` e `localAiRuntime.ts`).
- **v1.0.458:** Remoção completa e definitiva do Modo GTD (decisão do usuário em 07/12/2026), mantendo intactos o Assistente Astro, a IA Local (Qwen 3) e o módulo de Tarefas (`Kanban` e `Lista` com suporte aos 17 temas), com 453 testes aprovados em 63 suítes.
- **v1.0.459:** Busca IA "Pergunte à sua Caixa" sobre o índice `MiniSearch` com fontes clicáveis (`EmailList.tsx`, `localAiRag.ts`) e Criador de Regras por frase em português (`RulesModal.tsx`, `localAiRuleParser.ts`), além dos toggles `useInSearch` e `useInRules` em Configurações, com 460 testes aprovados em 65 suítes.
- **v1.0.460:** Melhoria no "Pergunte à sua Caixa" (`localAiRag.ts`, `localAiPrompts.ts`, `EmailList.tsx`): priorização por recência via `getEmailTimestampMs`, suporte a buscas por termo/assunto além de perguntas específicas, decodificação de entidades HTML com recorte focado, `limit: 80` no FTS e datas formatadas em `dd/mm/aaaa HH:mm` (461 testes).
- **v1.0.461:** Correção geral do motor de regras (`rulesService.ts`, `useImapServerSync.ts`, `RulesModal.tsx`, `App.tsx`): correção de closure desatualizada em "Salvar e executar", matching insensível a acentos e sobre `bodyHtml`, avaliação isolada de `sender`/`senderEmail`, implementação de `copyToFolder`, resolução segura de pastas em multi-conta e `seedServerBaselines` para refletir movimentações/flags no servidor IMAP (465 testes).
- **v1.0.462:** Redesign da tela de Regras Automáticas (`RulesModal.tsx`, `rulesService.ts`, `App.tsx`): filtro por conta e busca, lista ordenada (`#1`, `#2`, ...) com Subir/Descer/Duplicar e botão rápido `Rodar`, leitor natural `QUANDO/SE/ENTÃO` com edição em 1 clique, formulário guiado em 2 passos com prévia ao vivo e sub-modal de execução seletiva por regra/pasta (466 testes em 66 suítes).
- **v1.0.463:** Remoção dos marcadores de categoria (`Finanças` etc.) e bolinha de prioridade alta no rodapé dos cards em `EmailList.tsx` e do selo `Prioridade Alta / Normal` no cabeçalho de `EmailView.tsx`.
- **v1.0.464:** Suavização visual exclusiva para e-mails já lidos em `EmailList.tsx` e `index.css` (fonte `font-normal` mais fina no remetente/assunto e fundo discreto/esmaecido nos 17 temas), preservando intactos os não lidos.
- **v1.0.465:** Expansão completa do agrupamento por conversas (`threadUtils.ts`, `EmailList.tsx`, `EmailView.tsx`, `EmailReaderModal.tsx`, `App.tsx`, `index.css`): balão duplo autoral clicável abaixo do avatar para expandir/recolher sub-mensagens na lista, checkbox de seleção múltipla no lugar do avatar no hover, escopo configurável no menu `⋮` (`Todas as pastas` com Recebidas + Enviadas por padrão ou `Apenas pasta atual`), autoexpansão opcional ao clicar, alternância `Remetente <-> Assunto` e recuo hierárquico com linhas-guia na lista e no painel de leitura (469 testes em 66 suítes).
- **v1.0.466–v1.0.467:** Precisão da Busca IA local (`localAiRag.ts`): bônus de recência reduzido (dominava o ranqueamento) e peso maior para correspondência de palavras-chave no assunto/corpo; reset do painel de busca IA ao fechar (`EmailList.tsx`).
- **v1.0.468:** Correção do resumo IA (`localAiPrompts.ts`) que interpretava e-mails legítimos como phishing — causa raiz: a tag `<email_nao_confiavel>` usada para envolver o conteúdo induzia o modelo Qwen 3 a gerar alertas de segurança; trocada por `<email_corpo>` com prompt neutro focado só em resumir fatos.
- **v1.0.469:** Melhoria do detector de phishing (`phishingDetector.ts`): regex da Caixa Econômica e Banco do Brasil ampliada para pegar spoofing de nome de exibição ("Gerenciador CAIXA Empresas"), e novo check para domínios fake-gov (`-gov.` que não é `.gov.br`) e domínios com números + palavra financeira.
- **v1.0.470:** Movimentação automática de e-mails classificados como phishing (nível `danger`) para o Lixo Eletrônico (`App.tsx`, `settings.ts`, `PrivacyCenterPanel.tsx`), com toggle próprio e respeito a remetentes confiáveis.
- **v1.0.471–v1.0.473 (revertido):** Tentativa de Cartões de Destaque (boleto/rastreio/NF/reunião via regex) e tags de categoria (Urgente/Suporte) na lista — **removidos a pedido do usuário** por poluição visual e falsos positivos (e-mails automáticos do Yahoo marcados como "Urgente"). Decisão: nenhum chip ou card novo na lista/visualizador além do que já existia (Astro, convite de calendário).
- **v1.0.474:** Correção do zoom que mudava sozinho ao abrir o app e durante o uso (`main.ts`, `ZoomControls.tsx`): reafirmação do zoom salvo em `dom-ready`, `did-finish-load` e no evento nativo `zoom-changed`, com aviso ao renderer (`zoom:changed`), e o controle exibe `···` até carregar o valor real (antes piscava 100%).
- **v1.0.475:** `Shift + ↓/↑` marca/desmarca e-mails em sequência a partir do primeiro marcado com o mouse (padrão Explorer/Gmail; voltar desmarca) — `useKeyboardShortcuts.ts`, `EmailList.tsx`, `App.tsx`.
- **v1.0.476:** `Esc` desmarca todos os e-mails selecionados.
- **v1.0.477:** Removido o contorno de foco claro em volta da caixa de seleção (mantido só no foco por teclado).
- **v1.0.478:** Correção dos Itens Enviados que iam para o Lixo eletrônico (`App.tsx`): o auto-lixo de phishing ignora pastas de saída e e-mails cujo remetente é uma das contas do próprio usuário; e-mails próprios já movidos para o Lixo são resgatados de volta para Enviados.
- **v1.0.479:** Fim da sobreposição momentânea avatar/caixa de seleção ao desmarcar em massa (transições sequenciadas).
- **v1.0.480:** **Central de Ajuda** (ver seção própria acima) — `HelpCenter.tsx`, `help/helpContent.ts`, `help/helpSearch.ts` (+ testes), `Sidebar.tsx`, `SettingsModal.tsx`, `SupportHelpPanel.tsx`, `useKeyboardShortcuts.ts`, `App.tsx`. Promovida a Latest em 10/12/2026.
- **v1.0.481:** **Central de Ajuda — Fase 2 (ajuda contextual)** — `HelpContext.tsx`, `helpTargets.ts` (+ testes), `HelpCenter.tsx`, `helpSearch.ts`, `SettingsModal.tsx`, `RulesModal.tsx`, `AccountSetupWizardView.tsx`, `ComposeModal.tsx`, `EmailList.tsx`, `App.tsx`.
- **v1.0.482:** Opção **Escudo de Privacidade** em Configurações → Aplicativos (`enablePrivacyShieldApp`, padrão visível) para ocultar o atalho do Escudo da lista de Aplicativos da barra lateral e do cabeçalho da barra recolhida; a Central de Privacidade continua em Configurações → Segurança e o escudo do painel de leitura não muda — `settings.ts`, `AppsSettingsPanel.tsx`, `Sidebar.tsx`. Promovida a Latest em 10/12/2026.
- **v1.0.483:** `Shift + ↓/↑` rola a lista junto com a seleção (`scrollIntoView` do e-mail do cursor), em todas as contas e na Caixa Unificada — `EmailList.tsx`.
- **v1.0.484:** **Busca refinada** (ver "Core de E-mail" e "Histórico de Problemas") — `shared/search/searchText.ts` (+ testes), `mailStore.ts`, `searchIndexService.ts`, `EmailList.tsx`, `electron.d.ts`.
- **v1.0.485:** **POP3 — ponto extra do protocolo** retirado (RFC 1939) e conserto de links `www..site` em e-mails já baixados — `pop3Client.ts` (+ testes), `phishingDetector.ts` (`repairLinkHost`, + testes), `EmailView.tsx`.
- **v1.0.486:** **Encaminhar sem texto próprio** (a mensagem original incluída ou um anexo já contam como conteúdo); avisos separados de destinatário/conteúdo que somem ao corrigir — `ComposeModal.tsx`.
- **v1.0.487:** **Lista única de Remetentes Bloqueados** (`settings.security.blockedSenders`): "mover para Lixo e bloquear" e o bloqueio do Astro gravam nela; a antiga lista oculta (`anectta_mail_spam_senders_v1` no localStorage) é migrada uma vez e apagada; bloqueio de `@domínio` vale para os próximos e-mails; ajuda explica como desbloquear — `App.tsx`, `helpContent.ts`.
- **v1.0.488:** Botão **Enviar E-mail** também à direita da barra Responder / Responder a todos / Encaminhar (o de baixo continua) — `ComposeModal.tsx`. Promovida a Latest em 14/12/2026 (clientes da v1.0.482 recebem junto as v1.0.483–v1.0.487, que seguem como pre-release no GitHub).
- **v1.0.489:** **Abrir uma conversa marca todas as mensagens dela como lidas** (as mostradas no painel de leitura, mesma regra de `getThreadMessagesForEmail`), no clique da lista, em nova aba e na janela flutuante — antes só a mensagem clicada ficava lida e a linha da conversa seguia "não lida" — `App.tsx` (`markOpenedAsRead`). **Promovida a Latest em 14/12/2026.**
- **v1.0.490:** Números nas pastas só na Caixa de Entrada; lidos esmaecidos (substituída pela v1.0.491).
- **v1.0.491:** Opção **Números nas pastas** em Configurações → Aparência (`appearance.folderCountMode`): *Só a Caixa de Entrada* (padrão), *Não lidos em todas* ou *Totais*. Na Caixa de Entrada, não lidos em destaque e, se tudo lido, total esmaecido. Regra única em `folderCountBadge.ts` (+ testes), usada pelo componente `FolderCount` do `Sidebar.tsx`; barra recolhida mostra só não lidos em destaque. **Promovida a Latest em 17/12/2026.**

---

## 6. Histórico de Problemas e Soluções

### Atualização Automática (Crítico — várias iterações)
- **Problema v1.0.220–1.0.225:** Updater destruía janelas antes do instalador iniciar → `window-all-closed` → `app.quit()` → processo morria antes do spawn. **Solução:** R1 — apenas ocultar janelas (`prepareForInstall`), nunca destruir.
- **Problema v1.0.224→1.0.225:** Instalador era processo filho do app → era encerrado junto com o app. **Solução:** R5 — iniciar instalador via `cmd /c start` (processo independente), nunca via `autoUpdater.quitAndInstall()`.
- **Regras R1–R5 no `updater.ts`** documentam os erros históricos para evitar regressões.
- **Versões bloqueadas remotamente** via `update-policy.json` para versões 220–225.

### App Travou e E-mails Sumiram (v1.0.449 → v1.0.450+)
- **Problema:** Implementação da Intranet (v1.0.450–1.0.456) corrompeu o app completamente.
- **Solução:** Revert completo via `git reset --hard 57d2672` + `git clean -fd` + `git push --force` + deleção das releases v1.0.450–1.0.456 no GitHub. Projeto restaurado para v1.0.449.

### Duplicidade de E-mails
- **Problema v1.0.411:** E-mails independentes com mesmo assunto viravam thread indevida.
- **Solução:** `threadUtils.ts` com chave de thread baseada em Message-ID, não só no assunto.

### Envio — Itens Enviados
- **Problema v1.0.434–1.0.435:** Anexos e registro de envio não apareciam nos Itens Enviados (POP3/IMAP).
- **Solução:** Garantir gravação no store antes do SMTP confirmar, com recuperação automática de falha.

### Rate Limit do Gmail
- **Problema:** Gmail retorna erro específico após muitos envios. App não identificava corretamente.
- **Solução:** `gmailRateLimit.ts` com detecção e formatação de mensagem amigável.

### Rascunhos Fantasma
- **Problema v1.0.427:** Abertura de outra mensagem sobrescrevia rascunho em edição.
- **Solução:** `composeDraftUtils.ts` com mutex de rascunho ativo.

### Contraste em Temas Claros
- **Problema v1.0.437:** Texto com cor preta padrão no HTML de e-mails ficava invisível em temas escuros.
- **Solução:** `smartDarkEmail.ts` que detecta e inverte cores de e-mails com fundo claro/branco.

### Falso Erro de Envio no Terra
- **Problema v1.0.355:** Teste de conta acusava erro de envio no Terra mesmo funcionando.
- **Solução:** `smtpEhlo.ts` com verificação de capacidades SMTP real antes de julgar erro.

### Zoom Mudando Sozinho
- **Problema (até v1.0.473):** O zoom variava sem padrão ao abrir o app e durante o uso; correções nativas do Electron não avisavam o renderer e o controle mostrava 100% antes de carregar o valor salvo.
- **Solução v1.0.474:** `configureZoomProtection` em `main.ts` reaplica o zoom salvo (`zoom.json`) em `dom-ready`, `did-finish-load` (+400 ms) e `zoom-changed`, enviando `zoom:changed`; `ZoomControls.tsx` só mostra a porcentagem após carregar.

### Itens Enviados no Lixo Eletrônico
- **Problema (até v1.0.477):** Todos os enviados de uma conta foram parar no Lixo eletrônico — o auto-lixo de phishing (v1.0.470) analisava o conteúdo citado das respostas.
- **Solução v1.0.478:** O auto-lixo ignora pastas de saída, Lixo/Lixeira e remetentes que são contas do próprio usuário; um efeito de resgate devolve à pasta Enviados os e-mails próprios que já estavam no Lixo.

### Busca Trazendo E-mails sem a Palavra
- **Problema (até v1.0.483):** Pesquisar "make" trazia e-mails onde a palavra não aparecia: o índice incluía endereços de links e textos escondidos de newsletters (333 de 367 resultados batiam só no corpo), a lista somava trechos no meio de palavras ("remake") e resultados da letra anterior.
- **Solução v1.0.484:** `shared/search/searchText.ts` com regra única para banco e lista; o FTS5 só gera candidatos e cada um é conferido no texto visível; pesquisa no banco 250 ms após parar de digitar; trecho + destaque na linha.

### Links "www..site" em E-mails POP3
- **Problema (até v1.0.484):** O cliente POP3 não retirava o ponto que o servidor acrescenta às linhas que começam com "." (RFC 1939). Quando a quebra de linha do HTML caía no meio de um endereço, o link virava `www..ohub.com.br` e não abria.
- **Solução v1.0.485:** `unstuffPop3Lines` em `pop3Client.ts` (e-mails novos chegam corretos) + `repairLinkHost` ao clicar em links (e-mails antigos; só o nome do site é consertado — textos antigos com ponto a mais ficam como estão).

### Bloqueio em Duas Listas
- **Problema (até v1.0.486):** O "mover para Lixo e bloquear" guardava numa lista oculta, que não aparecia em Configurações (só dava para desbloquear com "Não é Spam") e só reconhecia endereço exato — `@domínio` não bloqueava os próximos e-mails.
- **Solução v1.0.487:** Tudo em `settings.security.blockedSenders`, migração única da lista antiga após carregar as configurações do disco; a regra automática respeita a chave "Bloqueio de remetentes" (ligada por padrão).

### Conversa Continuava "Não Lida" Depois de Aberta
- **Problema (até v1.0.488):** A linha de uma conversa fica "não lida" se qualquer mensagem dela estiver não lida, mas abrir a conversa só marcava como lida a mensagem clicada.
- **Solução v1.0.489:** `markOpenedAsRead` em `App.tsx` marca como lidas todas as mensagens da conversa exibidas no painel de leitura (com conversas agrupadas).

### Colar Imagens e Arrastar Arquivos
- **Problema v1.0.441:** Ctrl+V e drag-and-drop de arquivos no editor pararam de funcionar após refatoração.
- **Solução:** Revisão dos handlers de evento no `ComposeModal.tsx`.

---

## 7. O Que NÃO Fazer (Restrições)

### Arquitetura
- **NÃO criar servidor próprio, VPS ou backend.** Tudo deve rodar localmente no computador do usuário.
- **NÃO colocar lógica de atualização fora de `updater.ts`.** O arquivo é isolado por razão.
- **NÃO usar `autoUpdater.quitAndInstall()`.** O instalador deve ser iniciado como processo independente (R5).
- **NÃO destruir janelas antes de iniciar o instalador** (R1). Apenas ocultar.
- **NÃO adicionar `setTimeout` entre download concluído e instalação** (R3).

### Visual e Marca
- **NÃO usar logotipos de Gmail, Outlook, Apple Mail, Yahoo, Hotmail ou qualquer provedor de terceiros.** Usar apenas selos próprios de `providerBadges.ts`.
- **NÃO copiar layouts, identidades visuais ou textos de concorrentes.**
- **NÃO usar emojis sem pedido explícito do usuário.**

### Código
- **NÃO incluir tokens, credenciais ou binários na pasta `release/`** em commits (está no `.gitignore`).
- **NÃO promover releases para Latest** sem pedido explícito do usuário.
- **NÃO alterar `update-policy.json`** sem pedido explícito.
- **NÃO usar `npm run dist`** no PowerShell — usar `npm.cmd run dist`.
- **Intranet está DEFINITIVAMENTE DESCARTADA** (v1.0.450–1.0.456): causou crash total do app e desaparecimento de todos os e-mails. Decisão tomada pelo usuário em 06/12/2026. **Nunca reimplementar, nunca sugerir.**
- **Modo GTD está DEFINITIVAMENTE DESCARTADO** (implementado em v1.0.453–v1.0.455 e removido integralmente na v1.0.458 em 07/12/2026 por decisão do usuário). **Não reimplementar nem sugerir GTD.**
- **Cuidados em blindagens futuras do Electron:**
  - Não ativar `EnableEmbeddedAsarIntegrityValidation` (Electron Fuses) enquanto o executável Windows não tiver certificado de Code Signing configurado (risco de falso positivo e falha no auto-updater).
  - Não mover o corpo do e-mail para `<iframe sandbox srcdoc>` sem refatorar junto o `smartDarkEmail.ts`, impressão, auto-altura e zoom (quebra temas escuros e layout).
  - Não apagar automaticamente o cache de anexos no `will-quit` (fecha/corrompe arquivos ainda abertos pelo usuário no Excel/Word/Acrobat).
- **Pesquisa:** não voltar a aceitar resultado só pelo índice (FTS5) nem por substring no meio da palavra; toda regra de correspondência fica em `shared/search/searchText.ts`, igual para banco e lista.
- **Bloqueio:** não criar outra lista de remetentes bloqueados; tudo vai para `settings.security.blockedSenders` (visível em Configurações → Segurança).
- **POP3:** não remover `unstuffPop3Lines` do `sendMultilineCommand`.

### Comportamento
- **NÃO responder em inglês.** Sempre português.
- **NÃO usar pixel tracking ou rastreamento externo.**
- **NÃO depender de internet para funcionalidades core** (e-mail funciona offline com dados já sincronizados).

---

## 8. Pendências e Próximos Passos

### Status Atual
- **Última versão no repositório:** v1.0.491 (publicada em 17/12/2026)
- **Versão estável (Latest para clientes):** v1.0.491 (promovida a Latest em 17/12/2026)
- **Branch:** `main` (único branch ativo)
- **Working tree:** limpo, 505 testes automatizados passando em 70 suítes

### Situação Pós-Revert
A implementação da Intranet (v1.0.450–1.0.456) foi **completamente descartada** pois causou:
- Travamento completo do app
- Desaparecimento de e-mails de todas as pastas

Todos os arquivos foram removidos (código-fonte, compilados em `dist-electron/`, releases no GitHub, tags git).

### Próximos Passos Sugeridos (a priorizar com o usuário)
1. ✅ **App funcionando normalmente** na v1.0.449 — confirmado pelo usuário em 06/12/2026.
2. **Mobile (projeto separado):** Sincronizar `providerBadges.ts` com a versão mais recente do desktop se houver divergência.
3. **Certificado de assinatura de código:** Atualmente a assinatura é pulada. Configurar certificado para evitar avisos do Windows Defender/SmartScreen.
4. **Prévia com código HTML (não investigado):** e-mails do oHub mostram `<HTML> <HEAD> <TITLE>…` na prévia da lista (visto em 13/12/2026); provavelmente pelo jeito como esse remetente monta a mensagem. Investigar se o usuário pedir.
5. **Qualquer nova feature:** Seguir o fluxo — incrementar versão no `package.json` → implementar → `npm.cmd run dist` → commit → push → verificar se é pré-release ou liberar para clientes.

> ⚠️ **Intranet:** funcionalidade **permanentemente cancelada** pelo usuário em 06/12/2026. Não está nos próximos passos e nunca estará.
> **Modo GTD:** funcionalidade **descontinuada e removida definitivamente** pelo usuário em 07/12/2026 (v1.0.458). Não reimplementar.

### Regras de Trabalho para a Próxima IA
1. Sempre ler `AGENTS.md` antes de qualquer implementação.
2. Incrementar versão + gerar instalador + commit + push ao finalizar qualquer alteração.
3. Nunca promover release para Latest sem pedido explícito.
4. Nunca alterar `updater.ts`, `installer.nsh` ou `installer-ui.ps1` sem avisar que exige teste N→N+1.
5. Responder sempre em português.
6. Nunca usar logos de terceiros — apenas `providerBadges.ts`.
7. Zero servidor próprio — tudo local.
