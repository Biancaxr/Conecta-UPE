# Apresentação demonstrativa do UPE Conecta

O roteiro está em **Mais módulos → Apresentação**, na rota `/demonstracao`. Use uma conta de administrador para apresentar aprovação de campanhas e publicação de comunicados.

Para iniciar a exposição da disciplina, abra o site separado em `http://localhost:4180/`. Ele funciona sem login, API ou banco do CRM. Todos os tópicos ficam abertos em sequência: abertura, projeto, universidade pública, seis dores com suas soluções, três etapas de atendimento, aviso, benefícios e encerramento. Os nomes das alunas, do professor e da disciplina continuam discretos na primeira seção, sem um quadro separado de créditos. A identidade usa ícones finos e ilustrações próprias, sem prints. A entrada tecnológica apresenta a marca Conecta e se expande para revelar a página; pode ser pulada e revista, e respeita movimento reduzido. Todos os tópicos continuam renderizados e abertos. O fundo é azul profundo contínuo, com dor e solução em painéis de cores distintas e tipografia ajustada para leitura. As âncoras posicionam cada quadro abaixo do cabeçalho; no notebook, os quadros são conferidos em 1366 × 650 px com zoom de 100%. No celular, as colunas se empilham e a altura cresce naturalmente. `/dores` continua disponível e posiciona a mesma apresentação no primeiro par. Os botões abrem os módulos funcionais do CRM, que exigem login quando internos. O espelho `http://localhost:4173/academico/` mantém o conteúdo dentro da origem do PWA. Para o QR funcionar em outro aparelho, abra pelo IP da máquina na mesma rede; em localhost, a página explica como obter um endereço acessível. O destino continua sendo `/central/`, configurável por `PRESENTATION_CRM_URL`.

## Preparar a apresentação

O Docker precisa das migrações até `012_academic_portal.sql` e do seed: `docker compose run --rm api npm run db:seed`. As 14 pessoas e os três perfis fictícios do seed continuam na base. A apresentação carrega uma cópia das pessoas e processos demonstrativos para um cenário individual do operador, persistido no PostgreSQL.

As ações da apresentação alteram essa cópia e sobrevivem à navegação e ao recarregamento da página. **Restaurar cenário** apaga as simulações do operador e recarrega os registros demonstrativos atuais da base. Não desfaz alterações feitas diretamente nos módulos institucionais, não modifica senhas e não apaga os cenários dos demais operadores.

## Roteiro de uso

### Três cenários nas próprias telas de trabalho

1. **Atendimento:** abra `/central/` no celular e envie uma dúvida de teste. Na equipe, em `/central-equipe`, abra o protocolo, confira pergunta, responsável e status, registre a resposta e conclua. O resumo “Resposta atual” fica no próprio atendimento. No celular, abra o link privado do comprovante e confira a resposta. Não é necessário abrir outra área para concluir o cenário.
2. **Aviso:** em `/avisos`, abra ou prepare a campanha, escolha público/unidade/curso, carregue os destinatários e revise o público final. Enfileire um teste para um endereço autorizado. O resultado por endereço e a situação do teste ficam no registro desse aviso. Após aprovação, “Público confirmado deste aviso” conserva os destinatários aprovados, inclusive quando a campanha é reaberta. No modo de teste, nenhum e-mail é enviado externamente.
3. **Termômetro:** em `/orientacao`, selecione unidade, período e categoria; clique no assunto ou em “Abrir fila”. A fila mantém os filtros e cada dúvida conserva seu protocolo individual. Abra o atendimento, revise sua resposta e, se necessário, crie uma orientação e um aviso. Conclua a conferência na fila e na campanha, usando as abas públicas do Guia/Mural para mostrar o resultado ao estudante.

No computador e no celular, use o menu superior (ou “Abrir navegação”) para esses módulos. A área de Histórico foi retirada da interface. `/historico` redireciona para `/processos`; quando existe `registro`, o identificador é encaminhado como `processo`. Os atalhos antigos `#audit` e `#historico` levam a Processos. A antiga aba `/demonstracao?aba=historico` redireciona para a aba Processos. Os dados de auditoria e as alterações de cada registro continuam armazenados no banco.

### Recursos adicionais da apresentação

