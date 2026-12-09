**Entrada pública:** `/` apresenta o UPE Conecta antes do login. `/entrar` abre o acesso da equipe e `/central/` continua disponível diretamente, inclusive por QR. Quem já está autenticado acessa o painel pela raiz.

**Site da apresentação, fora do CRM:** `http://localhost:4180/` e `http://localhost:4180/dores`. O projeto em `presentation/` tem entrada, estilos, build, servidor e imagem Docker próprios e funciona sem API, banco ou login do CRM. Os botões abrem o sistema em `http://localhost:4173/`. A abertura tecnológica, os créditos na primeira seção, os ícones discretos e as conexões entre dores e soluções foram mantidos. Os antigos `/apresentacao` e `/apresentacao/dores` no CRM apenas redirecionam para o site separado. Desenvolvimento: `npm run dev:presentation` (porta 5180); Docker: `docker compose up -d --build --no-deps presentation`. Veja [configuração e testes do site](presentation/README.md).

**Pessoas de exemplo:** o seed contém 8 alunos, 4 professores e 2 servidores com vínculo ativo, divididos igualmente entre Sistemas de Informação e Administração (4 alunos, 2 professores e 1 servidor por curso). Os nomes e contatos são fictícios; os acessos administrativos permanecem preservados.

**Orientação e escuta:** `/orientacao` reúne Termômetro de Dúvidas, Guia/FAQ, plantões e enquetes. A Central pública mantém o QR e dá acesso ao Guia e ao Mural. `/avisos` prepara o mesmo texto para e-mail e publicação pública, com revisão independente. Veja [fluxos, permissões, exemplos e configuração](docs/PORTAL_ACADEMICO.md).

**Informações no próprio registro:** atendimento mostra protocolo, pergunta, resposta, responsável e status; aviso reúne público confirmado e resultados de teste. O Termômetro abre a fila filtrada. A área de Histórico foi retirada do menu e da apresentação; a rota antiga redireciona para Processos, preservando os registros do banco. Veja os [três cenários atualizados](docs/APRESENTACAO_DEMONSTRATIVA.md).

# UPE Conecta · CRM Acadêmico

**Avisos e Central pública:** `/avisos` usa os vínculos e as campanhas para envio individual em modo de teste ou SMTP configurado. `/central/` abre sem login; `/central-equipe` reúne fila, respostas, configuração e QR PNG. O CRM completo e a Central compartilham o PWA, cujo ícone abre a landing original em `/inicio`. O login possui retorno direto à entrada. Consulte [acessos, configurações e validação](docs/CENTRAL_EMAIL_PWA.md). O padrão é `MAIL_MODE=test`, sem envio externo.

**Apresentação:** em **Mais módulos → Apresentação**, use o [roteiro demonstrativo](docs/APRESENTACAO_DEMONSTRATIVA.md) para campanhas/entregas simuladas, recorrências por data, cartões, processos, visão do aluno, pesquisa de egressos, divulgação, feedback e TV. Os cenários são persistidos no banco por operador e podem ser restaurados sem alterar os cadastros originais.

**Ambiente atual:** o Docker publica somente o frontend React em `http://localhost:4173/`, conectado à API e ao PostgreSQL. `/novo/*` redireciona para a rota correspondente na raiz. Módulos pendentes mostram uma página de preparação. O legado em `dist/` permanece apenas como referência de testes e desenvolvimento.

A [evolução institucional](docs/EVOLUCAO_INSTITUCIONAL.md) acrescenta navegação superior, calendário de trabalho/Radar, múltiplos vínculos, interações e encaminhamentos, oportunidades explicáveis, segmentos dinâmicos e rede de extensão/parcerias. **Mais módulos** reúne as funções fora da navegação principal; no celular, use **Abrir navegação**. A migração 007 preserva a comunidade existente e acrescenta autorização por unidade aos novos recursos.

Aplicação responsiva criada a partir da entrevista com a equipe de RH e da síntese de dores apresentada. Identidade visual baseada no azul `#143980`, vermelho `#EE212E` e marcas oficiais da Universidade de Pernambuco.

## Executar

### Deploy em uma VPS

