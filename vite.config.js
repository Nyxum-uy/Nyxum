import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const raiz = import.meta.dirname;

// Carpeta en la que se publica el sitio. En Netlify y en la compu es la raíz ("/"); en
// GitHub Pages es "/Nyxum/" (nyxum-uy.github.io/Nyxum/), y la pone el workflow de
// .github/workflows/github-pages.yml con la variable BASE.
const BASE = `/${(process.env.BASE || '/').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');

// Páginas del sitio: nombre de la entrada → archivo HTML. La dirección de cada una sale
// de su carpeta: como-trabajamos/index.html se ve en /como-trabajamos/.
const PAGINAS = {
  inicio: 'index.html',
  'como-trabajamos': 'como-trabajamos/index.html',
  'que-automatizamos': 'que-automatizamos/index.html',
  'reservas-y-turnos': 'que-automatizamos/reservas-y-turnos/index.html',
  'reportes-automaticos': 'que-automatizamos/reportes-automaticos/index.html',
  'mails-y-mensajes': 'que-automatizamos/mails-y-mensajes/index.html',
  'planillas-y-stock': 'que-automatizamos/planillas-y-stock/index.html',
  nosotros: 'nosotros/index.html',
  contacto: 'contacto/index.html',
  'no-encontrada': '404.html',
  // La agenda de demos: se llega con un link de los mails, no van al mapa del sitio
  revision: 'revision/index.html',
  reunion: 'reunion/index.html',
};

const FUERA_DEL_MAPA = ['no-encontrada', 'revision', 'reunion'];

// Las que van al mapa del sitio para buscadores (todas menos la 404 y la agenda). La dirección sale
// del archivo: "que-automatizamos/index.html" → "/que-automatizamos/".
const EN_EL_MAPA = Object.entries(PAGINAS)
  .filter(([nombre]) => !FUERA_DEL_MAPA.includes(nombre))
  .map(([, archivo]) => ({ ruta: `/${archivo.replace(/index\.html$/, '')}`, archivo }));

// Fecha del último cambio de cada página, para el mapa del sitio (le dice a Google qué
// volver a leer). Sale del último commit que tocó el archivo; si git no está a mano,
// la fecha del archivo.
function ultimoCambio(archivo) {
  try {
    const fecha = execFileSync('git', ['log', '-1', '--format=%cs', '--', archivo], { cwd: raiz, encoding: 'utf8' }).trim();
    if (fecha) return fecha;
  } catch {
    // sin git: sigue abajo
  }
  return statSync(resolve(raiz, archivo)).mtime.toISOString().slice(0, 10);
}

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
            attrs: { rel: 'preload', href: `${BASE}${archivo}`, as: 'font', type: 'font/woff2', crossorigin: '' },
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
// Los saltos de línea se dejan como en Mac y Linux: Git en Windows los cambia al bajar el
// archivo, y con otra huella el build se frenaba solo en las compus con Windows.
const LLEGADA = readFileSync(resolve(raiz, 'src/llegada-interna.js'), 'utf8').replace(/\r\n/g, '\n').trim();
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

// Links entre páginas con la carpeta del sitio adelante. Vite ya se la agrega a los
// scripts, estilos, fuentes e imágenes, pero no a los <a href="/..."> ni al
// <form action="/...">: con BASE "/Nyxum/", "/contacto/" pasa a ser "/Nyxum/contacto/".
// En la raíz ("/") no cambia nada.
function linksConBase() {
  return {
    name: 'nyxum:links-con-base',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        BASE === '/'
          ? html
          : html.replace(/(<(?:a|form)\b[^>]*?\s(?:href|action)=")\/(?!\/)/g, `$1${BASE}`),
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
      const urls = EN_EL_MAPA.map(
        ({ ruta, archivo }) => `  <url><loc>${SITIO}${ruta}</loc><lastmod>${ultimoCambio(archivo)}</lastmod></url>`,
      ).join('\n');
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
  base: BASE,
  plugins: [marcarLlegada(), parciales(), completarDireccion(), linksConBase(), precargarFuentes(), paraBuscadores()],
  preview: {
    headers: csp ? { 'Content-Security-Policy': csp } : {},
  },
  build: {
    rolldownOptions: {
      input: Object.fromEntries(Object.entries(PAGINAS).map(([nombre, archivo]) => [nombre, resolve(raiz, archivo)])),
    },
  },
});
