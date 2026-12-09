# Plano de implementação das dores do cliente

Data: 01/12/2026. Situação: planejamento; os itens abaixo ainda precisam ser implementados.

O objetivo é completar os fluxos de comunicação, relacionamento e atendimento que hoje estão parcialmente cobertos pelo UPE Conecta. A primeira entrega deve permitir que uma campanha aprovada chegue ao destinatário e tenha seu resultado acompanhado. Em seguida, automatizar as rotinas de datas comemorativas para reduzir o trabalho individual e os esquecimentos relatados pelo RH.

O plano considera as oito dores preenchidas em `Dores dos clientes.xlsx`, a entrevista de aproximadamente 19min35s e o [estado atual da aplicação](EVOLUCAO_INSTITUCIONAL.md). A [transcrição automática](../test-results/analise-cliente/entrevista-cliente.txt) e a [avaliação detalhada](../test-results/analise-cliente/cobertura-dores.txt) estão disponíveis localmente. Nomes e passagens ambíguas da transcrição precisam de conferência antes de virarem campos ou regras definitivas.

## Ordem das entregas

| Etapa | Resultado esperado | Dependências |
|---|---|---|
| 0 | Contratos de envio, permissões e operação definidos | Estado atual e participação da equipe institucional |
| 1 | E-mail enviado e resultado acompanhado por destinatário | Etapa 0; configuração institucional para envio externo |
| 2 | Campanhas recorrentes e modelos visuais reutilizáveis | Etapa 1 para envio real; geração pode ser validada em modo interno |
| 3 | Histórico consultável e continuidade dos processos | Regras de acesso da etapa 0; pode avançar após a etapa 1 |
| 4 | Central de dúvidas e comunicados acessíveis à comunidade | Etapa 0; etapa 1 para verificação de contato e notificações |
| 5 | Coleta por etapa e acompanhamento de egressos | Etapas 1, 2 e 4 |
| 6 | Solicitações de divulgação, feedback e TV do campus | Etapa 4 e definição do escopo com o cliente |
| 7 | Homologação e operação institucional | Etapas previstas para a versão a publicar |

A execução segue marcos verificáveis. O prazo de calendário deve ser estimado por entrega após conhecer a equipe disponível e a configuração do serviço de e-mail. TV e WhatsApp não impedem concluir a primeira versão de comunicação por e-mail.

## Etapa 0 Preparar envio e governança

- Registrar remetente institucional, serviço de e-mail disponível, credenciais por variáveis de ambiente, limites de envio e capacidades de confirmação. Desenvolver um adaptador de envio e um provedor simulado para testes; manter o modo interno como padrão até configurar o ambiente externo.
- Definir estados por mensagem: gerada, aguardando envio, em envio, aceita pelo provedor, entregue quando houver confirmação, falha temporária, falha definitiva, ignorada, cancelada e resultado desconhecido. Preservar os registros atuais da caixa de saída; uma campanha antiga marcada como concluída não passa a significar enviada.
- Preservar a aprovação administrativa, os escopos por unidade e a revisão de público. Registrar origem, data e versão da preferência de comunicação, incluindo revogação. A ausência de metadados nos consentimentos antigos deve permanecer identificável.
- Definir quem mantém modelos, datas comemorativas, orientações e campanhas quando muda a pessoa responsável pelo setor. Usar os papéis existentes; separar a identidade do público atendido das contas da equipe.
- Preparar migrações aditivas, backup e teste de restauração. As próximas migrações recebem a numeração disponível no momento da implementação.

**Aceite:** o modo interno continua funcionando com os registros atuais; o provedor simulado demonstra todos os estados; falta de configuração externa aparece claramente na interface e não gera tentativa de envio. Nenhuma conta da comunidade recebe permissões de operação da equipe.

**Decisões institucionais:** remetente e serviço de e-mail, pessoa responsável pela operação, texto/origem das preferências de comunicação e quais conteúdos podem ser públicos. Essas decisões limitam a ativação externa; modelagem, interface e testes com provedor simulado podem avançar.

## Etapa 1 Completar a entrega de e-mail

