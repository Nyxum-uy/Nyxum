import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const raiz = import.meta.dirname;

// `npm run preview` manda la misma CSP que Netlify, así las pruebas detectan cualquier
// violación (por ejemplo un style="" en el HTML) como error de consola.
// Se saca upgrade-insecure-requests porque el preview corre en http://localhost.
const netlify = readFileSync(resolve(raiz, 'netlify.toml'), 'utf8');
const csp = netlify
  .match(/Content-Security-Policy = "([^"]+)"/)?.[1]
  .replace(/;\s*upgrade-insecure-requests/, '');

// Precarga de las fuentes: llegan antes del primer dibujado y la página no "salta"
// cuando reemplazan a la letra del sistema (CLS) ni se vuelve a dibujar entera.
// Vite les agrega un hash al nombre, por eso se buscan en el bundle final.
const FUENTES_A_PRECARGAR = /(bricolage-grotesque-latin-(700|800)|inter-latin-(400|500))-normal-[\w-]+\.woff2$/;

function precargarFuentes() {
  return {
    name: 'nexus:precargar-fuentes',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        return Object.keys(bundle ?? {})
          .filter((archivo) => FUENTES_A_PRECARGAR.test(archivo))
          .sort()
          .map((archivo) => ({
            tag: 'link',
            attrs: { rel: 'preload', href: `/${archivo}`, as: 'font', type: 'font/woff2', crossorigin: '' },
            injectTo: 'head-prepend',
          }));
      },
    },
  };
}

// Dirección pública del sitio, para las etiquetas que la necesitan completa (canonical,
// Open Graph). En Netlify sale de la variable URL, que es la dirección principal del sitio
// (el dominio propio, cuando se configure); en local, la del preview.
const SITIO = (process.env.URL || 'http://localhost:4173').replace(/\/$/, '');

function completarDireccion() {
  return {
    name: 'nexus:direccion-del-sitio',
    // "pre": antes de que Vite procese las URLs del HTML (si no, intenta resolver __SITIO__ como archivo)
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('__SITIO__', SITIO) },
  };
}

export default defineConfig({
  plugins: [completarDireccion(), precargarFuentes()],
  preview: {
    headers: csp ? { 'Content-Security-Policy': csp } : {},
  },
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
