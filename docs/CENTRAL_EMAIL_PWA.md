# Avisos por e-mail e Central de Dúvidas

Entrega de 07/12/2026 sobre o projeto existente. Os contatos continuam usando `relationship_type`, `journey_stage`, curso/setor, período e os dois e-mails. Vínculos adicionais vêm de `person_relationships`, com unidade e situação atual/histórica. Os papéis administrativos existentes e a autorização por unidade são preservados. Os módulos e rotas anteriores continuam disponíveis.

## Acessos

- `/avisos`: avisos usando as campanhas existentes, com públicos combináveis, unidades, curso, período, seleção individual, prévia, rascunho, teste e confirmação do público final.
- `/central/`: Central pública, sem login administrativo; oferece formulário e canal por e-mail quando o endereço institucional estiver configurado.
- `/central-equipe`: fila, atribuição de responsável, respostas, histórico de e-mail, categorias e compartilhamento por QR PNG. O administrador configura e-mail, origem pública e unidades publicadas.
- `/central/acompanhar#...`: link privado de acompanhamento; o segredo fica no fragmento e é enviado à API por POST. A API armazena o hash do segredo, não o inclui na listagem da equipe e marca respostas públicas como não armazenáveis em cache.

As dúvidas são inseridas na tabela `tickets`, com protocolo e histórico em `ticket_messages`. A fila antiga de Atendimento também as consulta conforme a unidade; respostas por essa tela alimentam o histórico e a fila de e-mail. Processos, ficha de contato, importação e módulos de apresentação permanecem preservados.

## Avisos e entrega

“Somente estudantes”, docentes, servidores técnicos administrativos e egressos usam os vínculos registrados. Combinar públicos equivale à união dos vínculos que atendem aos filtros. Campus/unidade, curso e período são verificados no mesmo vínculo; não há cadastro de turmas na base. Uma pessoa com vários vínculos é avaliada uma vez, e endereços iguais são deduplicados. A prévia informa ausências de endereço, endereços inválidos, falta de consentimento e duplicados.

Cada mensagem tem um destinatário individual, sem CC/CCO. O administrador confirma um resumo do público; se os contatos/vínculos mudarem antes da aprovação, a revisão precisa ser refeita. Campanhas clássicas continuam na caixa de saída interna; os novos avisos acrescentam os jobs de envio e seu histórico na mesma base.

`mail_queue` e `mail_events` guardam resultado e tentativas. Em `MAIL_MODE=test`, o worker registra processamento de teste e não abre conexão SMTP. Em SMTP, registra aceitação pelo servidor, que não equivale a entrega final ou leitura. Falhas SMTP 4xx permitem retentativas; 5xx são definitivas. Uma interrupção com resultado incerto bloqueia reenvio automático: SMTP genérico não garante envio externo exatamente uma vez. A equipe deve verificar o provedor antes de criar outro envio. A fila e os jobs existentes continuam usando reservas e tokens.

