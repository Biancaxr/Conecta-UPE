# Inventário antes da evolução institucional — 01/12/2026

Inspeção realizada no Docker ativo (React na raiz, API/PostgreSQL/worker), antes de editar a interface. Captura inicial: `test-results/antes-redesign.png`. Banco local preservado; nenhum dado de demonstração será inserido nele.

| Tela e rota | Operações que devem permanecer | Campos, filtros e regras |
|---|---|---|
| Início `/` | Atalhos para todos os módulos e perfil | Equipe apenas para administrador; módulos pendentes identificados |
| Comunidade `/comunidade` | Cadastrar, consultar em painel, editar, arquivar, importar CSV com prévia, exportar CSV, criar processo | Busca sem acentos, vínculo/etapa, ordenação, paginação. Nome, vínculo, etapa, curso/setor, período, e-mails, telefone, nascimento, ingresso, profissão, notas, consentimento, histórico. Egresso exige e-mail pessoal. Filtros no endereço; painel por `?pessoa=` |
| Equipe `/equipe` | CRUD, ativação/desativação, senha temporária | Nome, e-mail, setor, função, telefone, papel, status. Apenas administrador; proteção do próprio administrador; troca obrigatória e revogação de sessões |
| Perfil `/perfil` e painel superior | Editar próprios dados, trocar senha, sair | Identidade da sessão PostgreSQL; cookie HttpOnly |
| Processos `/processos` | Criar/editar, atribuir pessoa/setor, alterar etapa | Responsável, pessoa relacionada, prazo, prioridade, descrição. Etapas e prioridades preservadas; consultas não escrevem |
| Calendário `/calendario` | Grade/agenda, mês/ano/dia, filtros, criar/editar/arquivar evento, exportar ICS | Processos, campanhas, aniversários, tempo de vínculo e eventos. Horários validados, responsável/pessoa, local/descrição. Links diretos aos registros |
| Atendimento `/atendimento` | Registrar dúvida, acompanhar, responder/concluir | Solicitante, categoria, situação, resposta. Conclusão exige resposta |
| Canal UPE `/canal` | Criar/editar rascunho, publicar, filtrar público | Título, corpo, público. Publicação só por administrador |
| Campanhas `/campanhas` | Rascunho, edição, quatro modelos, prévia, aprovação/programação, cancelamento, arquivamento, caixa de saída | Vínculo, etapa, curso/setor, período; assunto/corpo com primeiro nome; consentimento; público materializado; deduplicação. Aprovação administrativa. Sem envio externo |
| Busca Ctrl/Cmd+K e `/` | Pessoas, módulos e atalhos | Respeitar papel; busca sem acentos |
| Jornadas, Automações, Indicadores, Histórico, Ajustes | Acesso preservado; ainda em preparação no Docker | Legado permanece exclusivamente para testes/desenvolvimento |
| Referência `/referencia` | Componentes e estados | Tokens, shadcn/ui e movimento reduzido |

## Integrações e limites existentes

- PostgreSQL central, migrações 001–006, API com autorização por papel, auditoria append-only e worker com reserva renovável/token, retentativas e prevenção de duplicidade.
- E-mail/WhatsApp não integrados: saída interna apenas. Sem SSO, mapas externos, SIGA ou calendários externos.
- A base não possui cadastro de campi, autorização por unidade, projetos, múltiplos vínculos, oportunidades ou interações/encaminhamentos. O cadastro atual de pessoas é uma comunidade institucional compartilhada.
- Identidade disponível: marcas UPE negativa/colorida. Não há fotografias de campi no projeto.
- Referência de validação anterior: sintaxe, 35 testes de API, 69 unitários, 36 e2e, QA legado e quatro cenários contra Docker descartável.

## Contrato da evolução

Preservar rotas e hashes antigos, os campos principais e os dados. Trocar a lateral por navegação superior responsiva com acesso a todos os módulos. Novas unidades e históricos devem ter controle de acesso no servidor; o contexto deve identificar explicitamente a comunidade institucional compartilhada. Migrações aditivas e testes separados do banco local.

Validar: Radar → pessoa → interação → encaminhamento com responsável/prazo; oportunidade → critérios explicáveis → revisão de público → rascunho na tabela e módulo existentes de Campanhas. Registrar resultados e limites ao final deste documento.

## Comparação após a implementação