As imagens de produção podem ser construídas com `npm run build:vps`, usando `UPE_IMAGE_PREFIX` e `UPE_IMAGE_TAG` para versionar ou enviar ao registry. Na VPS, copie `.env.vps.example` para `.env`, substitua todos os segredos e suba com:

```bash
docker compose -f compose.vps.yaml --env-file .env up -d postgres
docker compose -f compose.vps.yaml --env-file .env run --rm migrate
docker compose -f compose.vps.yaml --env-file .env run --rm bootstrap
docker compose -f compose.vps.yaml --env-file .env run --rm seed
docker compose -f compose.vps.yaml --env-file .env up -d api worker web
```

O serviço `presentation` é opcional: acrescente `--profile presentation` quando quiser publicá-lo. Coloque HTTPS e o domínio público em um proxy reverso da VPS e mantenha `PUBLIC_BASE_URL` com `https://`.

O banco é persistido no volume `postgres_data`. O `bootstrap` cria `admin@teste.com` com a senha definida em `BOOTSTRAP_ADMIN_PASSWORD` somente se esse e-mail ainda não existir; usuários existentes não são substituídos. O `seed` carrega os dados demonstrativos idempotentemente, sem apagar registros. Ao migrar uma instalação existente, mantenha o mesmo volume ou restaure um backup do PostgreSQL antes de iniciar a nova versão. O `migrate` apenas aplica migrações pendentes. Não use `docker compose down -v` em produção.

O seed acrescenta 14 pessoas, três perfis de equipe e registros conectados nos módulos; repetir o comando não sobrescreve alterações nem duplica os registros. Os contatos fictícios usam `example.test`. As campanhas são rascunhos e não há envio externo. Perfis `equipe1@example.test` e `equipe2@example.test` são responsáveis; `equipe3@example.test` é consulta. A senha temporária inicial é `DemoConecta2026!` (substituível por `DEMO_TEAM_PASSWORD`); a troca é obrigatória. O administrador pode redefinir a senha pela ação **Redefinir senha** em Equipe. Reexecutar o seed preserva senhas já alteradas.

`npm run dev` inicia o React atual na raiz de `http://localhost:5173/`, usando por padrão a API do Docker em `http://127.0.0.1:4173`. Mantenha o Docker ativo para acessar o banco. `API_TARGET` permite apontar para outra API; `npm run dev:web` mantém a configuração direta do Vite. `npm run dev:legacy` e `npm start` servem a referência antiga para desenvolvimento e testes; use outra porta caso o Docker esteja na 4173. Para os testes, instale as dependências com `npm ci`; os testes de navegador usam o Google Chrome instalado. A verificação de sintaxe é `npm run check`.

## Piloto institucional com Docker

O piloto usa PostgreSQL como banco, fila e mecanismo de coordenação. Não há dependência de Redis. API, worker e migrações ficam no mesmo monorepo e o ambiente completo sobe por Docker Compose.

1. Copie `.env.example` para `.env` e defina uma senha forte em `POSTGRES_PASSWORD`.
2. Execute `docker compose up --build -d`.
3. Abra `http://127.0.0.1:4173`.
4. Consulte a API em `http://127.0.0.1:4173/api/health` e a prontidão em `http://127.0.0.1:4173/api/ready`.

O serviço `migrate` aplica as migrações uma única vez antes da API e do worker iniciarem. O worker reserva tarefas com `FOR UPDATE SKIP LOCKED`, registra tentativas no PostgreSQL e aceita chaves de idempotência. Os dados permanecem no volume `upe-conecta_postgres_data` entre reinicializações.

Depois da primeira inicialização, crie o administrador definido no `.env` com `docker compose run --rm api npm run admin:bootstrap`. O comando é idempotente: se o e-mail já existir, nenhum dado será alterado. O login usa sessão armazenada no PostgreSQL e cookie `HttpOnly`; em uma VPS com HTTPS, configure `COOKIE_SECURE=true`.

Comandos úteis:

- `docker compose ps`: estado dos serviços.
- `docker compose logs -f api worker`: logs da aplicação.
- `docker compose run --rm migrate`: reaplicar migrações pendentes.
- `docker compose down`: parar sem apagar os dados.
- `docker compose down -v`: apagar o banco local; use somente quando quiser reiniciar todos os dados.

