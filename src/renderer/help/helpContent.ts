/**
 * Conteúdo da Central de Ajuda do alloM@il.
 *
 * Tudo é estático e embutido no app (funciona sem internet, sem servidor).
 * Marcações aceitas nos textos:
 *   [[Ctrl]]  -> tecla desenhada (kbd)
 *   **texto** -> destaque em negrito
 */

export type HelpSettingsTab =
  | 'account'
  | 'composeSending'
  | 'appearance'
  | 'backup'
  | 'storage'
  | 'signature'
  | 'quickReplies'
  | 'notifications'
  | 'calendar'
  | 'apps'
  | 'security'
  | 'support'
  | 'version'
  | 'proxy'
  | 'localAi';

export type HelpAction =
  | { kind: 'settings'; tab: HelpSettingsTab; label: string }
  | { kind: 'wizard'; label: string }
  | { kind: 'rules'; label: string }
  | { kind: 'support'; label: string };

export type HelpBlock =
  | { type: 'p'; text: string }
  | { type: 'steps'; items: string[] }
  | { type: 'list'; items: string[] }
  | { type: 'tip'; text: string }
  | { type: 'warning'; text: string };

export interface HelpCategory {
  id: string;
  name: string;
  description: string;
}

export interface HelpArticle {
  id: string;
  categoryId: string;
  title: string;
  summary: string;
  /** Palavras extras para a busca (sinônimos, termos populares). */
  keywords?: string;
  blocks: HelpBlock[];
  actions?: HelpAction[];
  related?: string[];
}

export interface HelpFaq {
  question: string;
  answer: string;
  articleId?: string;
}

export const HELP_CATEGORIES: HelpCategory[] = [
  { id: 'start', name: 'Primeiros passos', description: 'Conheça o app e deixe tudo do seu jeito.' },
  { id: 'accounts', name: 'Contas e servidores', description: 'Conecte e ajuste suas contas de e-mail.' },
  { id: 'read', name: 'Ler e organizar', description: 'Pastas, seleção, conversas e busca.' },
  { id: 'write', name: 'Escrever e enviar', description: 'Novas mensagens, assinaturas e agendamento.' },
  { id: 'astro', name: 'Astro', description: 'O assistente que aprende com os seus e-mails.' },
  { id: 'ai', name: 'IA Local (offline)', description: 'Resumir, traduzir e escrever sem internet.' },
  { id: 'security', name: 'Segurança e privacidade', description: 'Golpes, spam, PIN e seus dados.' },
  { id: 'calendar', name: 'Calendário, contatos e tarefas', description: 'Convites, agenda, tarefas e VIPs.' },
  { id: 'apps', name: 'Apps integrados', description: 'Ferramentas web dentro do alloM@il.' },
  { id: 'backup', name: 'Backup e dados', description: 'Cópias de segurança, importação e espaço.' },
  { id: 'trouble', name: 'Solução de problemas', description: 'Quando algo não sai como esperado.' },
];

