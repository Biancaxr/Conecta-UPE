# Plano da apresentação demonstrativa do UPE Conecta

Escopo corrigido em 01/12/2026: o projeto será apresentado como demonstração. Todos os contatos, mensagens, respostas e resultados de entrega usados no roteiro serão fictícios. A apresentação deve mostrar como as dores do cliente podem ser resolvidas, com estados simulados claramente identificados.

Os fluxos deste plano foram implementados na rota `/demonstracao`. O [roteiro de uso e seus limites](APRESENTACAO_DEMONSTRATIVA.md) descreve a preparação, a restauração por operador e a diferença entre o cenário simulado e os módulos institucionais.

## Entregas em ordem de execução

| Etapa | Implementação para a apresentação | Critério de conclusão |
|---|---|---|
| 1 Preparar cenário | Criar um conjunto demonstrativo restaurável com alunos, professores, servidores e egressos, datas, contatos fictícios, processos e comunicados. Exibir a indicação de demonstração no cabeçalho. | Abrir o projeto no Docker e restaurar o cenário inicial com uma ação, preservando outros registros existentes. |
| 2 Demonstrar campanhas | Acrescentar ação de simular envio e estados de aguardando, enviado, entregue e falha, sempre rotulados como simulados. Mostrar destinatários, exclusões e uma nova tentativa. | Uma campanha passa pela revisão do público e aprovação até um resultado simulado, sem enviar mensagens externas. |
| 3 Demonstrar recorrências | Configurar aniversários, tempo de vínculo e datas comemorativas com modelos editáveis, prévia de cartão e uma data de referência controlável. | Ao avançar a data da demonstração, aparecem as ocorrências esperadas; repetir a simulação não cria duplicatas. |
| 4 Demonstrar rastreabilidade | Disponibilizar a linha do tempo de um processo com autor, responsável, prazo, mudanças de etapa e encaminhamento. | Outra pessoa consegue acompanhar a sequência completa na interface. |
| 5 Demonstrar atendimento | Criar uma visão de aluno demonstrativa, orientações editáveis, abertura de dúvida, resposta pela equipe e comunicado direcionado. A troca de perfil usa contas fictícias com permissões distintas. | Apresentar o percurso aluno → dúvida → equipe → resposta, sem mostrar solicitações de outra pessoa. |
| 6 Demonstrar ciclo de vida | Preparar uma pessoa que passe por pré-ingresso, vínculo ativo e egresso; manter contatos e histórico, acrescentar vínculo de pós-graduação e uma pesquisa fictícia de empregabilidade. | Mostrar a trajetória sem perder dados e simular convite/resposta à pesquisa. |
| 7 Preparar complementos | Se houver tempo de apresentação, acrescentar pedido de divulgação, feedback e visualização de avisos para TV. | Mostrar um exemplo navegável de cada complemento incluído no roteiro. |
| 8 Ensaiar a apresentação | Organizar o roteiro, validar os botões, telas pequenas, teclado, estados vazios/erro e restauração do cenário. | Executar o roteiro inteiro no Docker, sem serviços externos ou intervenções manuais no banco. |

## Regras da demonstração

- Reutilizar Campanhas, Calendário, Radar, Comunidade e os demais módulos existentes.
- Manter a distinção visível entre resultado simulado e comunicação efetivamente enviada. O botão de simulação não chama provedores externos.
- Usar contatos fictícios, como endereços em `example.test`, e nomes claramente demonstrativos. Não copiar dados pessoais do áudio para o cenário.
- A data controlada afeta apenas o cenário demonstrativo; não altera o relógio da máquina nem o agendamento de outros registros.
- A restauração remove/recria somente registros identificados como pertencentes à demonstração. Não executar limpeza geral do banco.
- Manter as permissões já existentes. Uma visão demonstrativa de aluno não concede acesso administrativo.
- O comportamento deve ser navegável e consistente: ações atualizam os registros demonstrativos, o histórico e os indicadores correspondentes.

## Roteiro principal

1. Abrir o Início e mostrar aniversários, prazos e pendências do cenário.
2. Abrir uma campanha de aniversário, revisar público e cartão, aprovar e simular o envio.
3. Mostrar uma falha simulada e sua recuperação; repetir a execução para demonstrar prevenção de duplicidade.
4. Filtrar uma comunicação por curso e período e conferir quem entra ou fica fora do público.
5. Abrir uma ficha, registrar interação e encaminhar acompanhamento com responsável e prazo.
6. Consultar o histórico do processo e trocar para a visão demonstrativa do solicitante.
7. Abrir uma dúvida, responder como equipe e consultar a resposta como aluno.
8. Mostrar o retorno de um egresso, seus múltiplos vínculos e uma resposta fictícia à pesquisa.

## Correspondência com as dores

| Dores da planilha | Trecho demonstrado |
|---|---|
| Automação, tarefas manuais e relacionamento interno | Campanhas recorrentes, cartão e envio simulado |
| Ciclo de vida | Trajetória, múltiplos vínculos, contatos e pesquisa fictícia |
| Central de dúvidas | Visão do solicitante e atendimento pela equipe |
| Rastreabilidade | Histórico do processo e encaminhamentos |
| Canal oficial e filtragem | Comunicados direcionados e revisão de destinatários |

## Validação

Verificar os fluxos demonstrativos, a ausência de chamadas a provedores de mensagens, a preservação dos registros fora do cenário, as permissões e a restauração. Executar os testes pertinentes às mudanças e os cenários de navegador antes de atualizar o Docker da apresentação.

O [plano anterior de operação institucional](REFERENCIA_PLANO_OPERACAO_INSTITUCIONAL.md) fica apenas como referência futura. Configuração de remetente real, entrega externa, domínio, infraestrutura de produção e integração com sistemas institucionais não são dependências desta apresentação.