| Inventário anterior | Resultado e localização |
|---|---|
| Navegação lateral, atalhos iniciais | Barra superior; menu Mais e Todos os módulos no celular. Perfil no topo. Sem lateral fixa. |
| Rotas e favoritos antigos | Caminhos existentes mantidos; `/novo/*` e hashes antigos redirecionam para as páginas correspondentes. |
| Comunidade, Equipe e perfil | Campos, importação com prévia, exportação, filtros, ordenação, histórico, regras de egresso e permissões mantidos. Painel contextual conserva lista/filtros e devolve o foco. Cursos no ambiente autenticado usam sugestões reais da base, sem preencher exemplos automaticamente. |
| Processos, Calendário, Atendimento e Canal UPE | CRUD e regras existentes preservados; processos e campanhas agora também acessíveis no Radar. |
| Campanhas e aprovação | Mesmo módulo e tabelas; oportunidades/segmentos geram rascunhos revisados. Aprovação administrativa, público materializado e caixa de saída preservados. |
| Busca global | Mesmo atalho Ctrl/Cmd+K, com pessoas, cursos, projetos, eventos, campanhas, oportunidades e processos, conforme acesso. |
| Módulos antes em preparação | Jornadas: etapas/modelos; Automações: regras por evento e fila; Indicadores: servidor; Ajustes: unidades/cursos/acessos. Histórico geral continua pendente. |
| Dados e permissões | Migração 007 aditiva, vínculo principal preservado e histórico adicional separado. Diretório anterior permanece compartilhado; novos históricos/recursos validam acesso por unidade no servidor. |

Entregas novas: Início com quatro faixas semanais, pendências e indicadores; Radar com prazos conectados a públicos/processos/campanhas/projetos; múltiplos vínculos e interações; encaminhamento com responsável/prazo/histórico selecionado; oportunidades com explicações; segmentos dinâmicos; rede/lista de extensão; regras idempotentes de participação e processo vencido, inicialmente pausadas.

## Verificação

- `npm test`: sintaxe, **44 testes de API**, tipos e **69 testes unitários**, **36 cenários de navegador** e todos os QA legados aprovados. Os seis testes exclusivos do Docker são omitidos nesse comando e executados separadamente.
- Após o último ajuste no formulário de cursos, tipos e os 69 unitários passaram novamente.
- `npm run test:stack`: **6 cenários aprovados** no Docker descartável reconstruído com a versão final. Inclui os quatro fluxos anteriores e os dois novos: Radar → grupo/pessoa → interação → encaminhamento com histórico autorizado, responsável e prazo; oportunidade → explicação dos critérios → seleção/revisão → rascunho no módulo existente de Campanhas. Conferidas a ausência de aprovação/envio automático e as telas novas em três larguras.
- A API cobre atualização de banco anterior, critérios por vínculo, acesso/revogação de histórico, permissões de consulta, campanhas por unidade, segmentos/consentimento, Radar, participações e reprocessamento de eventos sem duplicidade.
- Navegador cobre teclado, acessibilidade automatizada, larguras 375/800/1440 px e compatibilidade das operações anteriores.

Capturas de referência: `test-results/antes-redesign.png` e `test-results/institucional-desktop.png` (esta usa dados fictícios no stack isolado). Detalhes, rotas e limites em [EVOLUCAO_INSTITUCIONAL.md](EVOLUCAO_INSTITUCIONAL.md). Fotografias de campi e integrações externas não foram inventadas; dependem de materiais e serviços reais.

## Docker principal atualizado

Instalação `upe-conecta` atualizada em `http://localhost:4173`, com imagens reconstruídas e migração 007 aplicada. API e worker foram parados para o backup/migração; volume persistente mantido. Backup anterior à atualização: `test-results/backups/pre-deploy-1796174229912.sql` (33.287 bytes). Comparação em `test-results/backups/deploy-verification.json`: preservados 1 usuário e todas as contagens anteriores (pessoas, processos, campanhas, eventos, atendimentos, comunicados, histórico e caixa de saída estavam vazios).

Login real e inspeção de 16 rotas concluídos sem exceções do navegador ou respostas HTTP 5xx. Início verificado em 1440 px e 375 px, sem navegação lateral ou transbordamento da página. Capturas da instalação real: `test-results/principal-atual-desktop.png` e `test-results/principal-atual-mobile.png`. Contexto real: Universidade de Pernambuco; nenhum curso/campus fictício adicionado. As regras de automação permanecem pausadas.