Para desenvolvimento fora dos containers, configure `DATABASE_URL` ou as variáveis padrão `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` e `PGPASSWORD`. Use `npm run db:migrate`, `npm run api:dev` e `npm run worker:dev`.

### Operação da fila (Fase 4 em andamento)

O worker recupera reservas vencidas antes de buscar a próxima tarefa. `WORKER_LEASE_MS` define a duração da reserva (padrão: `300000`, cinco minutos; mínimo: `1000`). Enquanto executa um handler, o worker renova a reserva a cada terço desse prazo. Cada reserva tem um token exclusivo; respostas de uma execução anterior não alteram uma tarefa já recuperada ou cancelada. Ao atingir o limite de tentativas, a recuperação marca a tarefa como falha.

As rotas abaixo usam a mesma sessão do aplicativo e exigem papel de administrador:

- `GET /api/v1/jobs?status=failed&limit=50&offset=0`: consulta operacional. O filtro aceita `pending`, `running`, `completed`, `failed` e `cancelled`; sem filtro, retorna todos os estados. O limite máximo é 200. Payloads, erros internos e tokens não são expostos.
- `POST /api/v1/jobs/:id/cancel`: cancela tarefas pendentes ou em execução.
- `POST /api/v1/jobs/:id/retry`: retoma tarefas com falha ou canceladas para execução imediata, preservando a chave de idempotência e o total de tentativas. Se o limite acabou, libera uma tentativa adicional. Tarefas concluídas não podem ser retomadas.

Cancelamento e retomada ficam no `audit_log`. O cancelamento de uma execução invalida sua reserva e é percebido pelo handler na próxima renovação, por um `AbortSignal`. Não desfaz efeitos já realizados. Jobs de campanha são cancelados pela campanha, atualizando também os destinatários. A tela de operação geral da fila em Automações ainda está pendente.

Para atualizar uma instalação anterior à migração 005, pare API e worker com `docker compose stop api worker`, execute `docker compose build api worker migrate` e `docker compose run --rm migrate`, depois inicie com `docker compose up -d api worker`. Essa sequência evita que o worker antigo continue processando reservas sem token. Fora dos containers, pare os processos, aplique `npm run db:migrate` e reinicie API e worker.

O plano de conclusão e os critérios de aceite do piloto estão em [`docs/PILOTO_INSTITUCIONAL.md`](docs/PILOTO_INSTITUCIONAL.md).

### Campanhas e caixa de saída interna

Em `/campanhas`, responsáveis e administradores criam, editam e arquivam rascunhos; Consulta apenas lê. O formulário oferece os quatro modelos iniciais, mensagem editável, segmentação por vínculo, etapa, curso/setor e período e prévia personalizada com `{{primeiro_nome}}`. A seleção respeita consentimento, usa o e-mail pessoal dos egressos e elimina endereços duplicados.

Somente o administrador aprova e programa. A aprovação registra autor, data, público e mensagens personalizadas junto com um job único, em uma transação. O conteúdo aprovado fica imutável. O limite é de 5.000 destinatários por campanha. Campanhas programadas aparecem no Calendário com horário de Brasília e acesso aos detalhes.

O worker `campaign.generate` registra mensagens em `message_outbox`, sem enviar e-mail. A transação verifica a reserva, revalida consentimento, arquivamento e endereço e não duplica a saída em reexecuções. Destinatários ficam como `generated` (gerada internamente) ou `skipped` (ignorada); esses estados não indicam envio nem entrega. O detalhe mostra até 200 destinatários e mensagens.

Rotas (prefixo `/api` no nginx): `GET/POST /v1/campaigns`, `GET/PUT /v1/campaigns/:id`, `POST /v1/campaigns/preview`, `POST /v1/campaigns/:id/schedule` (`scheduledAt` com fuso), `POST /v1/campaigns/:id/cancel`, `POST /v1/campaigns/:id/archive`, `GET /v1/campaigns/:id/recipients` e `GET /v1/campaigns/:id/outbox`. Alterações e geração são auditadas.

Esta entrega exige a migração 006. Para atualizar, pare API e worker, execute `docker compose build api worker migrate web` e `docker compose run --rm migrate`, depois `docker compose up -d api worker web`. As credenciais iniciais ficam no `.env` local em `BOOTSTRAP_ADMIN_EMAIL` e `BOOTSTRAP_ADMIN_PASSWORD`; crie o administrador com `docker compose run --rm api npm run admin:bootstrap`.