export const HELP_ARTICLES: HelpArticle[] = [
  // ───────────────────────── Primeiros passos ─────────────────────────
  {
    id: 'start-tour',
    categoryId: 'start',
    title: 'Conhecendo a tela principal',
    summary: 'Barra lateral, lista de mensagens e painel de leitura.',
    keywords: 'tela inicio interface layout onde fica',
    blocks: [
      { type: 'p', text: 'A tela do alloM@il tem três áreas principais:' },
      {
        type: 'list',
        items: [
          '**Barra lateral (esquerda):** suas contas, as pastas de cada uma, os Aplicativos e o acesso às Configurações (ícone de engrenagem no topo).',
          '**Lista de mensagens (centro):** os e-mails da pasta escolhida, agrupados por data, com a caixa de pesquisa no topo.',
          '**Painel de leitura (direita):** o e-mail aberto, com os botões Responder, Encaminhar, Excluir, Spam, Traduzir, Resumir e Mais.',
        ],
      },
      { type: 'tip', text: 'O ícone de ponto de interrogação, ao lado da engrenagem, abre esta Central de Ajuda. A tecla [[F1]] também abre.' },
    ],
    related: ['start-shortcuts', 'start-minimal', 'start-add-account'],
  },
  {
    id: 'start-add-account',
    categoryId: 'start',
    title: 'Adicionar sua primeira conta',
    summary: 'Gmail, Outlook, Microsoft 365, iCloud, Yahoo ou servidor próprio.',
    keywords: 'conta configurar adicionar conectar email novo cadastrar',
    blocks: [
      { type: 'steps', items: [
        'Abra **Configurações → Conta & Servidores** e clique em **Adicionar Conta**.',
        'Digite seu endereço de e-mail. O alloM@il procura sozinho os servidores do seu provedor.',
        'Para Gmail e Outlook/Microsoft 365, prefira o botão **Entrar com OAuth 2.0**: você faz login na página do provedor e não precisa de senha de aplicativo.',
        'Para os demais provedores, digite a senha e clique em **Testar e Conectar Conta**.',
      ] },
      { type: 'tip', text: 'Se os servidores não forem encontrados, o assistente mostra os campos para preenchimento manual.' },
    ],
    actions: [{ kind: 'wizard', label: 'Abrir assistente de nova conta' }],
    related: ['acc-oauth', 'acc-app-password', 'acc-manual'],
  },
  {
    id: 'start-shortcuts',
    categoryId: 'start',
    title: 'Atalhos de teclado essenciais',
    summary: 'Navegue, selecione e responda sem tirar as mãos do teclado.',
    keywords: 'atalho tecla teclado produtividade rapido',
    blocks: [
      { type: 'list', items: [
        '[[C]] escreve um novo e-mail.',
        '[[/]] ou [[Ctrl]] + [[K]] vai para a pesquisa.',
        '[[J]] / [[↓]] abre o próximo e-mail; [[K]] / [[↑]] abre o anterior.',
        '[[Shift]] + [[↓]] ou [[↑]] marca e-mails em sequência.',
        '[[E]] arquiva o e-mail aberto.',
        '[[S]] adia o e-mail aberto.',
        '[[Delete]] exclui o e-mail aberto.',
        '[[Esc]] fecha janelas e desmarca a seleção.',
        '[[Alt]] + [[S]] abre a aparência (temas e sons).',
        '[[Ctrl]] + [[Shift]] + [[F]] liga ou desliga o layout mínimo.',
        '[[Ctrl]] + [[+]] / [[Ctrl]] + [[-]] / [[Ctrl]] + [[0]] ajustam o zoom.',
        '[[F1]] abre esta Central de Ajuda.',
      ] },
      { type: 'tip', text: 'Os atalhos de uma letra não funcionam enquanto você digita em um campo de texto.' },
    ],
    related: ['read-select', 'read-navigate', 'start-zoom'],
  },
  {
    id: 'start-themes',
    categoryId: 'start',
    title: 'Escolher tema e sons',
    summary: '17 temas claros e escuros, cada um com seus efeitos sonoros.',
    keywords: 'tema skin cor escuro claro modo noturno som efeito aparencia numero contador quantidade pasta nao lidos',
    blocks: [
      { type: 'steps', items: [
        'Pressione [[Alt]] + [[S]] ou abra **Configurações → Aparência e Assistente**.',
        'Escolha um dos temas. A mudança aparece na hora.',
        'Ajuste ou desligue os efeitos sonoros na mesma tela.',
      ] },
      { type: 'p', text: 'Em **Números nas pastas**, escolha o que aparece ao lado das pastas: só a Caixa de Entrada (padrão), os não lidos de todas as pastas ou os totais. Na Caixa de Entrada, os não lidos ficam em destaque e, com tudo lido, o total aparece esmaecido.' },
      { type: 'tip', text: 'Nos temas escuros, e-mails recebidos com fundo branco são escurecidos automaticamente para não ofuscar.' },
    ],
    actions: [{ kind: 'settings', tab: 'appearance', label: 'Abrir Aparência' }],
    related: ['start-zoom', 'start-minimal'],
  },
  {
    id: 'start-zoom',
    categoryId: 'start',
    title: 'Aumentar ou diminuir o tamanho da tela',
    summary: 'Use o controle de zoom ou os atalhos com Ctrl.',
    keywords: 'zoom tamanho letra fonte grande pequeno aumentar diminuir',
    blocks: [
      { type: 'list', items: [
        '[[Ctrl]] + [[+]] aumenta.',
        '[[Ctrl]] + [[-]] diminui.',
        '[[Ctrl]] + [[0]] volta ao tamanho normal (100%).',
      ] },
      { type: 'p', text: 'Você também pode usar os botões **+** e **−** do controle de zoom, no canto superior direito, ao lado dos botões da janela. O valor escolhido fica salvo para a próxima vez que abrir o app.' },
    ],
    related: ['tr-zoom', 'start-themes'],
  },
  {
    id: 'start-minimal',
    categoryId: 'start',
    title: 'Layout mínimo para focar na leitura',
    summary: 'Esconda a barra lateral e ganhe espaço na tela.',
    keywords: 'layout minimo foco esconder barra lateral espaco tela cheia',
    blocks: [
      { type: 'p', text: 'Pressione [[Ctrl]] + [[Shift]] + [[F]] para esconder a barra lateral e deixar só a lista e o e-mail. Pressione de novo para voltar.' },
      { type: 'tip', text: 'Também dá para recolher apenas a barra lateral, deixando só os ícones das pastas, pelo botão no topo dela.' },
    ],
    related: ['start-tour', 'start-shortcuts'],
  },

  // ───────────────────────── Contas e servidores ─────────────────────────
  {
    id: 'acc-oauth',
    categoryId: 'accounts',
    title: 'Entrar com Gmail ou Outlook sem senha de aplicativo',
    summary: 'O login moderno (OAuth 2.0) é o jeito mais simples e seguro.',
    keywords: 'gmail google outlook hotmail microsoft 365 oauth login entrar',
    blocks: [
      { type: 'steps', items: [
        'No assistente de nova conta, digite seu e-mail do Gmail ou da Microsoft.',
        'Clique em **Entrar com OAuth 2.0**.',
        'Faça login na página do provedor e autorize o acesso.',
        'Pronto: o alloM@il conecta a conta sem guardar a sua senha.',
      ] },
      { type: 'tip', text: 'Com OAuth você não precisa ativar senha de aplicativo nem mexer em configurações avançadas do provedor.' },
    ],
    actions: [{ kind: 'wizard', label: 'Abrir assistente de nova conta' }],
    related: ['start-add-account', 'acc-app-password'],
  },
  {
    id: 'acc-app-password',
    categoryId: 'accounts',
    title: 'Quando o provedor pede senha de aplicativo',
    summary: 'Por que a senha normal não funciona e o que fazer.',
    keywords: 'senha app aplicativo gmail yahoo icloud verificacao duas etapas recusada',
    blocks: [
      { type: 'p', text: 'Contas com verificação em duas etapas costumam recusar a senha normal em programas de e-mail. Nesses casos o provedor gera uma **senha de aplicativo**, criada só para o alloM@il.' },
      { type: 'steps', items: [
        'Entre nas configurações de segurança da sua conta, no site do provedor.',
        'Procure por "senhas de app" ou "senhas de aplicativo" e gere uma nova.',
        'Copie a senha gerada e cole no campo de senha do assistente do alloM@il.',
      ] },
      { type: 'tip', text: 'Quando o assistente reconhece um provedor que exige senha de aplicativo, ele avisa logo após você digitar o e-mail.' },
      { type: 'warning', text: 'Para Gmail e Outlook, prefira o login OAuth 2.0: ele dispensa a senha de aplicativo.' },
    ],
    related: ['acc-oauth', 'tr-password'],
  },
  {
    id: 'acc-manual',
    categoryId: 'accounts',
    title: 'Configurar IMAP e SMTP manualmente',
    summary: 'Servidores, portas e tipo de segurança.',
    keywords: 'imap smtp pop3 porta servidor ssl tls starttls manual dominio empresa corporativo',
    blocks: [
      { type: 'p', text: 'Se o assistente não encontrar seus servidores, preencha os dados que o seu provedor ou o responsável pelo seu domínio informar:' },
      { type: 'list', items: [
        '**Entrada (IMAP ou POP3):** endereço do servidor, porta e segurança (SSL/TLS ou STARTTLS).',
        '**Saída (SMTP):** endereço do servidor, porta e segurança.',
        '**Usuário:** normalmente o próprio endereço de e-mail.',
      ] },
      { type: 'tip', text: 'Valores comuns: IMAP 993 com SSL/TLS e SMTP 465 com SSL/TLS ou 587 com STARTTLS. Confirme sempre com o seu provedor.' },
    ],
    actions: [{ kind: 'wizard', label: 'Abrir assistente de nova conta' }],
    related: ['acc-imap-pop', 'tr-sync'],
  },
  {
    id: 'acc-imap-pop',
    categoryId: 'accounts',
    title: 'IMAP ou POP3: qual escolher?',
    summary: 'Entenda a diferença antes de conectar a conta.',
    keywords: 'imap pop pop3 diferenca protocolo sincronizar celular',
    blocks: [
      { type: 'list', items: [
        '**IMAP (recomendado):** as mensagens ficam no servidor e tudo o que você faz (ler, mover, excluir) aparece também no celular e no webmail.',
        '**POP3:** baixa as mensagens para o computador. Mudanças feitas aqui não aparecem nos outros aparelhos.',
      ] },
      { type: 'tip', text: 'Use POP3 só se o seu provedor não oferecer IMAP ou se você quiser guardar tudo apenas neste computador.' },
    ],
    related: ['acc-manual', 'acc-multi'],
  },
  {
    id: 'acc-multi',
    categoryId: 'accounts',
    title: 'Usar várias contas ao mesmo tempo',
    summary: 'Cada conta com suas pastas, todas na mesma barra lateral.',
    keywords: 'varias contas multiplas trocar conta outra conta',
    blocks: [
      { type: 'p', text: 'Adicione quantas contas quiser. Cada uma aparece na barra lateral com as suas próprias pastas; clique no nome da conta para trocar.' },
      { type: 'tip', text: 'Ao escrever um e-mail, escolha no campo **De:** de qual conta ele vai sair.' },
    ],
    actions: [{ kind: 'settings', tab: 'account', label: 'Abrir Conta & Servidores' }],
    related: ['acc-unified', 'acc-edit'],
  },
  {
    id: 'acc-unified',
    categoryId: 'accounts',
    title: 'Caixa de Entrada Unificada',
    summary: 'Veja os e-mails de todas as contas em um só lugar.',
    keywords: 'unificada todas contas juntas mesma caixa',
    blocks: [
      { type: 'p', text: 'A Caixa Unificada junta as Caixas de Entrada de todas as suas contas em uma única lista, em ordem de chegada.' },
      { type: 'p', text: 'Para mostrar ou esconder, use a opção **Exibir Caixa Unificada** na barra lateral.' },
    ],
    related: ['acc-multi'],
  },
  {
    id: 'acc-edit',
    categoryId: 'accounts',
    title: 'Alterar ou remover uma conta',
    summary: 'Troque senha, servidores ou o nome exibido.',
    keywords: 'editar conta alterar senha remover excluir conta nome exibicao',
    blocks: [
      { type: 'steps', items: [
        'Abra **Configurações → Conta & Servidores**.',
        'Escolha a conta e altere o que precisar: nome, senha ou servidores.',
        'Clique em salvar para aplicar.',
      ] },
      { type: 'warning', text: 'Ao remover uma conta, as mensagens dela deixam de aparecer neste computador. Se usa IMAP, elas continuam no servidor do provedor.' },
    ],
    actions: [{ kind: 'settings', tab: 'account', label: 'Abrir Conta & Servidores' }],
    related: ['acc-multi', 'tr-password'],
  },
  {
    id: 'acc-proxy',
    categoryId: 'accounts',
    title: 'Usar um servidor proxy',
    summary: 'Para redes de empresa que exigem proxy.',
    keywords: 'proxy rede empresa firewall conexao',
    blocks: [
      { type: 'p', text: 'Se a sua rede só permite acesso à internet por um proxy, informe o endereço e a porta em **Configurações → Servidor Proxy**. O responsável pela TI da sua empresa passa esses dados.' },
    ],
    actions: [{ kind: 'settings', tab: 'proxy', label: 'Abrir Servidor Proxy' }],
    related: ['tr-sync'],
  },

  // ───────────────────────── Ler e organizar ─────────────────────────
  {
    id: 'read-select',
    categoryId: 'read',
    title: 'Selecionar vários e-mails de uma vez',
    summary: 'Caixa de seleção, Shift + setas, Ctrl + clique e Esc.',
    keywords: 'marcar selecionar varios massa lote shift ctrl esc desmarcar todos',
    blocks: [
      { type: 'steps', items: [
        'Passe o mouse sobre a foto do remetente e clique na caixa de seleção do primeiro e-mail.',
        'Segure [[Shift]] e use [[↓]] ou [[↑]] para estender a seleção. Ao voltar, os e-mails são desmarcados.',
        'Para escolher e-mails fora de sequência, use [[Ctrl]] + clique.',
        'Pressione [[Esc]] para desmarcar tudo.',
      ] },
      { type: 'tip', text: 'Com vários e-mails marcados, o botão Excluir do painel de leitura vale para todos eles.' },
    ],
    related: ['read-navigate', 'start-shortcuts', 'read-folders'],
  },
  {
    id: 'read-navigate',
    categoryId: 'read',
    title: 'Navegar pela lista com o teclado',
    summary: 'Passe de um e-mail para outro sem usar o mouse.',
    keywords: 'navegar proximo anterior seta j k teclado',
    blocks: [
      { type: 'list', items: [
        '[[J]] ou [[↓]] abre o próximo e-mail.',
        '[[K]] ou [[↑]] abre o anterior.',
        '[[E]] arquiva, [[S]] adia e [[Delete]] exclui o e-mail aberto.',
      ] },
    ],
    related: ['start-shortcuts', 'read-select'],
  },
  {
    id: 'read-threads',
    categoryId: 'read',
    title: 'Conversas agrupadas',
    summary: 'Veja as respostas de um mesmo assunto juntas.',
    keywords: 'conversa thread agrupar respostas assunto encadeado',
    blocks: [
      { type: 'p', text: 'Quando um e-mail faz parte de uma conversa, aparece um pequeno balão abaixo da foto do remetente. Clique nele para expandir ou recolher as outras mensagens.' },
      { type: 'p', text: 'No menu **⋮** da lista você escolhe se a conversa junta mensagens de **todas as pastas** (recebidas e enviadas) ou **só da pasta atual**, se ela abre sozinha ao clicar e se a lista mostra primeiro o remetente ou o assunto.' },
    ],
    related: ['read-select', 'read-search'],
  },
  {
    id: 'read-folders',
    categoryId: 'read',
    title: 'Criar e organizar pastas',
    summary: 'Nova pasta, renomear, mover e favoritar.',
    keywords: 'pasta criar nova renomear mover copiar excluir subpasta favoritos organizar',
    blocks: [
      { type: 'steps', items: [
        'Clique com o botão direito em uma pasta da barra lateral.',
        'Escolha **Nova Pasta...**, **Renomear Pasta**, **Copiar Pasta**, **Mover Pasta** ou **Excluir Pasta**.',
        'Para mover e-mails, arraste-os da lista até a pasta desejada.',
      ] },
      { type: 'tip', text: 'O mesmo menu tem **Marcar Todas como Lidas** e **Classificar Subpastas A a Z**.' },
    ],
    related: ['read-archive', 'read-rules'],
  },
  {
    id: 'read-archive',
    categoryId: 'read',
    title: 'Arquivar mensagens',
    summary: 'Tire da Caixa de Entrada sem excluir.',
    keywords: 'arquivar arquivo guardar limpar caixa',
    blocks: [
      { type: 'p', text: 'Arquivar tira o e-mail da Caixa de Entrada e guarda na pasta **Arquivados**, sem excluir.' },
      { type: 'list', items: [
        'Pressione [[E]] com o e-mail aberto, ou',
        'Clique em **Mais → Arquivar** no painel de leitura.',
      ] },
    ],
    related: ['read-snooze', 'read-folders'],
  },
  {
    id: 'read-snooze',
    categoryId: 'read',
    title: 'Adiar um e-mail',
    summary: 'O e-mail some agora e volta na hora escolhida.',
    keywords: 'adiar snooze depois lembrar mais tarde voltar',
    blocks: [
      { type: 'steps', items: [
        'Abra o e-mail e clique em **Mais → Adiar** (ou pressione [[S]]).',
        'Escolha quando ele deve voltar, por exemplo: daqui a 3 horas, amanhã às 09:00 ou próxima segunda às 09:00.',
      ] },
      { type: 'p', text: 'Enquanto espera, o e-mail fica na pasta **Snoozed (Adiados)**.' },
    ],
    related: ['read-followup', 'read-archive'],
  },
  {
    id: 'read-followup',
    categoryId: 'read',
    title: 'Lembrete se não houver resposta',
    summary: 'Seja avisado quando alguém não responder.',
    keywords: 'lembrete follow-up followup cobrar resposta aviso',
    blocks: [
      { type: 'steps', items: [
        'Abra o e-mail e clique em **Mais → Lembrete**.',
        'Escolha o prazo: 24 horas, 2 dias, 3 dias ou 1 semana.',
      ] },
      { type: 'p', text: 'Se ninguém responder até lá, o alloM@il avisa para você cobrar.' },
    ],
    related: ['read-snooze', 'cal-tasks'],
  },
  {
    id: 'read-search',
    categoryId: 'read',
    title: 'Pesquisar mensagens',
    summary: 'Encontre e-mails por palavra, remetente ou anexo.',
    keywords: 'pesquisar procurar busca buscar encontrar filtro achar',
    blocks: [
      { type: 'p', text: 'Clique na caixa de pesquisa no topo da lista, ou pressione [[/]] ou [[Ctrl]] + [[K]], e digite o que procura. A busca olha assunto, remetente, destinatários, texto e nome dos anexos.' },
      { type: 'tip', text: 'A pesquisa é feita no seu computador, por isso é rápida e funciona sem internet.' },
      { type: 'p', text: 'Com a IA Local instalada, o botão **IA** ao lado da pesquisa permite fazer perguntas em linguagem natural sobre os seus e-mails.' },
    ],
    related: ['ai-ask', 'tr-missing'],
  },
  {
    id: 'read-deleted',
    categoryId: 'read',
    title: 'Recuperar um e-mail excluído',
    summary: 'Onde ficam as mensagens apagadas.',
    keywords: 'lixeira apagado excluido recuperar deletado restaurar desfazer',
    blocks: [
      { type: 'steps', items: [
        'Abra a pasta **Itens Excluídos** da conta na barra lateral.',
        'Encontre a mensagem e arraste-a de volta para a Caixa de Entrada (ou outra pasta).',
      ] },
      { type: 'warning', text: 'Ao usar **Limpar Pasta / Excluir Tudo** em Itens Excluídos, as mensagens são apagadas de vez.' },
    ],
    related: ['tr-missing', 'read-folders'],
  },
  {
    id: 'read-rules',
    categoryId: 'read',
    title: 'Regras automáticas',
    summary: 'Mova, marque ou encaminhe e-mails sozinho.',
    keywords: 'regra filtro automatico automatizar mover encaminhar organizar sozinho',
    blocks: [
      { type: 'p', text: 'As regras agem nos e-mails que chegam: por remetente, assunto, texto, anexo, tamanho ou pasta. Elas podem arquivar, copiar ou mover para uma pasta, marcar como importante, colocar estrela ou encaminhar.' },
      { type: 'steps', items: [
        'Abra **Configurações → Regras de e-mails**.',
        'Crie a regra em dois passos (quando acontecer e o que fazer) e veja na prévia quais e-mails seriam atingidos.',
        'Salve. Use **Rodar** para aplicar também nos e-mails que já estão nas pastas.',
      ] },
      { type: 'tip', text: 'A ordem das regras importa: a de cima é avaliada primeiro. Use Subir e Descer para reorganizar.' },
    ],
    actions: [{ kind: 'rules', label: 'Abrir Regras de e-mails' }],
    related: ['ai-rules', 'read-folders'],
  },

  // ───────────────────────── Escrever e enviar ─────────────────────────
  {
    id: 'write-new',
    categoryId: 'write',
    title: 'Escrever um novo e-mail',
    summary: 'Abra a janela de mensagem e escolha a conta de envio.',
    keywords: 'escrever novo email mensagem compor redigir enviar',
    blocks: [
      { type: 'steps', items: [
        'Clique em **Novo E-mail** ou pressione [[C]].',
        'Preencha Para, Assunto e o texto. Use Cc e CCO se precisar.',
        'Confira a conta de envio e clique em **Enviar**.',
      ] },
      { type: 'tip', text: 'Ao digitar um nome no campo Para, o app sugere contatos e grupos salvos.' },
    ],
    related: ['write-attachments', 'write-signature', 'write-undo'],
  },
  {
    id: 'write-reply',
    categoryId: 'write',
    title: 'Responder, responder a todos e encaminhar',
    summary: 'Qual botão usar em cada situação.',
    keywords: 'responder resposta todos encaminhar repassar',
    blocks: [
      { type: 'list', items: [
        '**Responder:** só para quem enviou.',
        '**Responder a todos:** para o remetente e todos os destinatários.',
        '**Encaminhar:** envia o e-mail (com anexos) para outra pessoa.',
      ] },
      { type: 'tip', text: 'O Astro pode sugerir respostas prontas com base no seu histórico. Veja o artigo sobre sugestões do Astro.' },
    ],
    related: ['astro-replies', 'write-quick'],
  },
  {
    id: 'write-signature',
    categoryId: 'write',
    title: 'Criar assinatura',
    summary: 'Uma assinatura por conta, com texto e logo.',
    keywords: 'assinatura rodape logo cartao',
    blocks: [
      { type: 'steps', items: [
        'Abra **Configurações → Assinatura de E-mail**.',
        'Escolha a conta e monte a assinatura no editor, ou use o gerador com logo.',
        'Salve. A assinatura entra automaticamente nas novas mensagens dessa conta.',
      ] },
    ],
    actions: [{ kind: 'settings', tab: 'signature', label: 'Abrir Assinatura de E-mail' }],
    related: ['write-new', 'write-quick'],
  },
  {
    id: 'write-quick',
    categoryId: 'write',
    title: 'Respostas rápidas',
    summary: 'Textos prontos para inserir com um clique.',
    keywords: 'resposta rapida modelo template snippet texto pronto',
    blocks: [
      { type: 'p', text: 'Cadastre frases e respostas que você usa sempre em **Configurações → Respostas Rápidas** e insira-as na janela de mensagem sem precisar digitar de novo.' },
    ],
    actions: [{ kind: 'settings', tab: 'quickReplies', label: 'Abrir Respostas Rápidas' }],
    related: ['write-signature', 'astro-replies'],
  },
  {
    id: 'write-schedule',
    categoryId: 'write',
    title: 'Agendar o envio de um e-mail',
    summary: 'Escolha data e hora; o app envia sozinho.',
    keywords: 'agendar programar enviar depois horario send later',
    blocks: [
      { type: 'steps', items: [
        'Escreva a mensagem normalmente.',
        'Clique em **Agendar Envio** na janela de mensagem.',
        'Escolha a data e a hora e confirme.',
      ] },
      { type: 'warning', text: 'O alloM@il precisa estar aberto no horário agendado para enviar a mensagem.' },
    ],
    related: ['write-undo', 'write-new'],
  },
  {
    id: 'write-undo',
    categoryId: 'write',
    title: 'Desfazer um envio',
    summary: 'Alguns segundos para mudar de ideia.',
    keywords: 'desfazer cancelar envio enviei errado voltar',
    blocks: [
      { type: 'p', text: 'Logo depois de clicar em Enviar aparece um aviso com contagem regressiva. Enquanto ela corre, clique em **Desfazer** para voltar à mensagem, ou em **Enviar agora** para não esperar.' },
      { type: 'p', text: 'O tempo (até 30 segundos, padrão 8) é ajustado em **Configurações → Redação & Envio**.' },
    ],
    actions: [{ kind: 'settings', tab: 'composeSending', label: 'Abrir Redação & Envio' }],
    related: ['write-schedule'],
  },
  {
    id: 'write-attachments',
    categoryId: 'write',
    title: 'Anexar arquivos e imagens',
    summary: 'Arraste, cole ou escolha arquivos.',
    keywords: 'anexo anexar arquivo imagem foto colar arrastar pdf',
    blocks: [
      { type: 'list', items: [
        'Arraste arquivos do computador para a janela de mensagem.',
        'Cole uma imagem copiada com [[Ctrl]] + [[V]] direto no texto.',
        'Ou use o botão de anexo para escolher os arquivos.',
      ] },
      { type: 'warning', text: 'Provedores costumam limitar o tamanho total dos anexos (em geral entre 20 e 25 MB).' },
    ],
    related: ['write-new', 'sec-attachments'],
  },
  {
    id: 'write-spellcheck',
    categoryId: 'write',
    title: 'Corretor ortográfico',
    summary: 'Escolha os idiomas da correção.',
    keywords: 'corretor ortografico ortografia erro digitacao idioma dicionario',
    blocks: [
      { type: 'p', text: 'Palavras com erro ficam sublinhadas enquanto você escreve. As opções do corretor ficam em **Configurações → Redação & Envio**.' },
      { type: 'tip', text: 'Com a IA Local você também pode pedir uma correção gramatical completa do texto.' },
    ],
    actions: [{ kind: 'settings', tab: 'composeSending', label: 'Abrir Redação & Envio' }],
    related: ['ai-compose'],
  },

  // ───────────────────────── Astro ─────────────────────────
  {
    id: 'astro-vs-ai',
    categoryId: 'astro',
    title: 'Astro ou IA Local: qual a diferença?',
    summary: 'Dois assistentes, cada um com seu papel.',
    keywords: 'astro ia inteligencia artificial diferenca assistente qwen',
    blocks: [
      { type: 'list', items: [
        '**Astro:** aprende com os e-mails que você já enviou. Sugere respostas no seu estilo, monta o Resumo do dia e lista Pendências. Funciona sem instalar nada.',
        '**IA Local:** um modelo de linguagem que você instala opcionalmente. Resume, traduz, reescreve e responde perguntas sobre a sua caixa.',
      ] },
      { type: 'tip', text: 'Os dois rodam no seu computador. Nenhum deles envia seus e-mails para fora.' },
    ],
    related: ['astro-replies', 'ai-install', 'sec-local'],
  },
  {
    id: 'astro-replies',
    categoryId: 'astro',
    title: 'Sugestões de resposta do Astro',
    summary: 'Respostas no seu estilo, prontas para revisar.',
    keywords: 'astro sugestao resposta pronta automatica',
    blocks: [
      { type: 'p', text: 'Ao abrir um e-mail parecido com outros que você já respondeu, o Astro mostra uma sugestão de resposta baseada no que você costuma escrever.' },
      { type: 'steps', items: [
        'Leia a sugestão que aparece no e-mail aberto.',
        'Use-a para começar a resposta e ajuste o que quiser antes de enviar.',
      ] },
      { type: 'tip', text: 'Quanto mais e-mails você envia pelo alloM@il, melhores ficam as sugestões.' },
    ],
    related: ['astro-vs-ai', 'astro-settings'],
  },
  {
    id: 'astro-daily',
    categoryId: 'astro',
    title: 'Resumo do dia',
    summary: 'O que precisa da sua atenção hoje.',
    keywords: 'resumo dia diario hoje astro painel',
    blocks: [
      { type: 'p', text: 'Clique em **Resumo do dia**, na barra superior, para ver em um só painel o que precisa da sua atenção hoje.' },
      { type: 'tip', text: 'O painel pode ser arrastado para qualquer lugar da tela.' },
    ],
    related: ['astro-pending', 'astro-settings'],
  },
  {
    id: 'astro-pending',
    categoryId: 'astro',
    title: 'Pendências do Astro',
    summary: 'Pedidos e respostas que ficaram para trás.',
    keywords: 'pendencias pendente esquecido astro aguardando',
    blocks: [
      { type: 'p', text: 'O botão **Pendências**, na barra superior, lista mensagens que parecem pedir uma ação sua e ainda não foram respondidas, separadas por conta.' },
    ],
    related: ['astro-daily', 'read-followup'],
  },
  {
    id: 'astro-settings',
    categoryId: 'astro',
    title: 'Ligar, desligar e ajustar o Astro',
    summary: 'Escolha o que o Astro mostra.',
    keywords: 'astro configurar desligar ligar ajustar vip sugestao',
    blocks: [
      { type: 'p', text: 'Em **Configurações → Aparência e Assistente** você liga ou desliga as sugestões, o Resumo do dia e as Pendências, e vê as sugestões de remetentes VIP e de e-mails que você nunca abre.' },
    ],
    actions: [{ kind: 'settings', tab: 'appearance', label: 'Abrir Aparência e Assistente' }],
    related: ['astro-replies', 'cal-vip'],
  },

  // ───────────────────────── IA Local ─────────────────────────
  {
    id: 'ai-install',
    categoryId: 'ai',
    title: 'Instalar a IA Local',
    summary: 'Download único de cerca de 1,15 GB, que depois funciona offline.',
    keywords: 'instalar ia local baixar ativar modelo qwen offline download',
    blocks: [
      { type: 'steps', items: [
        'Abra **Configurações → IA Local (Offline)**.',
        'Veja o diagnóstico do seu computador.',
        'Clique em **Baixar e Ativar IA Local** e aguarde o download.',
        'Use o teste rápido para confirmar que está funcionando.',
      ] },
      { type: 'tip', text: 'Depois de alguns minutos sem uso, a IA sai da memória sozinha, sem deixar o computador lento.' },
      { type: 'p', text: 'Para remover, use **Desinstalar e liberar espaço** na mesma tela.' },
    ],
    actions: [{ kind: 'settings', tab: 'localAi', label: 'Abrir IA Local' }],
    related: ['astro-vs-ai', 'tr-ai'],
  },
  {
    id: 'ai-summarize',
    categoryId: 'ai',
    title: 'Resumir um e-mail ou conversa',
    summary: 'Os pontos principais em três blocos.',
    keywords: 'resumir resumo resumo ia longo conversa',
    blocks: [
      { type: 'p', text: 'Com o e-mail aberto, clique em **Resumir** no painel de leitura. O resumo aparece aos poucos, gerado no seu computador.' },
      { type: 'tip', text: 'Em conversas longas, o resumo considera todas as mensagens do assunto.' },
    ],
    actions: [{ kind: 'settings', tab: 'localAi', label: 'Abrir IA Local' }],
    related: ['ai-translate', 'ai-install'],
  },
  {
    id: 'ai-translate',
    categoryId: 'ai',
    title: 'Traduzir e-mails sem internet',
    summary: 'Tradução feita no seu computador.',
    keywords: 'traduzir traducao idioma ingles espanhol lingua',
    blocks: [
      { type: 'p', text: 'Clique em **Traduzir** no painel de leitura. Com a IA Local instalada, a tradução é feita no seu computador, sem enviar o texto para nenhum serviço.' },
      { type: 'tip', text: 'Na janela de mensagem você também pode traduzir o texto que está escrevendo antes de enviar.' },
    ],
    related: ['ai-summarize', 'ai-compose'],
  },
  {
    id: 'ai-compose',
    categoryId: 'ai',
    title: 'Escrever e revisar com a IA',
    summary: 'Redigir, corrigir, mudar o tom ou encurtar.',
    keywords: 'escrever ia redigir corrigir gramatica tom formal encurtar reescrever revisar',
    blocks: [
      { type: 'p', text: 'Na janela de mensagem, as ferramentas da IA Local permitem:' },
      { type: 'list', items: [
        'Escrever um e-mail a partir do que você quer dizer.',
        'Corrigir gramática e ortografia.',
        'Ajustar o tom (mais formal ou mais leve).',
        'Encurtar o texto.',
        'Traduzir.',
      ] },
      { type: 'tip', text: 'Você sempre revisa o resultado antes de ele entrar no e-mail. A IA nunca envia nada sozinha.' },
    ],
    related: ['ai-translate', 'write-spellcheck'],
  },
  {
    id: 'ai-ask',
    categoryId: 'ai',
    title: 'Pergunte à sua Caixa',
    summary: 'Faça perguntas sobre os seus e-mails.',
    keywords: 'pergunte caixa pergunta ia busca inteligente perguntar',
    blocks: [
      { type: 'steps', items: [
        'Clique no botão **IA** ao lado da pesquisa da lista.',
        'Escreva a pergunta, por exemplo: "Qual foi o último orçamento que a Marina mandou?".',
        'A resposta vem com links para os e-mails usados como fonte.',
      ] },
      { type: 'tip', text: 'Ligue ou desligue esse recurso em Configurações → IA Local (Offline).' },
    ],
    actions: [{ kind: 'settings', tab: 'localAi', label: 'Abrir IA Local' }],
    related: ['read-search', 'ai-install'],
  },
  {
    id: 'ai-rules',
    categoryId: 'ai',
    title: 'Criar regra escrevendo uma frase',
    summary: 'Descreva a regra e a IA preenche o formulário.',
    keywords: 'regra frase ia criar regra automatica texto',
    blocks: [
      { type: 'steps', items: [
        'Abra **Regras de e-mails** e comece uma nova regra.',
        'No bloco **Montar regra por frase**, escreva algo como: "e-mails do banco vão para a pasta Finanças".',
        'Confira o formulário preenchido e salve.',
      ] },
    ],
    actions: [{ kind: 'rules', label: 'Abrir Regras de e-mails' }],
    related: ['read-rules'],
  },

  // ───────────────────────── Segurança e privacidade ─────────────────────────
  {
    id: 'sec-junk-why',
    categoryId: 'security',
    title: 'Por que um e-mail foi para o Lixo Eletrônico?',
    summary: 'Como o app decide e como desfazer.',
    keywords: 'lixo eletronico spam junk foi para o lixo sumiu golpe phishing',
    blocks: [
      { type: 'p', text: 'Um e-mail vai para o Lixo eletrônico quando:' },
      { type: 'list', items: [
        'O remetente ou o domínio está na sua lista de bloqueados.',
        'Você marcou um e-mail anterior desse remetente como **Spam**.',
        'A proteção contra golpes identificou sinais fortes de fraude e a opção **Mover golpes para o Lixo Eletrônico** está ligada.',
        'O próprio provedor (Gmail, Outlook etc.) já entregou a mensagem como spam.',
      ] },
      { type: 'steps', items: [
        'Abra o e-mail no Lixo eletrônico.',
        'Clique em **Não é spam**: a mensagem volta para a Caixa de Entrada.',
      ] },
    ],
    actions: [{ kind: 'settings', tab: 'security', label: 'Abrir Segurança' }],
    related: ['sec-scam', 'sec-spam'],
  },
  {
    id: 'sec-scam',
    categoryId: 'security',
    title: 'Como o alloM@il identifica golpes',
    summary: 'Banco falso, link disfarçado e anexos perigosos.',
    keywords: 'golpe phishing fraude falso banco link suspeito alerta seguranca',
    blocks: [
      { type: 'p', text: 'A **Proteção contra golpes** analisa cada e-mail no seu computador e avisa quando encontra sinais como:' },
      { type: 'list', items: [
        'Remetente que se passa por banco, empresa ou órgão do governo.',
        'Link cujo texto mostra um endereço e leva a outro.',
        'Domínios que imitam endereços conhecidos com letras parecidas.',
        'Anexos com extensão perigosa ou executável disfarçado.',
      ] },
      { type: 'warning', text: 'Mesmo sem alerta, desconfie de pedidos urgentes de pagamento, senha ou dados pessoais.' },
    ],
    actions: [{ kind: 'settings', tab: 'security', label: 'Abrir Segurança' }],
    related: ['sec-junk-why', 'sec-attachments'],
  },
  {
    id: 'sec-spam',
    categoryId: 'security',
    title: 'Marcar como spam e bloquear remetentes',
    summary: 'Pare de receber mensagens indesejadas.',
    keywords: 'spam bloquear desbloquear remetente dominio bloqueado indesejado propaganda marketing descadastrar',
    blocks: [
      { type: 'p', text: 'Com o e-mail aberto, clique em **Spam**. A mensagem vai para o Lixo eletrônico, e os próximos e-mails desse remetente também.' },
      { type: 'p', text: 'Para bloquear endereços ou domínios inteiros, use a lista de bloqueados em **Configurações → Segurança**.' },
      { type: 'p', text: 'Todo bloqueio, feito por qualquer caminho, aparece em **Configurações → Segurança → Remetentes Bloqueados**. Para desbloquear, abra a lista e clique na lixeira ao lado do endereço ou domínio. Também dá para abrir o e-mail no Lixo eletrônico e clicar em **Não é Spam**.' },
      { type: 'tip', text: 'Em newsletters legítimas, o botão **Cancelar inscrição** (quando aparece) é mais eficaz que marcar como spam.' },
    ],
    actions: [{ kind: 'settings', tab: 'security', label: 'Abrir Segurança' }],
    related: ['sec-junk-why'],
  },
  {
    id: 'sec-images',
    categoryId: 'security',
    title: 'Imagens externas e rastreadores',
    summary: 'Evite que saibam quando você abriu o e-mail.',
    keywords: 'imagem bloqueada rastreador pixel privacidade exibir imagens',
    blocks: [
      { type: 'p', text: 'Alguns e-mails trazem imagens invisíveis que avisam ao remetente que você abriu a mensagem. O alloM@il pode bloquear esses rastreadores e as imagens externas.' },
      { type: 'p', text: 'Quando as imagens estiverem bloqueadas, clique em **Exibir imagem** no e-mail para carregá-las só daquela vez.' },
    ],
    actions: [{ kind: 'settings', tab: 'security', label: 'Abrir Segurança' }],
    related: ['sec-local'],
  },
  {
    id: 'sec-pin',
    categoryId: 'security',
    title: 'Bloquear o app com PIN',
    summary: 'Proteja seus e-mails quando sair de perto.',
    keywords: 'pin senha bloquear app trancar bloqueio esqueci',
    blocks: [
      { type: 'steps', items: [
        'Abra **Configurações → Segurança**.',
        'Ligue **Bloquear o alloM@il com PIN** e crie um PIN de 4 a 8 dígitos (ou uma senha de 6 ou mais caracteres).',
        'Guarde o código de recuperação mostrado na tela.',
      ] },
      { type: 'tip', text: 'Esqueceu o PIN? Na tela de bloqueio, clique em **Esqueci o PIN** e escolha como confirmar que é você.' },
    ],
    actions: [{ kind: 'settings', tab: 'security', label: 'Abrir Segurança' }],
    related: ['sec-local'],
  },
  {
    id: 'sec-attachments',
    categoryId: 'security',
    title: 'Anexos perigosos',
    summary: 'Por que alguns anexos são bloqueados.',
    keywords: 'anexo bloqueado perigoso virus exe executavel nao abre',
    blocks: [
      { type: 'p', text: 'Arquivos que podem executar programas no seu computador (como .exe, .bat ou .js) e executáveis disfarçados de documento são bloqueados ou exibidos com alerta.' },
      { type: 'warning', text: 'Se você não esperava aquele anexo, confirme com o remetente por outro meio antes de abrir.' },
    ],
    related: ['sec-scam'],
  },
  {
    id: 'sec-local',
    categoryId: 'security',
    title: 'Seus e-mails ficam no seu computador',
    summary: 'O que é processado aqui e o que nunca sai daqui.',
    keywords: 'privacidade servidor dados nuvem lgpd seguro onde ficam',
    blocks: [
      { type: 'p', text: 'O alloM@il conversa diretamente com o seu provedor de e-mail. Não existe um servidor nosso no meio do caminho.' },
      { type: 'list', items: [
        'Pesquisa, Astro, IA Local e proteção contra golpes rodam no seu computador.',
        'Suas senhas e tokens ficam guardados neste computador.',
        'Nenhum conteúdo de e-mail é enviado para serviços de IA externos.',
      ] },
    ],
    related: ['astro-vs-ai', 'sec-encryption'],
  },
  {
    id: 'sec-encryption',
    categoryId: 'security',
    title: 'Criptografia PGP e S/MIME',
    summary: 'Proteja o conteúdo das mensagens.',
    keywords: 'criptografia pgp smime s/mime certificado chave assinatura digital',
    blocks: [
      { type: 'p', text: 'O alloM@il suporta mensagens criptografadas com PGP e S/MIME. Em **Configurações → Segurança** você gera o seu par de chaves OpenPGP.' },
      { type: 'p', text: 'Na janela de mensagem, a opção **PGP** criptografa o e-mail para destinatários cuja chave pública você tem.' },
    ],
    actions: [{ kind: 'settings', tab: 'security', label: 'Abrir Segurança' }],
    related: ['sec-local'],
  },

  // ───────────────────────── Calendário, contatos e tarefas ─────────────────────────
  {
    id: 'cal-invites',
    categoryId: 'calendar',
    title: 'Responder a convites de reunião',
    summary: 'Aceite ou recuse direto do e-mail.',
    keywords: 'convite reuniao aceitar recusar talvez evento ics agenda rsvp',
    blocks: [
      { type: 'p', text: 'Quando um e-mail traz um convite, aparece um cartão com data, hora e local. Escolha sua resposta ali mesmo: quem convidou é avisado e o evento entra no seu calendário.' },
    ],
    related: ['cal-calendar'],
  },
  {
    id: 'cal-calendar',
    categoryId: 'calendar',
    title: 'Usar o calendário',
    summary: 'Veja seus compromissos sem sair do app.',
    keywords: 'calendario agenda compromisso evento dia semana mes',
    blocks: [
      { type: 'p', text: 'Abra o módulo **Calendário** para ver seus compromissos sem sair do app. As preferências ficam em **Configurações → Calendário & Contatos**.' },
    ],
    actions: [{ kind: 'settings', tab: 'calendar', label: 'Abrir Calendário & Contatos' }],
    related: ['cal-invites', 'cal-tasks'],
  },
  {
    id: 'cal-tasks',
    categoryId: 'calendar',
    title: 'Transformar um e-mail em tarefa',
    summary: 'Acompanhe o que precisa ser feito.',
    keywords: 'tarefa fazer to do kanban lista criar tarefa',
    blocks: [
      { type: 'steps', items: [
        'Abra o e-mail e clique em **Mais → Criar tarefa**.',
        'Acompanhe a tarefa no módulo **Tarefas**, em quadro (A Fazer, Em Andamento, Concluídas) ou em lista.',
      ] },
    ],
    related: ['read-followup', 'cal-calendar'],
  },
  {
    id: 'cal-contacts',
    categoryId: 'calendar',
    title: 'Contatos e grupos',
    summary: 'Organize pessoas e envie para várias de uma vez.',
    keywords: 'contato agenda grupo lista distribuicao endereco',
    blocks: [
      { type: 'p', text: 'No módulo **Contatos** você cadastra pessoas e monta grupos. Na janela de mensagem, é possível adicionar um grupo inteiro em Para, Cc ou CCO.' },
    ],
    related: ['cal-vip', 'write-new'],
  },
  {
    id: 'cal-vip',
    categoryId: 'calendar',
    title: 'Contatos VIP',
    summary: 'Destaque as pessoas mais importantes.',
    keywords: 'vip importante prioridade contato destaque',
    blocks: [
      { type: 'p', text: 'E-mails de contatos VIP ganham prioridade. O Astro sugere como VIP as pessoas com quem você mais troca mensagens; você aceita ou ignora a sugestão.' },
    ],
    actions: [{ kind: 'settings', tab: 'appearance', label: 'Abrir Aparência e Assistente' }],
    related: ['cal-contacts', 'astro-settings'],
  },

  // ───────────────────────── Apps integrados ─────────────────────────
  {
    id: 'apps-add',
    categoryId: 'apps',
    title: 'Apps integrados na barra lateral',
    summary: 'Use ferramentas web sem trocar de janela.',
    keywords: 'app aplicativo web integrado dropbox drive onedrive icloud nuvem',
    blocks: [
      { type: 'p', text: 'Na seção **Aplicativos** da barra lateral você abre painéis de serviços como Dropbox, Google Drive, OneDrive e iCloud Drive dentro do alloM@il.' },
      { type: 'p', text: 'Escolha quais aparecem em **Configurações → Aplicativos**.' },
    ],
    actions: [{ kind: 'settings', tab: 'apps', label: 'Abrir Aplicativos' }],
    related: ['apps-whatsapp'],
  },
  {
    id: 'apps-whatsapp',
    categoryId: 'apps',
    title: 'Usar o WhatsApp Web no alloM@il',
    summary: 'Conversas ao lado dos e-mails.',
    keywords: 'whatsapp whats zap mensagem conversa',
    blocks: [
      { type: 'steps', items: [
        'Abra o WhatsApp Web pela seção **Aplicativos** da barra lateral.',
        'No celular, abra o WhatsApp → Aparelhos conectados → Conectar um aparelho.',
        'Aponte a câmera para o código mostrado na tela.',
      ] },
      { type: 'tip', text: 'A sessão do WhatsApp fica separada do restante do app.' },
    ],
    related: ['apps-add'],
  },

  // ───────────────────────── Backup e dados ─────────────────────────
  {
    id: 'bk-backup',
    categoryId: 'backup',
    title: 'Fazer backup das suas mensagens',
    summary: 'Uma cópia de segurança de contas e e-mails.',
    keywords: 'backup copia seguranca salvar restaurar perder',
    blocks: [
      { type: 'steps', items: [
        'Abra **Configurações → Backup & Migração**.',
        'Em **Pasta de Destino**, escolha onde as cópias serão salvas.',
        'Clique em **Fazer Backup Agora**.',
      ] },
      { type: 'p', text: 'Para voltar uma cópia, use **Restaurar** na mesma tela e escolha o arquivo de backup.' },
      { type: 'tip', text: 'Salve as cópias em outro disco ou pendrive para se proteger se o computador estragar.' },
    ],
    actions: [{ kind: 'settings', tab: 'backup', label: 'Abrir Backup & Migração' }],
    related: ['bk-settings', 'bk-import'],
  },
  {
    id: 'bk-import',
    categoryId: 'backup',
    title: 'Importar e-mails de outro programa',
    summary: 'Traga arquivos .PST, .MBOX e .EML.',
    keywords: 'importar migrar pst mbox eml outlook thunderbird trazer',
    blocks: [
      { type: 'steps', items: [
        'Abra **Configurações → Backup & Migração**.',
        'Escolha o arquivo (.PST do Outlook, .MBOX ou .EML) e a conta de destino.',
        'A importação continua em segundo plano enquanto você usa o app.',
      ] },
    ],
    actions: [{ kind: 'settings', tab: 'backup', label: 'Abrir Backup & Migração' }],
    related: ['bk-export', 'bk-backup'],
  },
  {
    id: 'bk-export',
    categoryId: 'backup',
    title: 'Exportar e-mails',
    summary: 'Salve mensagens em formatos abertos.',
    keywords: 'exportar salvar eml mbox pst arquivo',
    blocks: [
      { type: 'p', text: 'Em **Configurações → Backup & Migração → Exportar e-mails da conta**, escolha a conta e o formato (.MBOX, .PST ou .EML).' },
    ],
    actions: [{ kind: 'settings', tab: 'backup', label: 'Abrir Backup & Migração' }],
    related: ['bk-import'],
  },
  {
    id: 'bk-settings',
    categoryId: 'backup',
    title: 'Levar suas configurações para outro computador',
    summary: 'Exporte contas e preferências em um arquivo.',
    keywords: 'configuracoes exportar json outro computador migrar novo pc',
    blocks: [
      { type: 'p', text: 'Em **Backup & Migração**, use **Configurações de Contas & Preferências (.JSON)** para salvar suas preferências em um arquivo e carregá-lo no outro computador.' },
      { type: 'warning', text: 'Guarde esse arquivo em local seguro: ele contém a configuração das suas contas.' },
    ],
    actions: [{ kind: 'settings', tab: 'backup', label: 'Abrir Backup & Migração' }],
    related: ['bk-backup'],
  },
  {
    id: 'bk-storage',
    categoryId: 'backup',
    title: 'Ver e liberar espaço em disco',
    summary: 'Quanto o alloM@il ocupa no computador.',
    keywords: 'espaco disco armazenamento cheio liberar ocupando tamanho',
    blocks: [
      { type: 'p', text: 'Abra **Configurações → Armazenamento** para ver quanto espaço o app usa.' },
      { type: 'tip', text: 'Esvaziar Itens Excluídos e Lixo eletrônico, e desinstalar a IA Local quando não usar, libera bastante espaço.' },
    ],
    actions: [{ kind: 'settings', tab: 'storage', label: 'Abrir Armazenamento' }],
    related: ['ai-install', 'read-deleted'],
  },

  // ───────────────────────── Solução de problemas ─────────────────────────
  {
    id: 'tr-sync',
    categoryId: 'trouble',
    title: 'A conta não sincroniza',
    summary: 'E-mails novos não chegam ou demoram.',
    keywords: 'sincronizar nao chega nao recebe erro conexao atualizar parado offline',
    blocks: [
      { type: 'steps', items: [
        'Confira se o computador está com internet.',
        'Veja se a senha da conta mudou recentemente (veja "Senha recusada pelo servidor").',
        'Em Configurações → Conta & Servidores, teste a conexão da conta.',
        'Se a empresa usa proxy, confira Configurações → Servidor Proxy.',
        'Feche e abra o alloM@il de novo.',
      ] },
      { type: 'tip', text: 'Se nada resolver, gere o pacote de diagnóstico e fale com o suporte.' },
    ],
    actions: [{ kind: 'settings', tab: 'account', label: 'Abrir Conta & Servidores' }],
    related: ['tr-password', 'tr-diagnostic', 'acc-proxy'],
  },
  {
    id: 'tr-password',
    categoryId: 'trouble',
    title: 'Senha recusada pelo servidor',
    summary: 'O app diz que a senha está errada, mas ela está certa.',
    keywords: 'senha errada recusada autenticacao falhou login invalido',
    blocks: [
      { type: 'list', items: [
        'Se você ativou verificação em duas etapas, o provedor pode exigir **senha de aplicativo**.',
        'Para Gmail e Outlook, reconecte usando **Entrar com OAuth 2.0**.',
        'Alguns provedores pedem para liberar o acesso por IMAP nas configurações do webmail.',
        'Se trocou a senha no site do provedor, atualize-a em Configurações → Conta & Servidores.',
      ] },
    ],
    actions: [{ kind: 'settings', tab: 'account', label: 'Abrir Conta & Servidores' }],
    related: ['acc-app-password', 'acc-oauth'],
  },
  {
    id: 'tr-send-fail',
    categoryId: 'trouble',
    title: 'Erro ao enviar e-mail',
    summary: 'A mensagem não sai ou fica na Caixa de Saída.',
    keywords: 'erro enviar nao envia falha smtp caixa saida travado',
    blocks: [
      { type: 'steps', items: [
        'Veja se a mensagem está na pasta **Caixa de Saída**.',
        'Confira os anexos: arquivos grandes demais são recusados pelo provedor.',
        'Confira se os endereços dos destinatários estão corretos.',
        'Teste a conexão de saída (SMTP) em Configurações → Conta & Servidores.',
      ] },
      { type: 'tip', text: 'Provedores limitam a quantidade de e-mails por hora e por dia. Em envios grandes, espere um pouco antes de tentar de novo.' },
    ],
    actions: [{ kind: 'settings', tab: 'account', label: 'Abrir Conta & Servidores' }],
    related: ['write-attachments', 'tr-sync'],
  },
  {
    id: 'tr-missing',
    categoryId: 'trouble',
    title: 'Um e-mail sumiu da Caixa de Entrada',
    summary: 'Onde procurar antes de se preocupar.',
    keywords: 'sumiu desapareceu nao acho perdido onde esta',
    blocks: [
      { type: 'list', items: [
        'Pesquise pelo remetente ou pelo assunto na caixa de pesquisa.',
        'Olhe em **Lixo eletrônico**, **Arquivados**, **Snoozed (Adiados)** e **Itens Excluídos**.',
        'Verifique se alguma regra automática moveu a mensagem.',
        'Confira se você está na conta certa ou na Caixa Unificada.',
      ] },
    ],
    actions: [{ kind: 'rules', label: 'Ver Regras de e-mails' }],
    related: ['sec-junk-why', 'read-deleted', 'read-search'],
  },
  {
    id: 'tr-zoom',
    categoryId: 'trouble',
    title: 'A tela ficou grande ou pequena demais',
    summary: 'Volte o zoom ao normal.',
    keywords: 'zoom tela grande pequena letra tamanho normal desconfigurou',
    blocks: [
      { type: 'p', text: 'Pressione [[Ctrl]] + [[0]] para voltar a 100%. Depois ajuste com [[Ctrl]] + [[+]] e [[Ctrl]] + [[-]], ou pelos botões do controle de zoom.' },
    ],
    related: ['start-zoom'],
  },
  {
    id: 'tr-ai',
    categoryId: 'trouble',
    title: 'A IA Local está lenta ou não responde',
    summary: 'Dicas para computadores mais simples.',
    keywords: 'ia lenta travada nao responde demora memoria ram',
    blocks: [
      { type: 'list', items: [
        'A primeira resposta demora mais: a IA está sendo carregada na memória.',
        'Feche programas pesados para liberar memória.',
        'Em **Configurações → IA Local (Offline)**, veja o diagnóstico e ajuste as opções de memória e processador.',
        'Use o teste rápido para conferir se está tudo certo.',
      ] },
    ],
    actions: [{ kind: 'settings', tab: 'localAi', label: 'Abrir IA Local' }],
    related: ['ai-install'],
  },
  {
    id: 'tr-diagnostic',
    categoryId: 'trouble',
    title: 'Gerar pacote de diagnóstico para o suporte',
    summary: 'Ajude a equipe a entender o problema.',
    keywords: 'diagnostico suporte log relatorio problema ajuda tecnica',
    blocks: [
      { type: 'steps', items: [
        'Abra **Configurações → Suporte & Ajuda**.',
        'Clique em **Gerar Pacote de Diagnóstico**.',
        'Anexe o arquivo gerado ao e-mail para o suporte.',
      ] },
      { type: 'tip', text: 'O pacote não contém senhas, tokens nem o conteúdo dos seus e-mails.' },
    ],
    actions: [
      { kind: 'settings', tab: 'support', label: 'Abrir Suporte & Ajuda' },
      { kind: 'support', label: 'Falar com o suporte' },
    ],
    related: ['tr-sync'],
  },
  {
    id: 'tr-update',
    categoryId: 'trouble',
    title: 'Atualizar o alloM@il',
    summary: 'Tenha sempre as últimas melhorias.',
    keywords: 'atualizar atualizacao versao nova update',
    blocks: [
      { type: 'p', text: 'O alloM@il avisa quando há uma nova versão. Para conferir na hora, abra **Configurações → Versão**.' },
    ],
    actions: [{ kind: 'settings', tab: 'version', label: 'Abrir Versão' }],
    related: ['tr-diagnostic'],
  },
];

