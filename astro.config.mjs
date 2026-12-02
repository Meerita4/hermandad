import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Páginas que no deben aparecer en Google
const EXCLUIDAS = ['/admin', '/contacto', '/nosotros', '/estatutos', '/404'];

export default defineConfig({
  site: 'https://www.hermandaddesantaangela.com',
  output: 'static',
  trailingSlash: 'never',
  integrations: [
    sitemap({
      filter: (pagina) => {
        const ruta = new URL(pagina).pathname.replace(/\/$/, '') || '/';
        return !EXCLUIDAS.some((e) => ruta === e || ruta.startsWith(`${e}/`));
      },
    }),
  ],
  devToolbar: {
    enabled: false,
  },
});
