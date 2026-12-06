# Regras do Projeto — Anectta MAIL

## Geração Obrigatória do Instalador e Incremento de Versão após Alterações
- **Incremento Obrigatório de Versão:** Sempre que realizar qualquer alteração no código-fonte ou configuração do sistema (`src/`, `public/`, etc.), você **DEVE** incrementar o número da versão (`"version"`) no `package.json` (ex.: `1.0.81` -> `1.0.82`) antes de gerar o instalador.
- **Geração Obrigatória do Instalador:** Em seguida, gere automaticamente a nova versão do instalador Windows executando `npm.cmd run dist` (`npm run build && electron-builder --win`) antes de concluir a tarefa.
- **No PowerShell (Windows):** Utilize `npm.cmd run dist` (em vez de `npm run dist`) para evitar bloqueios de política de execução do `npm.ps1`.
- **Entrega ao Usuário:** Ao finalizar a compilação do instalador, informe sempre os links diretos para os artefatos gerados com a nova versão em:
  - `c:\ANECTTA MAIL\release\alloMail-Setup-<nova_versão>.exe` (até a v1.0.345: `Anectta MAIL Setup <versão>.exe`)
  - `c:\ANECTTA MAIL\release\win-unpacked\alloMail.exe` (até a v1.0.348: `Anectta MAIL.exe`; o instalador também encerra e remove a instalação antiga por esse nome)

## Publicação para Clientes (Pre-release) e Atualizador Crítico
- **Push não libera para clientes:** O push na `main` gera a release como **pre-release (beta)**. Os clientes só a recebem depois que o usuário a promover (`gh release edit v<versão> --prerelease=false --latest`). **Nunca** promova uma release para Latest sem pedido explícito do usuário.
- **Ao entregar:** Informe sempre que a versão foi publicada como pre-release e o comando para liberá-la aos clientes.
- **Atualizador isolado:** Todo o fluxo de atualização fica em `src/main/updater.ts`. Não coloque lógica de atualização em outro arquivo e respeite as regras R1–R4 do cabeçalho desse arquivo.
- **Teste obrigatório:** Qualquer alteração em `src/main/updater.ts`, `build/installer.nsh` ou `build/installer-ui.ps1` exige o teste real de atualização da versão N para a N+1 descrito em `RELEASE.md`, antes de liberar a versão. Avise o usuário disso na entrega.
- **Canal de resgate:** O `update-policy.json` na raiz do repositório bloqueia versões com defeito remotamente. Só o altere a pedido do usuário (ver `RELEASE.md`).

## Commit e Push Obrigatórios no GitHub ao Finalizar Atualizações
- **Commit Obrigatório no GitHub:** Ao finalizar qualquer atualização no código-fonte, configuração ou versão do sistema, você **DEVE** registrar as alterações com `git add`, criar um `git commit` descritivo (mencionando a nova versão, ex.: `chore: release v1.0.122`) e enviar para o repositório remoto no GitHub (`git push origin <branch>`) antes de concluir a tarefa.
- **Segurança:** Nunca inclua tokens, credenciais ou arquivos binários pesados ignorados pelo `.gitignore` (como `release/`) no commit. Caso o `git push` falhe por falta de autenticação ou conflito, informe o erro claramente ao usuário.

## Atualização do Dossiê do Projeto
- **Leitura obrigatória:** Ao iniciar uma nova sessão, leia o `DOSSIE_PROJETO.md` na raiz do projeto para ter contexto completo antes de qualquer implementação.
- **Atualização sugerida:** Ao finalizar uma implementação relevante (nova funcionalidade significativa, decisão importante, problema resolvido, algo descartado), **sugira ao usuário atualizar o `DOSSIE_PROJETO.md`** e, se ele concordar, atualize as seções afetadas (o que está pronto, histórico de problemas, próximos passos, restrições) e inclua o dossiê no commit.
- **Não atualizar a cada versão:** Pequenos ajustes de UI ou correções menores não justificam atualização do dossiê. Atualizar apenas quando houver mudança que impacte o entendimento geral do projeto.

## Proibição Absoluta de Plágio e Originalidade nas Implementações
- **Zero Plágio:** **NUNCA** copie código proprietário, layouts, identidades visuais, textos, marcas, nomes comerciais, ícones ou assets protegidos por direitos autorais de terceiros ou concorrentes em nenhuma implementação do sistema.
- **Implementação Original:** Todo código, design de interface, copy e solução técnica deve ser autoral e desenvolvido especificamente para o projeto. Referências externas, quando fornecidas pelo usuário, servem apenas como inspiração funcional ou conceitual — nunca para reprodução literal.
- **Dependências e Licenças:** Utilize apenas bibliotecas open-source com licenças permissivas e compatíveis (ex.: MIT, Apache-2.0, BSD), respeitando integralmente os termos de licença.
