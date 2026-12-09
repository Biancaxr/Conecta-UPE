# Landings e PWA do UPE Conecta

Atualização de 08/12/2026 no projeto existente.

## Endereços

- CRM: `http://localhost:4173/inicio`, disponível com ou sem sessão. A landing original foi localizada em `apps/web/src/features/landing/LandingPage.tsx` e reutilizada, preservando textos, identidade e ações. Não foi necessário reconstruí-la.
- `/` preserva o comportamento anterior: landing para visitantes e painel para sessão autenticada. `/entrar` preserva o acesso direto ao login. O novo link do formulário aponta explicitamente para `/inicio`.
- Apresentação acadêmica independente: `http://localhost:4180/`; `/dores` continua posicionando a apresentação no primeiro par.
- Espelho da apresentação na origem do PWA: `http://localhost:4173/academico/`. Requer os serviços `web` e `presentation`. Sem o serviço de apresentação, o CRM e seus módulos continuam independentes.
- Central e QR: `/central/`; consulta privada: `/central/acompanhar#TOKEN`. Nenhum desses destinos foi alterado.

## Apresentação

Todos os conteúdos são renderizados desde o início, sem abas, acordeões, carrosséis ou abertura modal. A navegação usa âncoras. Cada uma das seis dores possui um quadro com a solução correspondente. As três etapas do exemplo de matrícula ficam em quadros consecutivos, seguidas pelo aviso. No celular, colunas viram blocos empilhados. Os nomes da equipe e da disciplina permanecem discretos na abertura; o quadro separado de créditos foi removido. A apresentação usa fundo azul contínuo, contraste entre painéis de dor/solução e uma entrada animada da marca, com pular/rever e respeito a movimento reduzido. A ilustração usa SVG e ícones discretos; não usa prints do sistema.

O teste `npx playwright test --config presentation/playwright.config.ts` mede os quadros e captura cada um em 1366 × 650 px, com escala padrão, além de conferir conteúdo, acessibilidade e ausência de rolagem horizontal em 375 e 800 px. Capturas: `test-results/frames/`.

## Aplicativo e conexão

`central.webmanifest` agora nomeia o aplicativo UPE Conecta, usa ícones 192/512 com o nome Conecta e mantém o identificador anterior, usa modo standalone, escopo raiz e `start_url: /inicio`. O novo worker `conecta-sw.js` substitui o registro limitado à Central quando a versão atual é aberta. HTML e manifesto/worker têm revalidação; arquivos com hash têm cache estático. Navegações online renovam o shell. APIs e dados privados não são guardados. A apresentação espelhada usa um shell público separado.

O cliente oferece instalação no evento do navegador Android e explica o menu Compartilhar do Safari no iOS. Áreas seguras, viewport dinâmico, campos de toque, foco visível e rolagem em telas baixas são tratados no layout. Tabelas largas mantêm rolagem no componente.

Sem conexão, aparece um aviso visível. Mutações não ficam pausadas para envio posterior e não confirmam sucesso sem resposta do servidor. A Central preserva o texto digitado na aba e desabilita o envio offline.

## Reprodução da verificação

- `npm run test:web`: tipos e testes unitários, incluindo bloqueio de escrita offline e confirmação do servidor.
- `npm run test:stack`: Docker descartável com banco próprio, login e fluxos de atendimento, avisos, contatos, permissões e Portal. Não usa as credenciais nem altera os registros do ambiente principal.
- `npm run test:pwa`: exige o Docker principal em `127.0.0.1:4173`; cria sessões temporárias apenas para leitura e as revoga ao terminar. Verifica notebook Chrome, Pixel 7 emulado em Chrome e iPhone 13 emulado em WebKit. Não grava atendimentos nem avisos. Relatório: `test-results/pwa-verification.json`.

## Limites da validação

Android e iPhone são emulados, sem aparelho físico conectado. WebKit emulado não equivale ao Safari executando no iOS. A inspeção do manifesto, escopo, rota inicial, migração do worker, cache e instruções não comprova instalação física nem atualização de um ícone já instalado em telefone. HTTP em localhost permite conferir service worker no computador; para instalar em telefone, é necessária uma origem HTTPS confiável. A verificação de hardware e do menu de instalação do sistema deve ser concluída nesse ambiente.

## Resultados verificados

- Tipagem e 71 testes unitários aprovados.
- Seis testes da apresentação aprovados, incluindo os 15 quadros capturados inteiros em 1366 × 650 e os seis pares visíveis em telas estreitas. Abertura, dores e demonstração também foram inspecionadas visualmente nas capturas.
- Onze testes de navegador aprovados para landing original, login, erros de autenticação, retorno de sessão, links antigos e Central na rede local.
- Doze cenários funcionais com Docker aprovados em execuções do banco descartável: seis de operação, três do laboratório e três de Central/avisos/Portal. A prévia rolável dos destinatários recebeu foco por teclado após a verificação de acessibilidade.
- Chrome de notebook, Pixel 7 emulado no Chrome e iPhone 13 emulado no WebKit: entrada original, retorno do login direto, sessão autenticada ao entrar, painel, Central, avisos, contatos, apresentação espelhada, retrato/paisagem e ausência de overflow da página. Foram conferidos manifesto, worker raiz, ausência de APIs/links privados no cache, texto preservado offline, recarga offline da landing e da apresentação pública. Login offline informa indisponibilidade.
- `node scripts/verify-pwa-upgrade.mjs` aprovou a migração de um registro antigo `/central/` para o worker raiz e a retirada do cache antigo em um contexto de navegador. Isso não equivale à atualização de um ícone instalado em telefone físico.
- Os serviços principais `web` e `presentation` foram reconstruídos e estão ativos. Pessoas (14), usuários (5), atendimentos (5) e campanhas (1) foram preservados; a verificação não criou registros acadêmicos. As sessões temporárias de leitura foram revogadas.

Nenhum cenário foi executado em aparelho Android ou iPhone real. Instalação pelo menu do sistema, abertura real por ícone e atualização de uma instalação física permanecem pendentes nesse hardware e numa origem HTTPS confiável.