export const HELP_FAQS: HelpFaq[] = [
  {
    question: 'Por que um e-mail foi para o Lixo Eletrônico?',
    answer: 'Pode ter sido o seu bloqueio de remetentes, uma marcação de spam anterior, a proteção contra golpes ou o próprio provedor. Abra o e-mail e clique em "Não é spam" para devolvê-lo à Caixa de Entrada.',
    articleId: 'sec-junk-why',
  },
  {
    question: 'O app envia meus e-mails para algum servidor?',
    answer: 'Não. O alloM@il conversa direto com o seu provedor de e-mail. Pesquisa, Astro, IA Local e proteção contra golpes rodam no seu computador.',
    articleId: 'sec-local',
  },
  {
    question: 'Funciona sem internet?',
    answer: 'Sim. Você lê, pesquisa e escreve normalmente com o que já foi baixado. A IA Local também funciona offline. Novos e-mails chegam e os envios saem quando a conexão voltar.',
  },
  {
    question: 'Por que o provedor pede senha de aplicativo?',
    answer: 'Contas com verificação em duas etapas recusam a senha normal em programas de e-mail. Para Gmail e Outlook, use "Entrar com OAuth 2.0" e dispense a senha de aplicativo.',
    articleId: 'acc-app-password',
  },
  {
    question: 'Como recupero um e-mail excluído?',
    answer: 'Abra a pasta Itens Excluídos da conta e arraste a mensagem de volta para a Caixa de Entrada.',
    articleId: 'read-deleted',
  },
  {
    question: 'Como volto o zoom ao normal?',
    answer: 'Pressione Ctrl + 0. Para ajustar, use Ctrl + e Ctrl − ou os botões do controle de zoom.',
    articleId: 'tr-zoom',
  },
  {
    question: 'Como faço backup?',
    answer: 'Em Configurações → Backup & Migração, escolha a pasta de destino e clique em "Fazer Backup Agora".',
    articleId: 'bk-backup',
  },
  {
    question: 'Qual a diferença entre o Astro e a IA Local?',
    answer: 'O Astro aprende com os e-mails que você envia e sugere respostas, resumo do dia e pendências. A IA Local é opcional e resume, traduz e reescreve textos. Ambos rodam no seu computador.',
    articleId: 'astro-vs-ai',
  },
];

/** Guias destacados na tela inicial ("Comece por aqui"). */
export const HELP_START_HERE = ['start-add-account', 'start-shortcuts', 'read-select', 'sec-junk-why'];

export const getHelpArticle = (id: string): HelpArticle | undefined =>
  HELP_ARTICLES.find((a) => a.id === id);

export const getHelpCategory = (id: string): HelpCategory | undefined =>
  HELP_CATEGORIES.find((c) => c.id === id);
