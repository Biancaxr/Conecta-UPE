# O que falta no UPE Conecta

Situação em 01/12/2026, com fila, campanhas, caixa de saída interna e [evolução institucional](EVOLUCAO_INSTITUCIONAL.md) implementadas. Este documento junta o que falta das fases do [piloto](PILOTO_INSTITUCIONAL.md) e da [migração do frontend](MIGRACAO_REACT.md), as pendências encontradas durante o trabalho e as decisões que dependem da instituição.

**Escopo da apresentação:** os fluxos de envio, recorrência, cartões, atendimento do aluno, pesquisa de egressos, divulgação, feedback e TV estão disponíveis no [cenário demonstrativo](APRESENTACAO_DEMONSTRATIVA.md), isolado por operador. As integrações e pendências de operação real abaixo continuam sendo referências futuras. O Histórico institucional já possui consulta para administrador em `/historico`.

## Onde estamos

A ordem de execução das próximas entregas está no [plano de implementação das dores do cliente](PLANO_IMPLEMENTACAO_DORES_CLIENTE.md), com dependências, critérios de aceite e correspondência com a planilha e a entrevista. Os itens do plano permanecem pendentes até implementação e validação.

| Fase | Piloto (API + banco) | Frontend | Situação |
|---|---|---|---|
| 1 | Identidade e acesso | Login e estrutura | ✅ Concluída |
| 2 | Pessoas e equipe | Comunidade, Equipe, Meu perfil | ✅ Concluída |
| 3 | Operação acadêmica | Processos, Calendário, Atendimento, Canal UPE | ✅ Concluída |
| 4 | Campanhas e worker | Jornadas, Campanhas, Automações | Campanhas, modelos, operação da fila e duas regras por evento disponíveis; recorrências de aniversário/tempo de vínculo/egressos e edição global de modelos pendentes |
| 5 | Governança, LGPD e auditoria | Início, Indicadores, Histórico, Ajustes | Início, Radar, Indicadores e Ajustes institucionais disponíveis; Histórico geral, retenção e consentimento versionado pendentes |
| 6 | Operação da VPS | Troca final (app novo em `/`) | Docker já publica só React em `/`; limpeza e operação da VPS pendentes |
| — | Homologação | — | Falta |

Verificação da evolução: `npm test` passou com 44 testes de API em PostgreSQL, 69 unitários com tipos, 36 cenários de navegador, sintaxe e QA legado. O stack descartável também valida os dois fluxos institucionais; resultados finais no [inventário](INVENTARIO_EVOLUCAO.md). O pacote local `crm-profiles-deploy.tar.gz` restaurou `dist/` como referência de testes. O Docker não copia nem serve esses arquivos.

## Fase 4 — Campanhas e worker

**API e worker**

- Jobs recorrentes para aniversários, tempo de vínculo e egressos (no app atual, "Automações" e "Jornadas" simulam isso no navegador).
- A interface de operação da fila está disponível em Automações, com consulta, cancelamento e nova tentativa para administrador.
- Provedor real de mensagens, caso a instituição escolha sair da caixa de saída interna; nenhuma mensagem é enviada nesta entrega.

**Campanhas implementadas na segunda entrega**

- CRUD de rascunhos por responsáveis e administradores; aprovação/programação exclusiva do administrador e arquivamento sem apagar o histórico.
- Segmentação por vínculo, etapa, curso/setor e período, seleção explícita opcional na API, consentimento e e-mail pessoal obrigatório para destinatários egressos. Deduplicação do endereço, inclusive entre campos de pessoas distintas.
- Aprovação atômica com autor, data, público e mensagens personalizadas em `campaign_recipients`, mais um job único. Campanhas aprovadas não podem ser editadas. Até 5.000 destinatários por campanha.
- Worker gera `message_outbox` em transação protegida pela reserva, revalida consentimento/arquivamento/endereço e marca cada destinatário como gerado ou ignorado. Reexecução não duplica mensagens. Não há envio nem confirmação de entrega.
- Cancelamento pela campanha atualiza o job e os destinatários; o endpoint genérico de cancelamento da fila orienta a usar a campanha.
- Tela React `/campanhas` com modelos, criação/edição, prévia (até 50), aprovação/programação, cancelamento, arquivamento e mensagens por destinatário (até 200). O Calendário mostra as campanhas programadas e o público aprovado.
- Migração `006_campaign_outbox.sql`. Atualização do Docker e credenciais iniciais documentadas no README.

**Implementado na primeira entrega da Fase 4**

- Recuperação automática de `locked_at` antigo antes de cada reserva; ao esgotar as tentativas, a tarefa fica em falha.
- Renovação periódica da reserva e token por execução, impedindo que uma execução antiga conclua, renove ou registre falha sobre uma nova reserva, mesmo com o mesmo `WORKER_ID`.
- `GET /v1/jobs`, `POST /v1/jobs/:id/cancel` e `POST /v1/jobs/:id/retry`, exclusivos de administrador. Cancelamento e retomada são transacionais e auditados; a consulta tem filtro de estado e paginação.
- Retomada preserva o total de tentativas e a chave de idempotência; quando o limite acabou, libera uma tentativa adicional. Tarefas concluídas não podem ser retomadas.
- Cancelamento em execução invalida a reserva e sinaliza o handler na próxima renovação. Efeitos já realizados não são desfeitos; os próximos handlers de envio ainda precisam garantir idempotência por destinatário.
- Migração `005_job_leases.sql` e configuração `WORKER_LEASE_MS` (padrão de 5 minutos). Aplicar a migração e reiniciar API e worker juntos; consultar o procedimento no README.
- Executor de testes da API corrigido para listar os arquivos explicitamente, compatível com Node no Windows.

