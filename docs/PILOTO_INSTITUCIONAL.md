# Plano do piloto institucional

Este documento define o que significa concluir o piloto institucional do UPE Conecta. O piloto só estará pronto para homologação quando todos os itens marcados como bloqueadores estiverem implementados, testados e documentados.

## Estado atual

- [x] Monorepo com frontend, API, worker e pacote de banco.
- [x] PostgreSQL como banco, fila e mecanismo de coordenação.
- [x] Docker Compose independente da máquina ou VPS.
- [x] Migrações exclusivas antes da inicialização da API e do worker.
- [x] Volume persistente e health checks.
- [x] Fila com `FOR UPDATE SKIP LOCKED`, idempotência, tentativas e backoff.
- [x] Schema inicial de negócio e auditoria append-only.
- [x] Endpoints de saúde, prontidão e status.
- [x] Testes existentes integrados ao comando `npm test`.
- [x] Autenticação básica na API com sessão PostgreSQL.
- [ ] Frontend conectado à API: módulos anteriores preservados; Início/Radar, Indicadores, Ajustes, Oportunidades, Segmentos, Extensão, interações, encaminhamentos e Automações por evento também usam o servidor. Jornadas oferece etapas e modelos de campanha. Histórico geral, recorrências antigas e edição global de modelos permanecem pendentes. Consulte o [escopo implementado e seus limites](EVOLUCAO_INSTITUCIONAL.md). O legado é apenas referência de desenvolvimento/testes.

## Fase 1 — Identidade e acesso

Bloqueia qualquer uso com dados institucionais.

- [x] Hash seguro de senha com salt individual.
- [x] Sessão opaca; somente o hash do token é armazenado.
- [x] Cookie `HttpOnly`, `SameSite=Strict` e opção `Secure` para HTTPS.
- [x] Login, consulta da sessão e logout.
- [x] Limite persistente de tentativas de login sem Redis.
- [x] Limpeza assíncrona de sessões e tentativas antigas.
- [x] Criação idempotente do administrador inicial.
- [x] Tela de login no frontend.
- [x] Recuperação e troca obrigatória de senha, sem e-mail: o administrador define uma senha temporária e a pessoa cria a própria no primeiro acesso (decisão do MVP).
- [x] Encerramento de todas as sessões de um usuário ao desativá-lo ou redefinir a senha; trocar a própria senha encerra as outras sessões.
- [x] Autorização por papel aplicada em cada endpoint de negócio (`authorize` em `apps/api/src/auth/session.js`). Endpoints das próximas fases seguem o mesmo padrão.
- [x] Testes de matriz de permissões, acesso sem sessão, usuário inativo e senha temporária (`apps/api/test`, `npm run test:api`).

Critério de aceite: usuários inativos não acessam o sistema; nenhuma rota de negócio é acessível sem sessão; cada papel só executa as ações autorizadas.

## Fase 2 — Pessoas e equipe

- [x] CRUD e arquivamento de pessoas.
- [x] CRUD, ativação e desativação de responsáveis.
- [x] Busca sem acentos, filtros, ordenação e paginação no servidor.
- [x] Validação e normalização de e-mails (minúsculas, únicos por pessoa e por responsável). Telefones: só tamanho máximo; o formato fica livre no MVP.
- [x] Histórico de mudanças de vínculo (`person_history`) com autor.
- [x] Telas de Comunidade, Equipe e Meu perfil usam a API quando há sessão (o modo demonstração continua no navegador).
- [x] Importação CSV no formato da exportação, com validação prévia e relatório por linha.

Critério de aceite: dois navegadores visualizam os mesmos dados e nenhuma alteração depende de `localStorage`.

Verificação: `npm run test:stack` sobe um stack Docker descartável (projeto `conecta-e2e`, porta 4199), cria o administrador e percorre no navegador cadastro, histórico, importação, arquivamento, senha temporária e permissões; depois apaga o stack.

## Fase 3 — Operação acadêmica

