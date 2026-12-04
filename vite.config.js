import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const raiz = import.meta.dirname;

export default defineConfig({
  build: {
    // Sitio de varias páginas: el one-page y la política de privacidad.
    rolldownOptions: {
      input: {
        inicio: resolve(raiz, 'index.html'),
        privacidad: resolve(raiz, 'politica-de-privacidad.html'),
      },
    },
  },
});
