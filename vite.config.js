import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const raiz = import.meta.dirname;

// Páginas del sitio: nombre de la entrada → archivo HTML. La dirección de cada una sale
// de su carpeta: como-trabajamos/index.html se ve en /como-trabajamos/.
const PAGINAS = {
  inicio: 'index.html',
  'como-trabajamos': 'como-trabajamos/index.html',
  'que-automatizamos': 'que-automatizamos/index.html',
  contacto: 'contacto/index.html',
  privacidad: 'politica-de-privacidad.html',
  'no-encontrada': '404.html',
};

// Las que van al mapa del sitio para buscadores (la 404 no)
const EN_EL_MAPA = ['/', '/como-trabajamos/', '/que-automatizamos/', '/contacto/', '/politica-de-privacidad.html'];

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
    name: 'nyxum:precargar-fuentes',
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

// Partes que se repiten en todas las páginas (navegación, cierre, footer): se escriben
// una sola vez en src/parciales/ y cada página las pide con un comentario:
//   <!-- parcial: nav -->
// Los links que apuntan a la página en la que estás quedan marcados con
// aria-current="page" (la navegación los resalta).
const PARCIALES = resolve(raiz, 'src/parciales');

function parciales() {
  const leer = (nombre) => readFileSync(resolve(PARCIALES, `${nombre}.html`), 'utf8').trim();
  const archivos = () => readdirSync(PARCIALES).map((archivo) => resolve(PARCIALES, archivo));

  return {
    name: 'nyxum:parciales',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { path }) {
        // "/como-trabajamos/index.html" → "/como-trabajamos/"
        const actual = path.replace(/index\.html$/, '');
        return html.replace(/<!-- parcial: ([\w-]+) -->/g, (_, nombre) =>
          leer(nombre).replaceAll(`href="${actual}"`, `href="${actual}" aria-current="page"`),
        );
      },
    },
    // `npm run go-live` (build --watch) rearma el sitio si cambia un parcial
    buildStart() {
      archivos().forEach((archivo) => this.addWatchFile(archivo));
    },
    // `npm run dev`: recarga la página si cambia un parcial
    configureServer(server) {
      server.watcher.add(PARCIALES);
      server.watcher.on('change', (archivo) => {
        if (resolve(archivo).startsWith(PARCIALES)) server.ws.send({ type: 'full-reload' });
      });
    },
  };
}

// Llegada desde otra página del sitio: la clase "llegada-interna" tiene que estar puesta
// ANTES del primer cuadro (si no, la navegación repite su entrada y el contenido aparece
// quieto un instante antes de entrar). Por eso va como un script mínimo dentro del <head>,
// que corre antes de dibujar nada, en vez de en comun.js (que corre después).
// La CSP no deja correr scripts escritos en el HTML salvo que se autorice cada uno por su
// huella (sha256): el build la calcula y frena si netlify.toml no la tiene.
const LLEGADA = readFileSync(resolve(raiz, 'src/llegada-interna.js'), 'utf8').trim();
const HUELLA_LLEGADA = `'sha256-${createHash('sha256').update(LLEGADA).digest('base64')}'`;

function marcarLlegada() {
  return {
    name: 'nyxum:marcar-llegada',
    buildStart() {
      if (!netlify.includes(HUELLA_LLEGADA)) {
        this.error(
          `La huella del script de llegada cambió. En netlify.toml, en script-src de la Content-Security-Policy, poné ${HUELLA_LLEGADA}`,
        );
      }
    },
    transformIndexHtml: {
      order: 'pre',
      handler: () => [{ tag: 'script', children: LLEGADA, injectTo: 'head-prepend' }],
    },
  };
}

// Dirección pública del sitio, para las etiquetas que la necesitan completa (canonical,
// Open Graph, mapa del sitio). En Netlify sale de la variable URL, que es la dirección
// principal del sitio (el dominio propio, cuando se configure); en local, la del preview.
const SITIO = (process.env.URL || 'http://localhost:4173').replace(/\/$/, '');

function completarDireccion() {
  return {
    name: 'nyxum:direccion-del-sitio',
    // "pre": antes de que Vite procese las URLs del HTML (si no, intenta resolver __SITIO__ como archivo)
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('__SITIO__', SITIO) },
  };
}

// robots.txt y sitemap.xml: los dos necesitan la dirección completa del sitio
function paraBuscadores() {
  return {
    name: 'nyxum:para-buscadores',
    apply: 'build',
    generateBundle() {
      const urls = EN_EL_MAPA.map((ruta) => `  <url><loc>${SITIO}${ruta}</loc></url>`).join('\n');
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${SITIO}/sitemap.xml\n`,
      });
    },
  };
}

export default defineConfig({
  plugins: [marcarLlegada(), parciales(), completarDireccion(), precargarFuentes(), paraBuscadores()],
  preview: {
    headers: csp ? { 'Content-Security-Policy': csp } : {},
  },
  build: {
    rolldownOptions: {
      input: Object.fromEntries(Object.entries(PAGINAS).map(([nombre, archivo]) => [nombre, resolve(raiz, archivo)])),
    },
  },
});