- [x] CRUD e arquivamento de processos (o arquivamento existe na API; a tela ainda não tem o botão).
- [x] Atribuição por pessoa ativa da equipe ou por setor.
- [x] Calendário baseado nos registros do PostgreSQL (prazos, aniversários, tempo de vínculo e eventos; campanhas entram na Fase 4).
- [x] Atendimentos e respostas, com conclusão só após resposta registrada.
- [x] Comunicados com rascunho e publicação pelo administrador (a publicação é a aprovação; editar um publicado sem ser administrador volta para rascunho).
- [x] Telas de Processos, Calendário, Atendimento e Canal UPE usam a API quando há sessão.

Critério de aceite: processos, agenda, atendimentos e comunicados funcionam de ponta a ponta, com autorização e auditoria.

Verificação: `npm run test:api` (regras e permissões) e `npm run test:stack` (cenário no navegador contra o stack Docker descartável).

## Fase 4 — Campanhas e worker

- [x] CRUD por rascunho e arquivamento, aprovação e agendamento pelo administrador.
- [x] Materialização dos destinatários e mensagens personalizadas no agendamento, sem duplicidade por endereço.
- [ ] Jobs recorrentes para aniversários, vínculo e egressos.
- [x] Recuperação automática de jobs travados, com renovação de reserva e token por execução (migração 005).
- [x] Cancelamento e retentativas operacionais pela API administrativa, com auditoria (interface em Automações pendente).
- [x] Caixa de saída interna do piloto, sem envio a provedor (migração 006).
- [x] Estado por destinatário e prevenção de duplicidade, com revalidação de consentimento e contato no worker.
- [ ] Migração das telas de campanhas e automações para a API.

Critério de aceite: uma campanha aprovada pode ser processada pelo worker sem duplicar destinatários ou execução.

Segunda entrega: `npm run test:api` passa com 35 testes, incluindo nove de campanhas (permissões, segmentação, aprovação concorrente, personalização, saída idempotente, revogação, cancelamento e execução antiga). Campanhas já usa a API no React; Jornadas e Automações continuam pendentes.

## Fase 5 — Governança, LGPD e auditoria

- [ ] Consentimento com data, origem e versão do termo.
- [ ] Revogação de consentimento.
- [ ] Política de retenção, anonimização e arquivamento.
- [ ] Auditoria de todas as alterações sensíveis.
- [ ] Exportação de dados por titular.
- [ ] Procedimento de atendimento a solicitações de privacidade.
- [ ] Revisão institucional dos dados coletados.

Critério de aceite: a instituição consegue demonstrar quem consultou ou alterou um registro e aplicar sua política de retenção.

## Fase 6 — Operação da VPS

- [ ] `.env` de produção fora do repositório e com segredos aleatórios.
- [ ] HTTPS, domínio e `COOKIE_SECURE=true`.
- [ ] Backup automático do PostgreSQL.
- [ ] Teste periódico de restauração.
- [ ] Logs com correlação por requisição e sem dados sensíveis.
- [ ] Métricas e alertas de indisponibilidade, jobs falhos e armazenamento.
- [ ] Limites de CPU, memória e disco.
- [ ] Procedimento de deploy, rollback e recuperação.
- [ ] CI executando sintaxe, testes, build e validação das migrações.

Critério de aceite: uma nova VPS pode restaurar o serviço e os dados usando apenas os artefatos e procedimentos documentados.

## Homologação

- [ ] Cenários de aceite executados pela equipe institucional.
- [ ] Testes de acessibilidade e navegação por teclado.
- [ ] Testes em desktop, tablet e celular.
- [ ] Teste de concorrência do worker.
- [ ] Teste de indisponibilidade temporária do banco.
- [ ] Aprovação formal do escopo e dos limites do piloto.

## Fora do piloto inicial

- SSO institucional, caso a instituição ainda não disponibilize os metadados e credenciais.
- Sincronização bidirecional com Google Calendar ou Microsoft Outlook.
- WhatsApp oficial e telemetria avançada de campanhas.
- Alta disponibilidade com múltiplas VPSs.

Esses itens podem ser adicionados depois sem substituir PostgreSQL ou alterar a organização do monorepo.