## Necessidades atendidas

| Dor identificada | Solução implementada |
| --- | --- |
| Campanhas manuais e esquecimento de datas | Modelos editáveis de aniversários, tempo de casa e pesquisa de egressos; simulação de geração de rascunhos sem duplicidade no mesmo dia. |
| Listas de e-mails manuais e público incorreto | Segmentação por tipo de vínculo, etapa, curso e período; prévia de destinatários e preferência de comunicação. |
| Perda de contato ao encerrar o e-mail institucional | Cadastro com e-mail institucional e pessoal, telefone, nascimento e ingresso; e-mail pessoal obrigatório ao atualizar para Egresso. |
| Mudanças no ciclo de vida | Jornada de pré-ingresso, vínculo ativo, pós-graduação e egresso, com histórico preservado. |
| Dificuldade de acompanhar ex-alunos | Situação profissional, contatos pessoais, campanhas e relatório de trajetória dos egressos. |
| Sobrecarga e dependência de uma pessoa | Processos com contexto, responsável, prazo, prioridade e etapas; modelos de mensagens reutilizáveis. |
| Ausência de rastreabilidade | Alterações preservadas no banco e informações de atendimento, público e envio no próprio registro de trabalho. |
| Falta de uma central de dúvidas | Orientações pesquisáveis e atendimentos com resposta registrada antes da conclusão. |
| Ausência de canal organizado | Mural de comunicados com seleção de público. |
| Informações dispersas | Busca global de pessoas, campanhas e processos; indicadores e exportações CSV e JSON. |

## Centro de comando e experiência de relacionamento

A interface combina menu e cabeçalho em azul institucional com painéis de trabalho claros. Fundos, bordas, textos e estados selecionados têm contraste reforçado; vermelho identifica alertas. Os módulos usam títulos e instruções operacionais, navegação compacta e calendário integrado.

- **Sinais de cuidado:** próximos movimentos derivados de prazos vencidos, ausência de contato pessoal, aniversários e atendimentos abertos. O botão de contexto explica o critério de cada sinal. Resolver a origem remove o sinal.
- **Modo foco:** reúne os sinais com acesso direto aos formulários correspondentes.
- **Calendário integrado:** substitui o mapa de vínculos na página inicial e possui um módulo próprio no menu. Reúne prazos dos processos, campanhas programadas, aniversários, tempo de vínculo e eventos cadastrados pela equipe. Permite filtrar categorias, alternar mês e agenda, consultar o dia, cadastrar, editar e excluir eventos e exportar o mês em `.ics` para importar em outros calendários. Datas dos processos e campanhas são lidas diretamente dos registros; não são cópias independentes. Eventos são armazenados no navegador. Não há sincronização automática com Google Calendar ou Outlook.
- **Central de comandos:** busca por pessoas e processos e atalhos para ações por `Ctrl+K`, `Cmd+K` ou `/`. A busca usa regras e correspondência de texto local, sem um modelo de IA.
- **Laboratório de jornadas:** visualização de evento, público, mensagem e revisão. Permite alternar regras existentes, personalizar modelos, ativar regras e simular a criação de rascunhos.
- **Pulso do campus:** indicadores calculados sobre a base local atual. O novo centro de comando remove o gráfico ilustrativo da página inicial.

Testes adicionais: `node qa-experience.mjs`, `node qa-calendar.mjs` e `node qa-profiles.mjs` (com o servidor local em execução).

## Novo frontend (migração para React)

O frontend React, shadcn/ui e Motion fica em `apps/web`. O Docker já usa somente essa interface; a convivência com o legado continua no desenvolvimento para os testes de equivalência. O plano está em [`docs/MIGRACAO_REACT.md`](docs/MIGRACAO_REACT.md).

- `npm run dev:web`: abre o app atual em `http://localhost:5173/` e o novo em `http://localhost:5173/novo/`, compartilhando os mesmos dados do navegador.
- `npm run test:web`: tipos e testes do app novo, incluindo a comparação das regras portadas com o app atual.
- No Docker, o app React fica em `http://127.0.0.1:4173/`; `/novo/*` redireciona para a raiz.
- `npm run test:api`: testes da API num PostgreSQL descartável (Docker).
- `npm run test:stack`: sobe um stack Docker separado (porta 4199), testa no navegador com login real e apaga tudo.

