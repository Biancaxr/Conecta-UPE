/// <reference types="vitest/config" />
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Durante a convivência com o app atual, o app novo é publicado em /novo/.
// Na virada final (Fase 6), WEB_BASE passa a ser '/'.
const base = process.env.WEB_BASE ?? '/novo/';
// Sem API_TARGET, /api responde 404 e o app atual entra no modo demonstração (como preview.mjs).
const apiTarget = process.env.API_TARGET;
const legacyRoot = path.resolve(import.meta.dirname, '../../dist');

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/**
 * No desenvolvimento e no vite preview, serve o app atual (dist/) na raiz do mesmo servidor.
 * Assim os dois apps ficam na mesma origem e compartilham o localStorage, como no nginx.
 */
function legacyApp(): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = (req.url ?? '/').split('?')[0]!;
    if (url.startsWith('/api/')) {
      if (apiTarget) return next();
      res.statusCode = 404;
      return res.end('Não encontrado');
    }
    if (url.startsWith(base)) return next();
    const file = path.resolve(legacyRoot, '.' + decodeURIComponent(url === '/' ? '/index.html' : url));
    if (!file.startsWith(legacyRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
    res.setHeader('Content-Type', contentTypes[path.extname(file)] ?? 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  };
  return {
    name: 'conecta-legacy-app',
    // Também no vite preview, usado pelos testes de ponta a ponta sobre o build de produção.
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}

export default defineConfig({
  base,
  plugins: [legacyApp(), react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  // Pré-processa as dependências de todas as telas (inclusive as carregadas sob demanda)
  // para o Vite não recarregar a página ao descobrir uma dependência nova.
  optimizeDeps: { entries: ['index.html', 'src/**/*.tsx'] },
  build: {
    manifest: "asset-manifest.json",
    rolldownOptions: {
      output: {
        // Bibliotecas em arquivos próprios: mudam pouco e ficam em cache entre versões do app.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'router', test: /node_modules[\\/](react-router|@remix-run)[\\/]/ },
            { name: 'motion', test: /node_modules[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]/ },
            { name: 'data', test: /node_modules[\\/](zod|@tanstack)[\\/]/ },
            { name: 'ui', test: /node_modules[\\/](radix-ui|@radix-ui|@floating-ui|cmdk|sonner|lucide-react|tailwind-merge|clsx|class-variance-authority)[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    // Com a API rodando: API_TARGET=http://127.0.0.1:3000 npm run dev:web
    proxy: apiTarget ? { '/api': { target: apiTarget, rewrite: (p) => process.env.API_KEEP_PREFIX==='1'?p:p.replace(/^\/api/, '') } } : undefined,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
});
