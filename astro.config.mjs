// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://recipes.harris-schneiderman.com',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  integrations: [react(), sitemap()],
  image: { responsiveStyles: true },
  vite: { plugins: [tailwindcss()] },
  devToolbar: { enabled: false },
});
