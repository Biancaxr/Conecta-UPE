import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 5179);

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Execução sequencial: esta máquina tem 8 GB e também mantém o Docker em execução.
  workers: 1,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  outputDir: '../../test-results/web-e2e',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    // Mesmo navegador dos testes do app atual (qa*.mjs): o Chrome instalado na máquina.
    channel: 'chrome',
    locale: 'pt-BR',
    trace: 'retain-on-failure',
  },
  // O stack já compila e serve o frontend; não inicia um segundo Vite nesse cenário.
  webServer: process.env.E2E_STACK_URL ? undefined : {
    // Testa o build de produção (mais rápido e igual ao que vai para o Docker).
    command: `npx vite build && npx vite preview --port ${port} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${port}/novo/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