1. Em **Campanhas e cartões**, edite título, ocasião, mensagem, assinatura e cor do cartão. Use `{{primeiro_nome}}` para personalizar a prévia. Filtre vínculo, curso e período; selecione o público autorizado e crie um rascunho.
2. Como administrador, aprove a campanha. Clique em **Simular envio**: o primeiro destinatário elegível recebe uma falha temporária fictícia; os demais recebem entrega fictícia. **Tentar novamente** demonstra recuperação da falha. Repetir o envio preserva a mensagem única por campanha/pessoa. Não existem chamadas a serviços de e-mail ou WhatsApp.
3. Em **Recorrências**, escolha a data da demonstração, habilite aniversário/tempo de vínculo/data comemorativa e gere as ocorrências. Cada pessoa/regra/data gera no máximo uma ocorrência. Revise os rascunhos em Campanhas. A data controlada não muda o relógio da máquina nem os agendamentos institucionais. Em anos não bissextos, aniversários de 29 de fevereiro são demonstrados em 28 de fevereiro. Datas anteriores e posteriores podem ser apresentadas manualmente.
4. Em **Processos**, altere etapa, responsável e motivo. A linha do tempo do cenário conserva as mudanças e o autor. As informações do processo aparecem no próprio registro.
5. Escolha uma pessoa e clique em **Abrir visão do aluno**. Consulte orientações e comunicados, registre uma dúvida e observe o protocolo. **Voltar à equipe** permite responder e concluir o atendimento. Retorne à mesma pessoa para consultar a resposta. Trocar a pessoa mostra somente seus próprios atendimentos, pedidos e pesquisas.
6. Na equipe, em **Atendimento e canal**, edite/publice orientações e crie comunicados por público e validade. Publicação de comunicados exige administrador. Rascunhos e comunicados destinados a outro tipo de vínculo ficam fora da visão do aluno.
7. Em **Jornada e egressos**, acrescente etapas e vínculos com os campos correspondentes: interesse no pré-ingresso, período no vínculo ativo e conclusão na saída. É possível manter vínculos atuais ao acrescentar pós-graduação. Convide um egresso com contato pessoal e consentimento para a pesquisa fictícia. Abra sua visão de aluno, responda e retorne à equipe para conferir a resposta preservada. O convite expira em 30 dias simulados e aceita uma resposta.
8. Na visão do aluno, registre um pedido de divulgação e um feedback sobre ação/evento. Em **Divulgação e feedback**, a equipe registra decisão e justificativa; aprovação cria um comunicado no cenário. Feedback marcado como anônimo não grava a pessoa selecionada. A conta do operador continua identificada como dona do cenário técnico: a simulação não oferece anonimato perante a administração do banco.
9. Em **TV do campus**, apresente somente comunicados válidos, de público geral e autorizados para TV. A rotação muda a cada sete segundos; há controles de próximo aviso e tela cheia. Conteúdo de público restrito não entra na TV, mesmo se a opção de TV tiver sido marcada.
10. Confirme **Restaurar cenário** para recomeçar o roteiro. Mostre que pessoas, senhas e dados institucionais permanecem preservados.

## Limites intencionais

Envios, falhas, entregas, convites e respostas da apresentação são fictícios e separados das campanhas institucionais. Não representam integração externa ou confirmação de entrega real. Os modelos de cartão usam a marca UPE disponível e conteúdo editável; não há importação de fotografias, editor livre de artes ou integração com uma TV física.

A troca equipe/aluno é uma simulação autorizada para contas de administrador ou responsável, sem conceder papéis da equipe a alunos reais. Contas de Consulta não operam o cenário. Os registros de auditoria permanecem no banco; a apresentação usa as informações no contexto de cada registro.

## Verificação

Na retirada da área de Histórico, em 08/12/2026, passaram a tipagem, os 69 testes unitários, dez testes de navegação/menu/redirecionamento e seis cenários com Docker: os três da apresentação e os fluxos de Central, avisos e Portal. A conferência inclui computador e celular, link privado do estudante, resumo do atendimento, envio de teste dentro do aviso, fila filtrada do Termômetro e compatibilidade com os endereços antigos. A alteração de interface não remove tabelas nem registros de auditoria.

Os testes de API cobrem geração idempotente, aprovação, mensagens, nova tentativa, data inválida, aniversário em ano não bissexto, isolamento por operador, respostas por pessoa, anonimato demonstrativo, restauração e preservação dos cadastros. `npm run test:stack` executa os seis cenários institucionais e, depois do seed, três cenários completos da apresentação, incluindo acessibilidade e larguras de 375, 800 e 1440 pixels.

Validação concluída: `npm test` aprovado com 47 testes de API, tipos, 69 unitários, 36 cenários de navegador, verificação de sintaxe e QA legado. Os seis cenários institucionais e os três cenários da apresentação também passaram no Docker descartável. A migração 008 foi aplicada no Docker principal com backup em `test-results/backups/pre-deploy-1796180017325.sql`. As contagens anteriores foram preservadas: 12 pessoas, cinco usuários, cinco processos, uma campanha, dois eventos, dois atendimentos, um comunicado e 12 registros do histórico de pessoas.

No ambiente principal, foram conferidos o acesso pelo Início, as sete abas em três larguras e as informações dos registros, sem exceções do navegador. Captura da instalação atual: `test-results/apresentacao-principal-desktop.png`.
