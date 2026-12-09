# Plano de migração do frontend para React

**Atualização de 01/12/2026:** o Docker publica somente React na raiz (`WEB_BASE=/`), com redirecionamento de `/novo/*` e hashes antigos. A [evolução institucional](EVOLUCAO_INSTITUCIONAL.md) substituiu a lateral por navegação superior e implementou Início/Radar, Indicadores, Ajustes, Jornadas, Automações por evento, Oportunidades, Segmentos, Extensão e contexto da pessoa. Histórico geral e os itens explicitados no backlog permanecem pendentes. O legado continua no desenvolvimento/testes. As descrições de convivência abaixo registram as fases anteriores.

Este documento define como o frontend do UPE Conecta sai de HTML/CSS/JS puros (`dist/`) para React com shadcn/ui, Motion e blocos do Magic UI, sem interromper o uso da demonstração e alinhado às fases do [piloto institucional](PILOTO_INSTITUCIONAL.md).

## Ponto de partida

| Aspecto | Hoje |
| --- | --- |
| Código | `dist/` é a fonte: 5 scripts globais (`auth`, `app`, `calendar`, `experience`, `profiles`) e 7 folhas de estilo em cascata. |
| Renderização | Template strings + `innerHTML`. `experience.js` e `profiles.js` sobrescrevem `render` e `openModal` de `app.js` (monkey-patching), o que impede extrair componentes aos poucos. |
| Rotas | Hash: `#dashboard`, `#people`, `#calendar`, `#journey`, `#campaigns`, `#automation`, `#tasks`, `#knowledge`, `#notices`, `#reports`, `#audit`, `#settings`, `#team`. |
| Dados | Um único objeto em `localStorage['upe-conecta-v1']` com `schema: 1`. Coleções: `people`, `tasks`, `campaigns`, `automations`, `templateOverrides`, `tickets`, `notices`, `calendarEvents`, `teamUsers`, `audit`, `settings`, `currentTeamUserId`. **Se `schema` for diferente de 1, `app.js` recria os dados de exemplo e apaga o que existe.** |
| API | Somente `/v1/auth/login`, `/v1/auth/logout`, `/v1/auth/me` e `/v1/system/status`. Os módulos de negócio ainda não têm endpoints. |
| Deploy | `docker/web.Dockerfile` copia `dist/` para o nginx, que faz proxy de `/api/` e fallback para `index.html`. |
| Testes | `qa*.mjs` (Playwright) acoplados a seletores CSS (`.future-hero`, `nav a[href="#people"]`, `input[name="name"]`). |

## Decisões

1. **Convivência, não reescrita de uma vez.** O app novo fica em `apps/web` e é publicado em `/novo/` enquanto o legado continua em `/`. Módulos ainda não migrados aparecem no menu do app novo como links para o legado. Na virada final, o app novo assume `/` e o legado sai.
2. **Mesma origem, mesmos dados.** Como os dois apps rodam na mesma origem, o app novo lê e grava o mesmo `upe-conecta-v1`, mantendo `schema: 1` e o formato das coleções. Nenhum dado é migrado ou perdido durante a transição.
3. **Camada de repositório desde o primeiro dia.** As telas nunca acessam `localStorage` diretamente. Cada coleção tem uma interface (`PeopleRepository`, `TasksRepository`…) com duas implementações: `local` (agora) e `api` (quando o endpoint existir no piloto). Trocar de uma para a outra não altera nenhuma tela.
4. **shadcn/ui como base**, por ser copiado para o projeto (sem dependência travada) e por compartilhar Tailwind + Motion com Magic UI e Aceternity.
5. **Rotas com caminho, não hash.** O nginx já tem `try_files … /index.html`. Os hashes antigos (`/#people`) redirecionam para as rotas novas (`/comunidade`) para não quebrar favoritos.

## Stack