- Acrescentar tentativas, estado de entrega, identificador do provedor e eventos de envio à caixa de saída existente, preservando `campaign_recipients` e a aprovação de Campanhas.
- Implementar um handler de envio no worker, com reserva renovável, limites por lote, retentativas com intervalo progressivo e classificação de falhas. Revalidar consentimento, arquivamento, destino e cancelamento imediatamente antes da submissão.
- Usar uma chave estável por mensagem no provedor quando ele suportar idempotência. Se houver queda após a aceitação externa e antes do registro local, marcar resultado desconhecido e reconciliar com o provedor. Não prometer envio único nem reenviar automaticamente um resultado incerto em integrações que não ofereçam essa garantia.
- Registrar notificações do provedor quando disponíveis, validando sua origem e deduplicando eventos. Distinguir aceitação pelo provedor de entrega à caixa do destinatário; não inferir leitura.
- Evoluir o painel existente de Campanhas com contagens e filtros por estado, erro compreensível, horário, tentativas e retomada autorizada. Cancelar apenas trabalho ainda não submetido; informar quando uma mensagem já saiu.
- Oferecer revogação da preferência com link seguro e impedir novos envios após a revogação. Exibir as exclusões e seus motivos na prévia e no acompanhamento.

**Aceite:** uma campanha aprovada chega a uma caixa de teste controlada e registra a aceitação do provedor. Revogação ou arquivamento antes do envio impede a submissão. Falha temporária permite recuperação; endereço inválido não entra em repetição infinita. Queda em momento incerto não causa reenvio cego. Conta de Consulta e unidade sem acesso não enviam nem retomam mensagens.

**Testes principais:** provedor simulado, reprocessamento, concorrência, queda após submissão, cancelamento, alteração de contato, revogação, notificações repetidas e isolamento por unidade. A prova de envio externo usa destinatário de teste explicitamente escolhido para essa finalidade.

## Etapa 2 Automatizar datas e manter modelos visuais

- Cadastrar regras para aniversário, tempo de vínculo e datas comemorativas institucionais. Usar os dados e públicos existentes; permitir datas por unidade, marcos de anos de casa e pausa da regra.
- Registrar ocorrência por regra, pessoa e data de referência para impedir geração repetida. Usar `America/Sao_Paulo`; definir tratamento de 29 de fevereiro, data incompleta, mudança de vínculo e período de indisponibilidade. Recuperar ocorrências perdidas para revisão, sem disparar mensagens atrasadas silenciosamente.
- Oferecer prévia do ano e aprovação em lote das campanhas futuras pelo administrador. Materializar conteúdo e destinatários das ocorrências aprovadas, seguindo a regra atual. Alterações de modelo ou novas pessoas geram itens para nova revisão; a revogação continua sendo respeitada no envio.
- Manter as novas regras pausadas até a primeira revisão. A execução não pode exigir que o navegador esteja aberto. Exibir próxima execução, pendências, ocorrências ignoradas e motivo.
- Evoluir os modelos de Jornadas/Campanhas com versões de assunto, texto e HTML, variáveis permitidas, prévia por pessoa, imagem e texto alternativo. Começar com editor de blocos simples para identidade UPE e cartões; oferecer versão textual do e-mail.
- Validar formato/tamanho e autorização de imagens e fotos. Definir armazenamento e acesso das imagens no e-mail sem expor arquivos privados do CRM. Um modelo já aprovado permanece associado à sua versão.
- Mostrar as ocorrências no Calendário e no Radar existentes. Acrescentar paginação e contagens completas para suportar uma programação anual.

**Aceite:** administrador revisa e aprova em lote as ocorrências de uma amostra anual; o worker gera e envia na data correta, sem intervenção diária e sem duplicar após reinício. Pessoas sem contato ou preferência válida são excluídas com explicação. Alterar o modelo não modifica campanhas já aprovadas. Cartões são legíveis em celular e possuem alternativa textual.

**Política a validar:** a aprovação em lote preserva a regra atual. Uma eventual autorização permanente de regras que inclua novos destinatários automaticamente exige uma política própria de aprovação, validade e auditoria antes de ser habilitada.

## Etapa 3 Disponibilizar o histórico dos processos

