import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { adminApi, ADMIN_PORT } from './server/api';

/**
 * The local recipe admin. Dev server only: `npm run admin`.
 * It is never built or deployed; Astro doesn't know this folder exists.
 */
export default defineConfig({
  root: path.resolve(import.meta.dirname),
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'recipe-admin-api',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use(adminApi());
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    port: ADMIN_PORT,
    strictPort: true,
    open: process.env.CI || process.env.ADMIN_NO_OPEN ? false : '/',
    fs: { allow: [path.resolve(import.meta.dirname, '..')] },
  },
  build: {
    // Guard: refuse to produce a production bundle of the admin.
    rollupOptions: {
      input: {},
      plugins: [
        {
          name: 'no-admin-build',
          buildStart() {
            throw new Error('The recipe admin is local-only and must not be built. Use `npm run admin`.');
          },
        },
      ],
    },
  },
});