| Camada | Escolha |
| --- | --- |
| Build | Vite + React 19 + TypeScript (strict) |
| Estilo | Tailwind CSS v4 com tokens em CSS variables |
| Componentes | shadcn/ui (Radix), ícones `lucide-react` |
| Movimento | `motion` (`motion/react`), sempre com `useReducedMotion` |
| Efeitos | Magic UI via registry do shadcn: Bento Grid, Number Ticker, Dot/Grid Pattern, Border Beam |
| Rotas | React Router (modo data) |
| Dados | TanStack Query sobre os repositórios; zod para validar o que vem do `localStorage` e da API |
| Tabelas | TanStack Table (`Data Table` do shadcn) |
| Formulários | react-hook-form + zod (`Form` do shadcn) |
| Datas | date-fns com locale `pt-BR`; `Calendar` (react-day-picker) |
| Feedback | Sonner (toasts), `Command` (cmdk) para a central de comandos |
| Testes | Vitest + Testing Library (unidade), Playwright + axe-core (ponta a ponta e acessibilidade) |

## Estrutura

```
apps/web/
  index.html
  vite.config.ts            # base '/novo/' durante a convivência; proxy /api -> localhost:3000
  src/
    main.tsx
    app/                    # router, providers (Query, Theme, Toaster), layout raiz
    components/ui/          # gerados pelo shadcn (não editar à mão sem motivo)
    components/magic/       # blocos Magic UI
    components/shell/       # Sidebar, Topbar, CommandMenu, ProfileSheet
    features/
      auth/  people/  team/  tasks/  tickets/  notices/
      calendar/  journey/  campaigns/  automation/
      dashboard/  reports/  audit/  settings/
        (cada uma: routes.tsx, components/, schema.ts, queries.ts)
    data/
      storage.ts            # leitura/gravação do upe-conecta-v1, validação, evento 'storage'
      repositories/         # interfaces + implementações local/ e api/
    domain/                 # regras puras portadas do legado: sinais, recipients, overdue, ics, csv
    styles/globals.css      # tokens e tema
  tests/
```

## Tokens de design (base de tudo)

Definidos uma vez em `globals.css` e mapeados para o tema do shadcn:

- **Cores:** `--primary` `#143980`, `--sidebar` `#12284b`, `--destructive` `#ee212e`, `--success` `#13977c`, superfícies a partir de `#f5f7fb`. `--muted-foreground` escurecido até atingir 4,5:1 sobre o fundo.
- **Tipografia:** DM Sans (texto) e Manrope (títulos), 3 pesos cada, carregadas com `<link rel="preload">`. Escala 12 / 14 / 16 / 18 / 24 / 30 / 36; corpo 14px; nada abaixo de 12px.
- **Raio:** `--radius` 10px e derivados (`sm`, `md`, `lg`, `xl`). Substitui os 15 valores atuais.
- **Sombra:** 3 níveis (`sm`, `md`, `lg`). Substitui as 48 sombras atuais.
- **Movimento:** durações 150 / 200 / 300ms e uma curva padrão; mola para o painel lateral.

## Fases

Tamanho estimado: P (até 3 dias), M (1 semana), G (2 semanas), considerando uma pessoa.

### Fase 0 — Fundação (M)

- Criar `apps/web` no workspace, Tailwind, `shadcn init`, aliases e lint.
- Tokens de design e tema; página de referência interna com os componentes base.
- `data/storage.ts` com validação zod do `upe-conecta-v1`. Gravar sem alterar campos desconhecidos e recarregar ao receber o evento `storage` (o legado pode gravar ao mesmo tempo em outra aba).
- Portar para `domain/` as funções puras do legado (sinais de cuidado, atrasos, destinatários, CSV, `.ics`) com testes Vitest comparando a saída com a do legado.
- `web.Dockerfile` em dois estágios: build do Vite e cópia do legado + `apps/web/dist` para `/novo/`.
- `npm run dev:web` com proxy para a API.

**Aceite:** `/novo/` abre no Docker e no dev; os testes de domínio passam; ler e gravar pelo app novo não altera nenhum dado que o legado não esperava.

**Situação (01/12/2026): concluída.**