O que falta, por fase, e as decisões pendentes estão em [`docs/O_QUE_FALTA.md`](docs/O_QUE_FALTA.md).

## Perfil e equipe de responsáveis

O cabeçalho e o menu lateral compartilham a cor `#12284b`. O avatar superior e o perfil do menu abrem uma aba lateral com os dados do responsável atual, edição do próprio perfil e acesso à equipe para o administrador.

A equipe possui cadastros com nome, e-mail, setor, função, telefone, papel organizacional (Administrador, Responsável ou Consulta) e status. O administrador pode cadastrar, editar, ativar e desativar responsáveis. O perfil atual não pode ser desativado ou perder sua função administrativa pela interface. E-mails duplicados são rejeitados. A desativação conserva o histórico e as atribuições anteriores.

Os perfis ativos podem ser selecionados nos processos e sugeridos nos eventos. As atribuições guardam o identificador do responsável para preservar a relação após uma alteração de nome. Novos registros do histórico usam o nome do perfil atual.

**Limite da demonstração:** perfis e papéis ficam no navegador, sem autenticação ou convites. Não são contas reais com acesso individual, e os papéis não constituem controle de acesso confiável entre usuários. A operação com equipe exige autenticação, base central e autorização no servidor. A restrição da tela de equipe é apenas uma demonstração de interface. Nenhuma senha é solicitada ou armazenada e nenhum convite é enviado.

## Escopo desta versão

Demonstração funcional com dados fictícios. Os dados são persistidos em `localStorage` no navegador; não há sincronização entre usuários ou dispositivos. O histórico local é ilustrativo e não é uma trilha de auditoria inviolável.

Campanhas programadas representam planejamento de envio. A simulação de automações precisa ser acionada pela interface e gera rascunhos; não existe execução em segundo plano. Não são enviados e-mails nem mensagens de WhatsApp. O mural e os atendimentos são locais. Nenhum dado do áudio ou de participantes reais da entrevista foi importado para a aplicação.

Os indicadores de pessoas, contatos, campanhas, processos e egressos são calculados a partir dos registros locais. O gráfico de evolução na visão geral é uma série explicitamente ilustrativa, sem telemetria real. A condição inicial é recriada em navegadores novos. Exportar a cópia completa permite preservar os dados fora do navegador.

## Evolução para operação institucional

1. Banco de dados central e API para compartilhar registros e conservar versões.
2. Autenticação institucional, perfis de acesso por setor e autorização no servidor.
3. Registro de auditoria com identidade verificada, retenção e proteção contra alteração.
4. Provedor de e-mail, API oficial de WhatsApp e gestão de preferências por canal.
5. Fila de envios e agendador com confirmação de entrega, tentativas e prevenção de duplicidade.
6. Aprovação de comunicados e modelos, integrações com cadastros acadêmicos e importação validada.
7. Formulários autenticados de atualização cadastral e acompanhamento de egressos.

## Marca e conteúdo

Marcas originais baixadas da [página de identidade visual oficial da UPE](https://upe.br/surubim/inicial/campus/identidade-visual/). A interface utiliza a marca negativa no menu e a colorida nas mensagens. A proposta é demonstrativa e não representa um sistema oficialmente implantado ou aprovado pela universidade. As orientações de atendimento são exemplos e remetem aos [documentos oficiais](https://upe.br/documentos-institucionais-upe/) quando pertinente.

O projeto está na pasta `C:\Users\Bia\Documents\GitHub\crm`. O áudio e as transcrições permanecem na pasta vizinha `whisper`, fora do site e da publicação.

**Landings e aplicativo instalado:** entrada do CRM em `http://localhost:4173/inicio`, apresentação acadêmica em `http://localhost:4180/` e espelho para a janela do PWA em `http://localhost:4173/academico/`. Veja [implementação e validação](docs/LANDINGS_E_PWA.md). O painel autenticado permanece em `/`; os links antigos e o QR da Central foram preservados.
