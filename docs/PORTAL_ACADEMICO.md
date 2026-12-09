# Portal acadêmico integrado

## Acessos

- `/orientacao`: Termômetro, Guia e FAQ, plantões e escuta da equipe. A unidade é escolhida na navegação superior.
- `/central-equipe`: fila existente, agrupamento por assunto e criação de rascunho de FAQ a partir de uma resposta.
- `/avisos`: campanha existente, filtros do CRM, prévia individual, exclusões, teste e confirmação do envio. O painel de Mural permite publicar o mesmo texto salvo, sem disparar e-mail automaticamente.
- `/central/`: destino do QR existente, formulário público e acesso ao Guia, Mural, plantões e enquetes. `?aba=mural`, `?aba=plantoes` e `?aba=escuta` abrem essas seções.
- `/central/acompanhar#TOKEN`: link privado de atendimento preservado. Permite reservar plantão vinculado à dúvida e responder enquetes específicas daquele atendimento.
- `/central/?aba=plantoes#reserva=TOKEN`: comprovante privado de reserva, com cancelamento e arquivo de calendário.

As rotas de atendimento, campanhas, calendário, apresentação e o acesso por e-mail e senha foram preservados.

## Fluxo principal

1. A Central registra cada pergunta em um protocolo individual. Na fila, a equipe pode associar vários protocolos ao mesmo assunto. Não há fusão de mensagens, contatos ou links privados.
2. O Termômetro considera atendimentos da unidade autorizada nos últimos 7, 30 ou 90 dias e compara com o intervalo anterior de igual duração. Sem volume anterior, mostra “Sem base anterior”. A fila aberta mantém assunto/categoria, unidade e período.
3. Uma resposta existente pode virar um rascunho de orientação. O Guia permite criar, editar, publicar e arquivar; publicar exige setor responsável e confirmação explícita de revisão e remoção de dados pessoais. Links oficiais cadastrados precisam ser HTTPS. Não existe anonimização automática garantida: a revisão é humana.
4. “Criar aviso” reutiliza a entidade de campanha, com estudantes e unidade da orientação como sugestões. A equipe pode editar esses filtros antes da conferência. O módulo existente mantém contagem e exclusões, seleção manual, prévia, teste, confirmação e autorização administrativa do disparo.
5. O Mural exige marcação pública e revisão separada. Guarda uma cópia do título e corpo salvos, além de curso, tema e data opcional. Publicar no Mural não programa e-mail; programar e-mail não publica no Mural. Uma campanha pode usar um canal ou ambos.
6. A consulta pública só retorna artigos publicados e avisos explicitamente públicos, de unidades publicadas na configuração da Central. Não retorna contatos ou destinatários.

As versões personalizadas e destinatários aprovados continuam registrados em `campaign_recipients`; após aprovação a campanha não permite editar o texto. O aviso de repetição cruza assunto exato, público atual, unidade e envios aceitos/registrados em teste nos últimos sete dias. Ele não afirma que houve leitura nem reconhece similaridade semântica entre assuntos diferentes.

## Plantões e escuta

Plantões têm unidade, serviço, setor, início, fim e capacidade. A transação bloqueia a linha do horário antes de contar reservas: pedidos concorrentes não ultrapassam a capacidade. O mesmo e-mail não pode ter duas reservas ativas no horário. Um identificador de solicitação evita duplicar um pedido repetido; em caso de repetição o sistema orienta consultar o comprovante/e-mail.

O link de reserva usa token aleatório, guardado somente como hash no banco. Consultar e cancelar exigem esse token. Cancelar libera a vaga e invalida e-mails pendentes, inclusive o lembrete. O envio também revalida o estado da reserva; uma mensagem já submetida ao SMTP não pode ser recolhida. O comprovante é enfileirado na confirmação; o lembrete é agendado 24 horas antes quando a reserva foi feita com essa antecedência. O aluno pode baixar um `.ics` para importar no calendário do aparelho; isso não é sincronização automática com uma conta de calendário.