**Telas**

- Jornadas oferece etapas e modelos para o formulário existente de Campanhas. Automações permite ativar regras e acompanhar execuções de participação confirmada e processo vencido; ambas começam pausadas. Recorrências antigas e edição global dos modelos permanecem pendentes.
- Modo demonstração da nova tela de Campanhas: por enquanto, ela exige sessão na API.

**Regras a portar com teste de equivalência**: simulação sem duplicar no mesmo dia (`simulate` em `dist/app.js`) e mensagem de aniversário com os destinatários do dia. Destinatários e quatro modelos já foram portados; a personalização na API tem teste com a saída do worker.

## Fase 5 — Governança, LGPD e auditoria

**API**

- Consentimento com data, origem e versão do termo; revogação. Hoje `communication_consent` é só verdadeiro ou falso.
- Política de retenção, anonimização e arquivamento (pessoas e processos já são arquivados, não apagados).
- Registro de consultas a dados pessoais (hoje o `audit_log` registra alterações, não leituras).
- Exportação de dados por titular e procedimento para solicitações de privacidade.
- Endpoint do histórico (`audit_log`) com filtros, para a tela Histórico.

**Telas**

- Histórico geral lendo o `audit_log` (o módulo permanece em preparação no Docker; alterações continuam auditadas no banco).
- Indicadores calculados no servidor, Início com calendário semanal e Radar já disponíveis. Personalização adicional do painel pode ser evoluída após homologação.
- Ajustes permite cadastrar unidades/cursos e administrar acessos por unidade. Edição do nome institucional e do nome da equipe ainda precisa de fluxo próprio.

## Fase 6 — Operação da VPS e troca final

- `.env` de produção fora do repositório, com segredos aleatórios; HTTPS, domínio e `COOKIE_SECURE=true`.
- Backup automático do PostgreSQL e teste periódico de restauração.
- Logs com correlação por requisição e sem dados sensíveis; métricas e alertas (indisponibilidade, jobs falhos, armazenamento); limites de CPU, memória e disco.
- Procedimento de deploy, rollback e recuperação.
- CI executando `npm test` e `npm run test:stack` (hoje só rodam localmente; os testes de navegador usam o Chrome instalado).
- Troca final: React em `/` (`WEB_BASE=/`) e redirecionamentos de `/#rota` e `/novo/*` já estão no Docker por solicitação do usuário. Faltam remover as referências de desenvolvimento/testes a `dist/`, `preview.mjs` e `qa*.mjs`. Antes, portar os dados de exemplo do modo demonstração ou remover esse modo.

## Homologação

- Cenários de aceite executados pela equipe institucional.
- Teste de concorrência do worker e de indisponibilidade temporária do banco.
- Aprovação formal do escopo e dos limites do piloto.
- Acessibilidade e três larguras de tela já são verificadas automaticamente (axe, teclado, 375/800/1440px) nas telas migradas; falta a revisão manual com leitor de tela.

## Pendências encontradas durante o trabalho

Itens menores, fora dos checklists, que valem registrar:

| Item | Onde | Observação |
|---|---|---|
| Personalização do Início | `features/institution/RadarPage.tsx` | Calendário, pendências e indicadores implementados; evolução adicional depende da homologação. |
| Arquivar processo sem botão na tela | `features/operations/TasksPage.tsx` | A API já tem `POST /v1/tasks/:id/archive`. |
| Atendimento sem responsável | `tickets.assigned_to` | A coluna existe; a tela e a API ainda não atribuem. |
| Telefone sem validação de formato | `people/rules.js` | Decisão do MVP; só limite de tamanho. |
| Orientações do Atendimento fixas no código | `domain/operations.ts` (`faqs`) | Para a equipe editar, precisa de tabela e tela. |
| Seleção de pessoa por lista simples | formulários de processo e evento | Adequado para centenas de cadastros; com milhares, trocar por busca (combobox). |
| Pacote JavaScript inicial ≈ 260 KB compactados | `apps/web` | Opções registradas: `zod/mini` e `LazyMotion`. |
| Limites das listas de Campanhas | `features/campaigns` | Até 2.000 campanhas, 50 itens na prévia e 200 no detalhe; adicionar paginação quando necessário. |
| Nada commitado | repositório | Todo o trabalho das fases 0 a 3 está só na árvore de trabalho. |

## Decisões que dependem da instituição

1. **Envio de mensagens (Fase 4):** a implementação usa caixa de saída interna (mensagens geradas e registradas, sem envio). A instituição ainda precisa aprovar essa modalidade ou escolher um provedor real de e-mail. WhatsApp oficial está fora do piloto inicial.
2. **Termo de consentimento (Fase 5):** texto, versão e origem aceitos pela instituição.
3. **Política de retenção (Fase 5):** prazos de guarda e regra de anonimização.
4. **Infraestrutura (Fase 6):** VPS, domínio e onde guardar os backups.
5. **Modo demonstração:** manter depois da troca final (precisa portar os dados de exemplo) ou remover.

Decisões já tomadas: piloto começa com banco vazio (cadastro ou importação CSV); recuperação de acesso sem e-mail (senha temporária definida pelo administrador e troca obrigatória); escopo de MVP.