- `npm run dev:web` abre `http://localhost:5173/` (app atual) e `http://localhost:5173/novo/` (app novo) na mesma origem, compartilhando o `localStorage`. Sem `API_TARGET`, `/api` responde 404 e o app atual entra no modo demonstração; com `API_TARGET=http://127.0.0.1:3000`, as chamadas vão para a API.
- `src/domain` tem as regras de destinatários, filtro da Comunidade, prazos vencidos, sinais de cuidado, calendário, CSV e `.ics`. `tests/equivalence.test.ts` carrega o app atual (`dist/*.js`) num DOM simulado e compara a saída das duas versões com os dados de exemplo e com casos de borda. Esse teste já encontrou uma diferença no escape de `;` no `.ics`, que foi corrigida.
- `src/data` valida o armazenamento com zod sem acrescentar nem remover campos, relê antes de gravar, recusa gravar sobre dados inválidos e expõe os repositórios por coleção. `tests/storage.test.ts` confirma que o app atual abre os dados gravados pelo novo sem recriá-los.
- `npm test` roda também `test:web` (tipos + Vitest). A imagem `web` do Docker compila o app novo e o publica em `/novo/`; a imagem da API instala só as dependências da API, do worker e do banco.

Pendências levadas para a Fase 1: o pacote JavaScript tem 658 KB (205 KB gzip) porque ainda é um arquivo único, e será dividido por rota; os testes Playwright + axe do app novo entram junto com as telas; os dados de exemplo continuam sendo criados pelo app atual (o novo mostra um aviso quando não há dados) e só serão portados na Fase 6.

### Fase 1 — Login e estrutura (M)

- Login, sessão (`/v1/auth/me`), logout e modo demonstração (404 da API), equivalentes a `auth.js`.
- `Sidebar` do shadcn (gaveta com fundo escurecido no celular, recolhível no desktop), Topbar, breadcrumb, `CommandMenu` (Ctrl+K, Cmd+K e `/`), Toaster.
- Perfil em `Sheet`. Transições de página e indicador do menu ativo com `layoutId`.
- Spotlight ou Dot Pattern no painel institucional do login.

**Aceite:** navegação por teclado completa; zero violações graves no axe; menu correto em 375, 800 e 1440px.

**Situação (01/12/2026): concluída.**

- Sessão com os mesmos estados de `dist/auth.js` (`features/auth`): login, "Ambiente indisponível" com nova tentativa, modo demonstração quando a API responde 404, e logout. A sessão é a mesma do app atual (cookie `HttpOnly`).
- Estrutura (`features/shell`): menu lateral do shadcn (aberto a partir de 1024px, recolhido em ícones entre 768 e 1023px, gaveta com fundo escurecido no celular), topo com breadcrumb, central de comandos (Ctrl+K, Cmd+K e `/`, busca sem diferenciar acentos, pessoas e módulos), painel de perfil em `Sheet`, transição entre páginas e indicador do menu com `layoutId`.
- `features/shell/modules.ts` lista os módulos. Os que ainda não foram migrados abrem o app atual (`/#people` etc.) e são marcados no menu. `/novo/#<módulo>` também leva ao app atual. Migrar um módulo é preencher o `path` dele.
- O Início do app novo é provisório (pendências e atalhos para os módulos). O Início definitivo continua na Fase 5.
- Cada tela é carregada sob demanda e as bibliotecas ficam em arquivos próprios para cache. O JavaScript inicial soma cerca de 260 KB compactados (na Fase 0 eram 205 KB, ainda sem rotas e sem React Query). As telas entram em arquivos de 1 a 4 KB. Se for preciso reduzir mais, as opções são `zod/mini` e `LazyMotion`.
- Testes de ponta a ponta em `apps/web/e2e` (Playwright + axe, sobre o build de produção): 3 larguras, teclado, central de comandos, painel de perfil, login com respostas 200/401/429, API indisponível e endereços antigos. Rodam em `npm test`.

Problemas encontrados pelos testes e corrigidos: o foco ia para o conteúdo ao abrir a página (o primeiro Tab pulava o atalho "Ir para o conteúdo"); a gaveta do celular só fechava no segundo Esc por causa de uma dica invisível do menu (corrigido em `components/ui/sidebar.tsx`); o logout não voltava para o login; o painel de perfil não devolvia o foco; listas e nomes acessíveis inválidos apontados pelo axe; o título da central de comandos ficava na página com a janela fechada (corrigido em `components/ui/command.tsx`).

### Fase 2 — Comunidade e Equipe (G)