Enquetes têm de duas a seis opções e comentário opcional. Podem ser públicas ou vinculadas a um atendimento privado; também podem referenciar um evento do calendário. Os leitores da unidade veem agregados; somente administradores ou o responsável pela enquete, com acesso à unidade, consultam respostas individuais. Uma identificação aleatória por aparelho evita votos repetidos daquele navegador, mas não é identificação civil nem impede participação de outro aparelho.

A devolutiva prepara uma campanha com “O que ouvimos” e “O que foi feito”. A equipe revisa e publica no mesmo painel do Mural. Nenhum comentário individual é copiado automaticamente para a devolutiva.

## Permissões e proteção dos dados

- Admin e responsável (`manager`): operações editoriais nas unidades às quais têm acesso, conforme a regra institucional existente. A aprovação do disparo de campanha continua exclusiva do administrador.
- Consulta (`viewer`): indicadores, orientações e agregados da unidade; sem alteração e sem acesso a reservas individuais ou respostas individuais de enquete.
- Público: apenas conteúdo publicado, disponibilidade e ações protegidas por link privado quando aplicável.
- APIs públicas usam `Cache-Control: no-store`; service worker continua sem armazenar respostas da API ou páginas de acompanhamento. Preferências de campus/curso/tema ficam no armazenamento local do aparelho, sem contatos pessoais.
- A migração 012 acrescenta tabelas e uma coluna de assunto aos tickets; preserva os registros existentes. A migração 011 já restringe os exemplos de pessoas a alunos e professores de SI e Administração.

## Configuração e demonstração

O padrão permanece `MAIL_MODE=test`, sem entrega externa. SMTP real usa as variáveis documentadas em [CENTRAL_EMAIL_PWA.md](CENTRAL_EMAIL_PWA.md), além de URL pública HTTPS e e-mail institucional da Central. O QR precisa dessa URL estável para funcionar em outros aparelhos; localhost só serve à própria máquina. Instalar a PWA requer HTTPS ou localhost e suporte do navegador. Nenhuma integração de leitura de caixa de entrada foi adicionada.

Após `docker compose run --rm migrate`, execute `docker compose run --rm api npm run db:seed:portal` para acrescentar três dúvidas, um assunto, um plantão e uma enquete com `[TESTE]` nos textos e contatos `example.test`. O comando é idempotente e não publica FAQ/avisos nem enfileira e-mails. Os exemplos anteriores e acessos da equipe são preservados.

Para demonstrar: abra o Termômetro, entre na fila de “Documentos de matrícula [TESTE]”, abra o protocolo respondido, crie o rascunho de FAQ, revise/publique, crie o aviso, confira estudantes da unidade e publique a versão pública. Abra a Central em outro contexto do navegador para encontrar a orientação e o aviso. O teste de e-mail fica registrado no CRM sem enviar externamente.

## Validação

Os testes automatizados da API incluem o fluxo completo, publicação/arquivamento, proteção por unidade e perfil, disputa concorrente pela última vaga, cancelamento com invalidação de lembretes, vínculo privado de reserva, voto idempotente e devolutiva sem exposição de respostas.

`apps/web/e2e/portal.spec.ts` cobre o percurso móvel da Central ao Mural, revisão editorial, registro de e-mail de teste, reserva/cancelamento, enquete e devolutiva. O runner `npm run test:stack` usa banco e stack descartáveis; `E2E_CENTRAL_ONLY=1` limita aos fluxos da Central e Portal, e `E2E_PORTAL_ONLY=1` executa apenas o novo cenário. A configuração de produção não é usada para disparar mensagens nesses testes.

Em 08/12/2026 passaram: checagem de sintaxe em 47 arquivos, tipagem e build, 55 testes da API, 69 testes unitários do frontend, 39 testes de navegação e 3 cenários com Docker (Central, avisos e Portal). Os 12 testes dependentes de Docker ficam ignorados na suíte comum; os três pertinentes à Central/Portal foram executados separadamente. As verificações `test:qa` do legado também passaram. A disputa pela última vaga foi exercitada com 12 solicitações simultâneas, com uma confirmação e onze recusas por lotação. O teste integrado também verificou cancelamento, devolutiva, modo offline da Central e acessibilidade móvel.