- Implementar consulta paginada do `audit_log`, com filtros por período, ação, responsável e registro, respeitando o acesso ao recurso de origem.
- Substituir a tela Histórico em preparação por uma interface conectada ao servidor. Acrescentar linha do tempo no contexto do processo, da pessoa e do encaminhamento.
- Registrar diferenças relevantes de campos antes/depois nas novas alterações, com autor e data. Manter os eventos anteriores como foram gravados; não reconstruir valores antigos sem evidência.
- Exibir atribuição e transferência de responsabilidade, mudança de prazo e etapa, respostas e encerramento. Vincular os registros aos responsáveis atuais sem apagar autores anteriores.
- Definir mascaramento de dados e limites de consulta. Eventos de recursos de outra unidade não podem aparecer pela busca ou por links diretos.

**Aceite:** uma segunda pessoa da equipe consegue entender quem recebeu um processo, quais mudanças ocorreram e o que falta fazer. Revogar acesso esconde o histórico protegido. Os registros antigos continuam disponíveis dentro do conteúdo que realmente preservaram.

**Limite:** protocolo documental, assinatura e tramitação administrativa formal precisam de definição específica caso pertençam ao escopo; o quadro de tarefas atual não equivale a esse sistema completo.

## Etapa 4 Abrir atendimento e comunicação à comunidade

- Criar área da comunidade com identidade e permissões próprias. Conteúdo público deve ter publicação explícita; dados pessoais e solicitações particulares exigem autenticação/verificação. Não reutilizar o papel de Consulta da equipe como conta de aluno.
- Transformar as orientações fixas em artigos editáveis, categorizados e pesquisáveis, com rascunho, publicação, responsável, unidade e revisão. Vincular os manuais e fontes institucionais vigentes.
- Reaproveitar tickets para registrar dúvidas, atribuir responsável e prazo, acompanhar situação e responder. A pessoa solicitante acessa apenas os próprios atendimentos; a equipe segue as permissões institucionais aplicáveis.
- Evoluir Canal UPE com leitura pela comunidade autorizada, públicos pertinentes, data de publicação/validade e ligação com campanhas/notificações. Não expor rascunhos ou comunicados de público restrito como conteúdo público.
- Incluir verificação de contato, limitação de requisições e proteção contra consulta de solicitações alheias. Links enviados por e-mail devem ter escopo e validade definidos.

**Aceite:** aluno encontra uma orientação publicada; se ela não resolver, abre uma dúvida, recebe protocolo e acompanha a resposta sem acessar a fila de outras pessoas. A equipe consegue manter o conteúdo sem editar código. Um comunicado direcionado aparece somente para o público permitido.

## Etapa 5 Completar formulários e acompanhamento de egressos

- Acrescentar informações necessárias por tipo de pessoa e etapa do vínculo, preservando todos os campos atuais. Começar com formulários condicionais definidos pelo produto, evitando um construtor genérico como pré-requisito.
- Registrar conclusão/formatura no vínculo acadêmico correspondente. A data de ingresso e a data de alteração do cadastro não podem substituir essa informação.
- Criar pesquisas versionadas de acompanhamento: situação profissional, estudo/pós-graduação e outras perguntas validadas com a equipe. Guardar respostas e data de referência para permitir comparação ao longo do tempo.
- Enviar convites por etapa ou tempo desde a formatura por meio das campanhas existentes. Vincular a resposta por token seguro e limitado à pesquisa/pessoa; não exigir conta da equipe.
- Apresentar propostas de atualização cadastral para revisão, conservando a origem e o histórico. Não substituir informação validada por resposta externa silenciosamente.
- Exibir indicadores de convites, respostas e situação informada, com acesso por unidade e proteção contra identificação em grupos pequenos.

**Aceite:** um egresso recebe convite, responde uma única submissão válida por convite e tem o acompanhamento registrado sem perder os vínculos anteriores. Convite expirado ou de outra pessoa não permite consultar dados. Campo ausente, como data de formatura, aparece como informação a completar.

**Decisão de cadastro:** CPF foi citado na entrevista; confirmar sua finalidade e necessidade antes de acrescentá-lo. A implementação de pesquisas não depende desse campo.

## Etapa 6 Validar e implementar as sugestões adicionais

