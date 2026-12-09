# Evolução institucional do UPE Conecta

Pedido de 01/12/2026. Referência antes da edição: [inventário e contrato de preservação](INVENTARIO_EVOLUCAO.md).

## Navegação e trabalho diário

A barra lateral foi substituída por cabeçalho institucional, navegação horizontal e menu **Mais módulos**. Em celular/tablet, **Abrir navegação** oferece todos os mesmos módulos. O avatar mantém perfil, senha e saída; Ctrl/Cmd+K e `/` mantêm a central de comandos. As rotas anteriores, `/novo/*` e os hashes de módulos continuam encaminhando para seus destinos.

O Início usa dados da API, com quatro semanas de calendário, pendências e indicadores. **Radar** (`/radar`) relaciona prazos de matrícula, editais, extensão e eventos a pessoas, segmentos, processos, projetos e campanhas. A consulta de um prazo mostra responsável, processos em aberto e acessos diretos aos registros. **Indicadores** (`/indicadores`) consulta as contagens do servidor.

Marcas UPE e fontes já existentes foram reaproveitadas, com tokens institucionais, foco visível e preferência por movimento reduzido. Não foram acrescentadas fotografias porque o projeto não contém imagens de campi.

## Cadastro, vínculos e passagem de atendimento

O painel da Comunidade preserva os campos, o histórico principal, editar, arquivar e criar processo. Acrescenta vínculos atuais/anteriores, interações, processos vinculados e passagens entre equipes. Fechar a ficha mantém os filtros e a ordenação da lista; o foco retorna ao registro que a abriu.

A migração 007 copia o vínculo principal existente e mantém sua sincronização com o formulário original. Mudanças de curso, etapa ou tipo encerram a versão anterior, sem apagar o histórico. Vínculos adicionais não substituem os campos principais. Confirmar uma participação pode acrescentar um vínculo de extensão, preservando o de egresso.

Um encaminhamento registra pessoa, origem, destino, responsável ativo, motivo, prazo e atualizações. A equipe seleciona explicitamente quais interações compartilhar. O servidor valida acesso à origem, ao destino e ao responsável antes de gravar. Na leitura, filtra novamente o histórico. Revogar acesso impede novas consultas às notas da unidade e às notas compartilhadas para esse destino.

## Contexto e permissões

- A comunidade original, seus contatos e seus processos continuam **institucionais e compartilhados**, preservando o modelo anterior. O Calendário, Atendimento e Canal UPE existentes também mantêm esse alcance.
- Os novos históricos, vínculos adicionais, oportunidades, segmentos e recursos do Radar têm unidade. Projetos podem envolver unidades explicitamente relacionadas. Campanhas derivadas mantêm a unidade da origem, com proteção também nas rotas antigas de leitura/edição.
- Administrador consulta todas as unidades, cadastra unidades e concede/revoga acesso. Responsável escreve nas unidades autorizadas. Consulta lê os recursos autorizados. Somente administrador continua aprovando campanhas e configurando regras automáticas.
- O cabeçalho exibe o contexto e o papel. **Ajustes** (`/ajustes`) permite cadastrar nomes reais e administrar permissões. Inicialmente existe somente a unidade institucional obtida das configurações anteriores; nenhum campus foi inventado.
- A autorização é verificada no servidor, inclusive em links diretos, busca e histórico compartilhado. A interface reconsulta os acessos e esconde dados anteriores quando uma consulta é negada. Sair remove o cache da conta.

## Oportunidades e segmentos

**Oportunidades** (`/oportunidades`) cadastra bolsas, monitorias, estágios e extensão. Critérios: cursos, tipos de vínculo, etapas e intervalo de períodos. A avaliação considera cada vínculo autorizado separadamente; não combina o curso de um com o período de outro. Para critérios de vínculo ativo, um vínculo encerrado não serve como vínculo atual.

A revisão distingue **Elegível**, **Precisa de conferência** e **Fora dos critérios**, com explicações como “Curso contemplado”, “Período elegível” e “Período não informado”. Ausência de consentimento ou contato impede seleção para campanha. A equipe seleciona o público e salva um rascunho na tabela e no módulo de Campanhas existentes. A API reavalia os critérios/consentimento ao criar o rascunho. O agendamento e a aprovação permanecem separados; não há envio automático.

**Segmentos** (`/segmentos`) salva os mesmos critérios, sem materializar uma lista permanente. A prévia é recalculada a cada consulta, revalidada após alterações no CRM e atualizada periodicamente enquanto aberta. Um rascunho conserva a seleção humana daquele momento; a campanha aprovada conserva seu público materializado.

## Extensão, busca e automações

**Extensão** (`/extensao`) oferece rede navegável e lista. Mostra unidades, cursos, projetos e organizações relacionados; o painel do projeto abre participações e eventos do Calendário. No celular, a rede se apresenta em lista. Não se trata de um mapa geográfico ou de dados importados de sistemas externos.

A busca global inclui pessoas, cursos cadastrados, projetos, eventos, campanhas, oportunidades e processos. Filtra os recursos por acesso e abre os registros correspondentes. A busca e os menus não oferecem ações administrativas a perfis de Consulta.

**Jornadas** (`/jornadas`) reúne etapas e os quatro modelos de relacionamento, com acesso ao formulário existente de Campanhas. **Automações** (`/automacoes`) registra os disparadores e resultados, com duas regras inicialmente pausadas:

1. Participação confirmada: acrescentar vínculo ativo de extensão, sem alterar o vínculo principal.
2. Processo institucional vencido: gerar uma próxima ação para o responsável. Tarefas geradas não disparam um ciclo de novas tarefas.

`crm_events.source_key`, a unicidade de execução por evento/regra e as restrições de vínculo/tarefa evitam duplicidade. O worker verifica eventos e prazos de hora em hora; ativar uma regra solicita nova avaliação dos eventos ainda pendentes. A fila operacional também está disponível ao administrador nessa tela.

## Compatibilidade e limites

Migração aditiva `007_institutional_workspace.sql`; não remove campos ou registros anteriores. A base de uso não recebe exemplos. Dados usados no teste de navegador são fictícios e ficam no projeto Docker descartável.

Continuam sem integração: SIGA/SSO, provedores de mensagens, mapas geográficos, calendários externos e importação automática de campi/cursos. Mensagens ficam na caixa de saída interna. Os rituais antigos de aniversários/tempo de vínculo/egressos no worker, edição global de modelos, Histórico geral da auditoria, retenção/consentimento versionado e infraestrutura de produção permanecem no backlog. As novas regras são ligadas a eventos do CRM e não pretendem substituir esses itens.

Limites atuais: revisão de elegibilidade até 5.000 pessoas; listas novas até 2.000 registros; painéis de interações/encaminhamentos até 200; execuções recentes até 100; busca até 30 resultados. As contagens operacionais do Radar respeitam os limites das consultas de processos e encaminhamentos. Isso deve evoluir para paginação/contagens completas antes de bases maiores.

## Atualização e verificação

Antes de atualizar uma instalação existente, conserve seu backup. Pare API/worker, reconstrua `api worker migrate web`, aplique as migrações e reinicie os serviços. A imagem web continua publicando somente React na raiz. O `npm test` valida sintaxe, API, tipos/unidades, navegador e QA; `npm run test:stack` valida o stack isolado, incluindo os dois fluxos do pedido.

Resultados e evidências são registrados no inventário ao concluir a validação.
