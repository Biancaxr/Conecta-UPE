# Apresentação independente do UPE Conecta

Este é o site da apresentação acadêmica, separado do CRM: possui HTML, entrada React, estilos, build e servidor próprios. Não usa autenticação, rotas, API ou banco do CRM para renderizar o conteúdo. Os links de demonstração abrem o CRM em outro endereço.

- Site: `http://localhost:4180/`
- Dores e soluções: `http://localhost:4180/dores`
- CRM: `http://localhost:4173/`

Na raiz do repositório, execute `npm run dev:presentation` para desenvolvimento na porta 5180 ou `npm run build:presentation` para gerar `presentation/dist`. A ferramenta de build usa as dependências já instaladas no monorepo; o resultado é um site estático independente.

No Docker: `docker compose up -d --build --no-deps presentation`. Esse serviço não depende da API, do banco ou do serviço web do CRM. O mesmo `dist` pode ser hospedado separadamente em qualquer servidor estático com fallback para `index.html`.

`PRESENTATION_CRM_URL` no build Docker (ou `VITE_CRM_URL` no build local) define o endereço completo do sistema. Sem configuração, os links usam o mesmo hostname do site, na porta 4173, permitindo a demonstração na rede local. `PRESENTATION_PORT` altera a porta do site. Para outro domínio/HTTPS, configure explicitamente o endereço do CRM.

Os endereços antigos `/apresentacao` e `/apresentacao/dores` no CRM são apenas redirecionamentos para este site. `VITE_PRESENTATION_URL` permite indicar outro endereço no build do CRM.

Validação: `npx playwright test --config presentation/playwright.config.ts`. O conteúdo deve abrir mesmo com todos os pedidos à API bloqueados; o QR e as ações devem apontar para o CRM, e a navegação da apresentação permanece neste site.

O conteúdo fica inteiramente aberto em quadros consecutivos. Os testes conferem todos os quadros em uma área de 1366 × 650 px, sem reduzir o zoom, e gravam capturas em `test-results/frames/`. Os mesmos pares e etapas permanecem visíveis no celular.

Quando os serviços `web` e `presentation` estão ativos, `/academico/` no CRM serve um espelho por proxy, com os arquivos estáticos em `/academico/assets/`. O site da porta 4180 continua independente e não precisa desse proxy. O espelho permite navegar pela apresentação dentro da origem coberta pelo PWA.

Revisão visual: fundo azul contínuo, hierarquia tipográfica compacta, painéis de dor e solução com contraste, abertura da marca animada com pular/rever e nomes da equipe apenas no primeiro quadro. A seção separada de créditos foi removida. A validação cobre 15 quadros e a entrada animada, respeitando movimento reduzido.