Coincide com a Fase 2 do piloto: as mesmas telas depois passam a usar a API.

- Comunidade: `Data Table` com busca, filtros, ordenação, paginação e exportação CSV; cadastro e edição em `Dialog` com validação inline; detalhe da pessoa com histórico; regra do e-mail pessoal obrigatório para Egresso.
- Equipe e perfil: CRUD, papéis, ativação e desativação, com as mesmas restrições do legado.
- Quando os endpoints de pessoas e equipe existirem, trocar o repositório `local` pelo `api`.

**Aceite:** os cenários de `qa.mjs` e `qa-profiles.mjs` referentes a esses módulos, reescritos com seletores por papel e nome, passam contra `/novo/`.

**Situação (01/12/2026): concluída, com a API.**

- `/novo/comunidade`: tabela (TanStack Table) com busca sem acentos, filtros guardados no endereço, ordenação, paginação de 10 em 10 e exportação CSV no mesmo formato do app atual. Cadastro e edição em janela com validação no campo (react-hook-form + zod). Perfil da pessoa em painel lateral com o histórico do vínculo, aberto por `?pessoa=<id>` (a central de comandos usa esse endereço).
- `/novo/equipe`: indicadores, busca e filtros, cadastro, edição, ativação e desativação de responsáveis. Só aparece para administradores, como no app atual.
- `/novo/perfil`: edição do próprio perfil no modo demonstração. Com a API, mostra a conta em modo leitura até existir o endpoint de equipe.
- Regras em `src/domain/community.ts`, `team.ts` e `audit.ts`: validações na mesma ordem e com as mesmas mensagens, e-mail repetido, egresso com e-mail pessoal, histórico e auditoria assinados pelo perfil atual, proteção do próprio administrador, nome atualizado nos processos e eventos atribuídos. `tests/community-team.test.ts` preenche e envia os formulários reais do app atual e compara o resultado (21 casos).
- As gravações passam por `useStateMutation` (`src/data`), o ponto de troca para a API. Elas mexem em mais de uma coleção ao mesmo tempo (pessoa, histórico e auditoria), por isso não usam o repositório por coleção.
- Testes de ponta a ponta em `e2e/community.spec.ts` e `e2e/team.spec.ts`: os cenários de `qa.mjs` (cadastro, persistência, histórico e conteúdo exibido como texto) e de `qa-profiles.mjs` (perfil, iniciais, autoria, cadastro, e-mail repetido, renomear, desativar e acesso restrito), mais validação, filtros, paginação, exportação, axe e três larguras.

Com sessão, as telas usam a API (`features/people/data.ts`, `features/team/data.ts`): busca, ordenação e paginação no servidor, arquivamento, importação CSV, senha temporária e troca obrigatória de senha. Sem API (modo demonstração), continuam sobre o navegador. O botão "Criar processo" do perfil da pessoa volta com a tela de Processos (Fase 3).

Problemas encontrados e corrigidos nesta fase: as caixas informativas do shadcn eram anunciadas como alerta (`role="alert"`; agora só erros usam alerta); as etiquetas suaves de etapa e status ficavam abaixo do contraste mínimo (novos tokens `--success-strong` e `--warning-strong`); as iniciais do avatar eram lidas antes do nome; não havia tela de erro nas rotas (agora `RouteError` mantém o menu e oferece recarregar).

### Fase 3 — Operação (G)

- Processos (etapas, responsável, prazo, prioridade), Atendimento (central de dúvidas e chamados), Canal UPE (comunicados com público).
- Calendário: mês e agenda, filtros por categoria, eventos, exportação `.ics`, datas lidas dos processos e campanhas.

**Aceite:** cenários de `qa-calendar.mjs` e de processos/atendimento passam; a saída `.ics` é igual à do legado para os mesmos dados.

**Situação (01/12/2026): concluída, com a API.**