O adaptador usa [Nodemailer SMTP](https://nodemailer.com/smtp) com TLS e credenciais no servidor. A classificação usa os [códigos de resposta documentados](https://nodemailer.com/errors). Não há integração de confirmação de entrega por webhook nesta versão.

## Configuração institucional

O padrão seguro do Compose é `MAIL_MODE=test`. Para habilitar entrega externa, preencher no ambiente do servidor e reiniciar API e worker:

| Variável | Finalidade |
|---|---|
| `MAIL_MODE=smtp` | Habilita o adaptador externo |
| `MAIL_FROM` | Endereço institucional do remetente |
| `SMTP_HOST`, `SMTP_PORT` | Servidor e porta institucional |
| `SMTP_USER`, `SMTP_PASSWORD` | Credenciais somente no servidor |
| `SMTP_SECURE=true` | TLS direto, normalmente na porta 465; em `false`, o adaptador exige STARTTLS |
| `PUBLIC_BASE_URL` | Origem pública HTTPS do sistema, sem `/central` ao final |
| `CENTRAL_EMAIL` | Caixa institucional para o botão “Enviar por e-mail” |

O administrador também pode definir endereço da Central, URL pública e unidades publicadas em `/central-equipe`. Não colocar credenciais SMTP no frontend. Configuração incompleta aparece na tela; habilitar SMTP sem URL pública HTTPS impede registrar um protocolo cujo link de acompanhamento ficaria quebrado.

O endereço da caixa de entrada permanece visível para copiar. O botão abre `mailto:` com assunto preenchido. Não existe integração IMAP/caixa de entrada anterior no projeto: mensagens recebidas por esse caminho ficam na caixa institucional e não são importadas automaticamente. As dúvidas do formulário entram diretamente no CRM.

## QR e PWA

O QR usa a URL pública configurada e pode incluir a unidade publicada no formulário. Sem HTTPS configurado, a tela identifica o QR como prévia local: localhost não aponta para o computador da apresentação quando aberto em outro aparelho. A publicação efetiva exige domínio, HTTPS e acesso ao servidor pela rede.

O manifesto reutilizado `central.webmanifest` identifica o aplicativo como **UPE Conecta**, usa ícones com o nome Conecta, conserva o identificador da instalação anterior e amplia o escopo para `/`. O ícone abre `/inicio`, a landing original do CRM, mesmo com sessão ativa. “Entrar no CRM” abre o login ou o painel conforme a sessão. O login possui um link direto de retorno à entrada. O novo `conecta-sw.js` cobre o CRM completo e a Central; após ativá-lo, a aplicação retira o registro antigo de escopo `/central/` e seus caches. Somente o HTML estático genérico e arquivos estáticos são guardados; APIs, mensagens, protocolos e URLs privadas de acompanhamento nunca entram nas chaves do cache. A apresentação tem um HTML público separado no cache quando acessada pelo espelho `/academico/`. Navegações online atualizam o shell, evitando manter uma interface antiga offline. Não há fila de alterações offline: a interface informa a falta de conexão e mutações falham sem confirmação de sucesso. A instalação Android é oferecida quando o navegador disponibiliza o evento; no iOS, há instrução de Compartilhar / Adicionar à Tela de Início no Safari. O navegador continua utilizável sem instalação. Em celulares, instalação e service worker precisam de uma origem HTTPS confiável; HTTP de rede local permite demonstrar as páginas, mas não substitui essa validação. Veja o relatório [landings e PWA](LANDINGS_E_PWA.md).

Sem internet, o formulário conserva os campos na memória da página, informa a necessidade de conexão e bloqueia o envio. Não cria protocolo local nem fila offline de dados pessoais. O protocolo só aparece após confirmação do servidor. A submissão tem identificador para evitar duplicação em reenvio da mesma solicitação. Há validação no servidor, campo antispam e limites de requisições por origem.

## Verificação e limites

Os testes de API cobrem protocolo/link privado, repetição idempotente, resposta da equipe, categorias, spam, acesso por unidade, combinação de vínculos, deduplicação, confirmação de público e falha transitória de teste. O ensaio de navegador cobre a Central sem login em 375 pixels, preservação do formulário offline, protocolo e acompanhamento, atribuição/resposta pela equipe, download do QR PNG, ausência de APIs/links privados no cache e programação de aviso com resultado no modo de teste.

Foram verificados fluxos por navegador e testes locais; envio SMTP externo, leitura física do QR por câmera e instalação em aparelhos reais dependem da configuração institucional e de homologação nesses dispositivos. A prévia de avisos mostra até 50 endereços; a materialização permite até 5.000 por campanha, e a consulta de candidatos admite até 10.000 pessoas. A fila da Central e os painéis de resultados exibem até 500 registros por consulta.

Resultado desta entrega: `npm test` aprovado com 51 testes de API, tipos e 69 testes unitários, 36 cenários de navegador e todos os QA legados. Os dois cenários novos contra Docker passaram em modo de teste. A instalação principal também foi conferida sem submissão de mensagens de exemplo: Central pública em tela pequena, formulário offline preservado, fila, avisos e módulos anteriores. A migração 010 foi aplicada com backup em `test-results/backups/pre-deploy-1796665749951.sql`, preservando as contagens anteriores do banco. O modo publicado continua sendo `test`.
