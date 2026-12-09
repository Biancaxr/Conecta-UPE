# UPE Conecta · CRM Acadêmico

Aplicação responsiva criada a partir da entrevista com a equipe de RH e da síntese de dores apresentada. Identidade visual baseada no azul `#143980`, vermelho `#EE212E` e marcas oficiais da Universidade de Pernambuco.

## Executar

Com Node.js instalado, execute `npm run dev` nesta pasta e abra `http://127.0.0.1:4173`. O comando `npm start` também inicia o servidor local. A aplicação é estática e não precisa instalar dependências para funcionar. Para os testes de navegador: `npm ci`, `node qa.mjs` (requer Google Chrome instalado). A verificação de sintaxe é `npm run check`.

## Necessidades atendidas

| Dor identificada | Solução implementada |
| --- | --- |
| Campanhas manuais e esquecimento de datas | Modelos editáveis de aniversários, tempo de casa e pesquisa de egressos; simulação de geração de rascunhos sem duplicidade no mesmo dia. |
| Listas de e-mails manuais e público incorreto | Segmentação por tipo de vínculo, etapa, curso e período; prévia de destinatários e preferência de comunicação. |
| Perda de contato ao encerrar o e-mail institucional | Cadastro com e-mail institucional e pessoal, telefone, nascimento e ingresso; e-mail pessoal obrigatório ao atualizar para Egresso. |
| Mudanças no ciclo de vida | Jornada de pré-ingresso, vínculo ativo, pós-graduação e egresso, com histórico preservado. |
| Dificuldade de acompanhar ex-alunos | Situação profissional, contatos pessoais, campanhas e relatório de trajetória dos egressos. |
| Sobrecarga e dependência de uma pessoa | Processos com contexto, responsável, prazo, prioridade e etapas; modelos de mensagens reutilizáveis. |
| Ausência de rastreabilidade | Histórico de criação e edição de registros e alterações de etapas; exportação do histórico. |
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