- Telas `/novo/processos` (quadro por etapa com troca animada), `/novo/atendimento` (orientações pesquisáveis e atendimentos), `/novo/canal` (comunicados por público; com a API, rascunho e publicação) e `/novo/calendario` (grade do mês no computador, lista no celular, agenda do dia, filtro por categoria, eventos e `.ics`).
- Regras em `src/domain/operations.ts`, comparadas com os formulários reais do app atual em `tests/operations.test.ts` (15 casos). O calendário usa a mesma regra (`domain/calendar.ts`) com dados locais ou da API.
- O perfil da pessoa voltou a ter "Criar processo" (abre Processos com a pessoa vinculada).
- Problemas encontrados e corrigidos: o aviso de troca de etapa se perdia porque o card é recriado na outra coluna; durante a transição entre telas, a tela anterior ainda lia o endereço e consumia parâmetros da nova (cada tela agora usa nomes próprios); nomes acessíveis da grade do calendário; Processos e Eventos tinham quase a mesma cor.

### Fase 4 — Relacionamento (M)

- Jornadas (laboratório de regras e modelos), Campanhas (segmentação e prévia de destinatários), Automações (simulação de rascunhos sem duplicidade no mesmo dia).

**Aceite:** cenários de `qa-experience.mjs` passam; a contagem de destinatários bate com o legado.

**Situação (01/12/2026): em andamento.** Campanhas usa a API: CRUD de rascunhos, quatro modelos originais, segmentação e prévia, aprovação/programação pelo administrador, público materializado, cancelamento e caixa de saída interna gerada pelo worker. Campanhas programadas voltaram ao Calendário. A caixa não envia mensagens. Jornadas, Automações e o modo demonstração da nova tela de Campanhas ainda faltam. Modelos e contagem do calendário têm testes; o backend cobre elegibilidade, deduplicação, consentimento e idempotência.

### Fase 5 — Início, Indicadores, Histórico, Ajustes (M)

- Início com sinais de cuidado e modo foco; resumo operacional com `Number Ticker`; "Pulso do campus" em `Bento Grid`; entrada escalonada dos cards e saída animada ao resolver um sinal.
- Indicadores, Histórico (com exportação) e Ajustes (incluindo exportar e importar cópia completa).

**Aceite:** todas as rotas existem no app novo; o menu não aponta mais para o legado.

### Fase 6 — Virada (P)

- App novo passa a `/` (`base: '/'`); redirecionamentos de `/#rota` e `/novo/*`.
- Remover `dist/` legado, `preview.mjs` e os `qa*.mjs` antigos; `npm test` passa a rodar Vitest + Playwright do app novo.
- Atualizar README e `PILOTO_INSTITUCIONAL.md`.

**Aceite:** `docker compose up --build` sobe só o app novo; todos os testes passam; dados de navegadores que usavam o legado aparecem intactos.

## Regras para quem implementar (inclusive IA)

- Componentes base sempre do shadcn/ui; não criar botão, input, select ou modal próprios.
- Cores, raios, sombras e tamanhos de fonte apenas por token; nenhum hex dentro de componente.
- Motion para entrada de páginas e listas, abertura de `Dialog` e `Sheet` e feedback de clique (`whileTap`). Sem animação em tabelas e formulários além disso. Respeitar `prefers-reduced-motion`.
- Magic UI e Aceternity apenas em Login e Início. Nunca em telas de operação.
- Toda tela nova vem com estado de carregamento (Skeleton), estado vazio e estado de erro.
- Textos da interface em português, mantendo os termos atuais (Comunidade, Processos, Canal UPE…).

## Riscos

| Risco | Mitigação |
| --- | --- |
| App novo grava algo que o legado não entende e o legado recria os dados (`schema !== 1`). | Nunca alterar `schema` nem remover campos durante a convivência; teste automatizado que abre o legado após gravações do app novo. |
| Duas abas (legado e novo) gravando o objeto inteiro ao mesmo tempo. | Reler o armazenamento antes de cada gravação e escutar o evento `storage`; aviso na interface de que o legado é somente transição. |
| Comportamentos implícitos do legado se perdem na reescrita. | Portar regras para `domain/` com testes de equivalência antes de construir as telas. |
| Endpoints do piloto mudam o formato dos dados. | Repositórios convertem entre o formato da API e o do domínio; telas dependem só do domínio. |
| Peso do bundle com Motion e efeitos. | Carregar cada feature por rota (`lazy`); Magic UI só nas rotas de Login e Início. |