| Recurso | Implementação proposta | Critério de aceite |
|---|---|---|
| Solicitação de divulgação | Formulário da comunidade com conteúdo, público, período, contato e justificativa; revisão pela equipe e vínculo ao comunicado/campanha resultante | Solicitante acompanha a decisão e a justificativa; pedido não se publica automaticamente |
| Feedback de ações e eventos | Formulário ligado ao evento/ação, encaminhamento e resposta quando identificado; opção anônima com regras claras | Acesso e notificações não revelam a identidade de quem escolheu anonimato; explicar quais metadados são retidos |
| TV do campus | Visão de exibição com conteúdo explicitamente aprovado para TV, agenda de validade, rotação e seleção de unidade | A tela mostra somente conteúdo destinado à exibição pública e retira itens vencidos; não inclui contatos ou dados pessoais privados |

TV foi apresentada como sugestão na entrevista. Confirmar equipamento, formato e forma de atualização com a equipe responsável antes de escolher player ou integração. WhatsApp fica para etapa posterior, com canal institucional e regras de uso definidos; não será presumido como alternativa automática ao e-mail.

## Etapa 7 Homologar e operar

- Em cada etapa, executar os testes afetados e os fluxos novos. Antes de atualizar o Docker principal, executar `npm test` e `npm run test:stack` contra banco descartável, incluindo permissões, teclado, acessibilidade e larguras 375/800/1440 px.
- Validar atualização de uma base anterior com registros, preservação das aprovações, consistência das contagens e restauração do backup. Manter a versão atual em React, as rotas e os links antigos.
- Homologar com a equipe três fluxos completos: programação anual e recebimento de mensagem; dúvida da comunidade até a resposta; convite e resposta de egresso. Incluir troca da pessoa responsável para verificar continuidade do setor.
- Preparar domínio/HTTPS, segredos, backup automático, alertas da fila e de entrega, limites de envio e procedimento de atualização/recuperação. Um retorno de versão não pode reativar mensagens já submetidas.
- Apresentar painel de operação com pendências de aprovação, falhas definitivas, resultados desconhecidos e dados incompletos. Registrar quem acompanha cada fila.
- Medir tempo gasto para preparar campanha, ocorrências esquecidas, falhas de entrega, tempo de resposta e participação nas pesquisas. Definir metas a partir da medição inicial com a equipe.

**Aceite da primeira versão de comunicação:** etapas 0, 1 e 2 concluídas e fluxo de envio homologado com destinatários de teste. A central da comunidade exige a etapa 4. O atendimento das oito dores será revisado por resultado operacional, considerando as etapas 3 e 5, sem depender das sugestões opcionais da etapa 6.

## Correspondência com as dores da planilha

| ID | Dor | Entregas que completam o fluxo |
|---|---|---|
| 1 | Automação de campanhas internas | Etapas 0, 1 e 2 |
| 2 | Ciclo de vida do aluno e servidor | Etapas 4 e 5, sobre cadastro e vínculos existentes |
| 3 | Excesso de tarefas manuais | Etapas 1, 2, 4 e 5 |
| 4 | Central de dúvidas | Etapa 4 |
| 6 | Rastreabilidade dos processos | Etapa 3 |
| 7 | Relações com o público interno | Etapas 1, 2 e 5 |
| 10 | Canal oficial de comunicação | Etapas 1 e 4 e definição institucional de responsáveis |
| 12 | Filtragem de informações por público | Etapa 1 completa a entrega sobre filtros e segmentos existentes; etapa 4 aplica públicos aos comunicados |

## Primeiro conjunto de tarefas

1. Modelar a distinção entre geração e entrega e escrever o contrato do adaptador de e-mail.
2. Criar migração aditiva para tentativas, identificadores do provedor e eventos de entrega.
3. Implementar provedor simulado e testes de sucesso, falha e resultado desconhecido.
4. Implementar envio no worker com revalidação de elegibilidade e reserva existente.
5. Exibir os estados e ações no módulo atual de Campanhas.
6. Integrar o serviço institucional configurado e demonstrar o recebimento em uma caixa de teste.

As decisões sobre o provedor externo não impedem concluir as cinco primeiras tarefas em modo simulado. A conclusão de cada entrega deve atualizar este plano e o [backlog geral](O_QUE_FALTA.md) com as evidências de validação.
