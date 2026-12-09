import { defineConfig } from "@playwright/test";
import {fileURLToPath} from 'node:url';
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  reporter: "list",
  outputDir: "../test-results/standalone-presentation",
  use: { baseURL: "http://127.0.0.1:5188", channel: "chrome", locale: "pt-BR" },
  webServer: {
    cwd:fileURLToPath(new URL('.',import.meta.url)),
    command:
      "npx vite build && npx vite preview --host 127.0.0.1 --port 5188",
    url: "http://127.0.0.1:5188",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
