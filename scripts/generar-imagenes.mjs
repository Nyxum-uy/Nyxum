// Genera las imágenes para compartir y para la pantalla de inicio del celular:
//   public/og-nyxum.jpg          1200 × 630: la vista previa al compartir el link (WhatsApp, redes)
//   public/apple-touch-icon.png  180 × 180: el ícono al guardar el sitio en un iPhone
//   public/logo-nyxum.png        512 × 512: el logo para buscadores (datos estructurados)
//   public/favicon.png           192 × 192: el ícono de la pestaña en PNG (Google no acepta SVG en sus resultados)
//   public/favicon.ico           16, 32 y 48 px: el mismo ícono, para lo que lo busca en la raíz sin mirar el HTML
//   public/correo/*              las de los mails (scripts/imagenes-correo.mjs)
//
// Se arman con HTML y CSS (las mismas fuentes, colores y grano del sitio) y se sacan
// con el Chromium de Playwright. Nada de imágenes de stock.
//
// Uso: npm run imagenes   (necesita `npx playwright install chromium` la primera vez)
//      npm run imagenes -- correo   solo las de los mails

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { imagenesDeCorreo } from './imagenes-correo.mjs';

const raiz = resolve(import.meta.dirname, '..');
const enBase64 = (ruta) => readFileSync(resolve(raiz, ruta)).toString('base64');

const fuente = (archivo) => `url(data:font/woff2;base64,${enBase64(`node_modules/@fontsource/bricolage-grotesque/files/${archivo}`)}) format('woff2')`;
const grano = `url(data:image/png;base64,${enBase64('src/assets/grano.png')})`;
const asterisco = `url(data:image/svg+xml;base64,${enBase64('src/assets/asterisco.svg')})`;

// Lo mismo que tokens.css y el fondo del hero
const estilosBase = `
  @font-face { font-family: 'Bricolage'; font-weight: 700; src: ${fuente('bricolage-grotesque-latin-700-normal.woff2')}; }
  @font-face { font-family: 'Bricolage'; font-weight: 800; src: ${fuente('bricolage-grotesque-latin-800-normal.woff2')}; }
  * { margin: 0; box-sizing: border-box; }
  html, body { width: 100%; height: 100%; }
  body {
    position: relative;
    overflow: hidden;
    color: #fff;
    font-family: 'Bricolage', sans-serif;
    background:
      radial-gradient(46% 62% at 78% 96%, rgb(244 80 46 / 0.82), transparent 72%),
      radial-gradient(40% 50% at 38% 108%, rgb(244 80 46 / 0.4), transparent 70%),
      radial-gradient(42% 62% at 84% 26%, rgb(205 176 242 / 0.66), transparent 72%),
      radial-gradient(28% 44% at 102% 70%, rgb(166 227 216 / 0.52), transparent 72%),
      #0B0B0C;
  }
  body::after {
    content: '';
    position: absolute;
    inset: 0;
    background: ${grano} repeat;
    background-size: 128px;
    opacity: 0.26;
  }
  .asterisco {
    display: inline-block;
    aspect-ratio: 1;
    background: currentColor;
    mask: ${asterisco} center / contain no-repeat;
  }
`;

const og = `
  <style>
    ${estilosBase}
    main {
      position: absolute;
      inset: auto 72px 64px;
      display: flex;
      flex-direction: column;
      gap: 40px; /* la "y" de Nyxum baja: aire hasta el eslogan */
    }
    .wordmark {
      display: inline-flex;
      align-items: flex-start;
      margin-left: -0.04em;
      font-size: 268px;
      font-weight: 800;
      letter-spacing: -0.055em;
      line-height: 0.82;
    }
    .wordmark .asterisco { width: 0.34em; margin: 0.01em 0 0 0.02em; }
    .eslogan { font-size: 60px; font-weight: 700; letter-spacing: -0.035em; line-height: 1; }
  </style>
  <main>
    <span class="wordmark">Nyxum<span class="asterisco"></span></span>
    <span class="eslogan">Lo repetitivo, resuelto.</span>
  </main>
`;

// Isotipo "N*" (iOS le redondea las esquinas solo)
const icono = `
  <style>
    ${estilosBase}
    body { display: grid; place-items: center; }
    .isotipo {
      display: inline-flex;
      align-items: flex-start;
      font-size: 104px;
      font-weight: 800;
      letter-spacing: -0.055em;
      line-height: 0.82;
      transform: translate(-3px, 4px);
    }
    .isotipo .asterisco { width: 0.4em; margin: -0.02em 0 0 0.03em; }
  </style>
  <span class="isotipo">N<span class="asterisco"></span></span>
`;

// El mismo favicon.svg, con las esquinas transparentes
const favicon = `
  <style>* { margin: 0; } img { display: block; width: 100vw; height: 100vh; }</style>
  <img src="data:image/svg+xml;base64,${enBase64('public/favicon.svg')}" alt="" />
`;

const navegador = await chromium.launch();
await imagenesDeCorreo(navegador, raiz, estilosBase);
if (process.argv[2] === 'correo') {
  await navegador.close();
  process.exit(0);
}

// [archivo, html, ancho, alto, escala]: el logo es el mismo ícono dibujado a más resolución
for (const [archivo, html, ancho, alto, escala = 1] of [
  ['public/og-nyxum.jpg', og, 1200, 630],
  ['public/apple-touch-icon.png', icono, 180, 180],
  ['public/logo-nyxum.png', icono, 180, 180, 512 / 180],
  ['public/favicon.png', favicon, 192, 192],
]) {
  const pagina = await navegador.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: escala });
  await pagina.setContent(`<!doctype html><html lang="es"><body>${html}</body></html>`);
  await pagina.evaluate(() => document.fonts.ready);
  // La vista previa va en JPEG: con el grano, un PNG pesa ~800 KB y WhatsApp puede no mostrarlo
  const jpeg = archivo.endsWith('.jpg');
  await pagina.screenshot({ path: resolve(raiz, archivo), type: jpeg ? 'jpeg' : 'png', quality: jpeg ? 84 : undefined, omitBackground: !jpeg });
  await pagina.close();
  console.log(`✓ ${archivo}`);
}

// Un .ico es una lista de imágenes: cabecera de 6 bytes, 16 por cada una y después los PNG
const medidas = [16, 32, 48];
const dibujos = [];
for (const medida of medidas) {
  const pagina = await navegador.newPage({ viewport: { width: medida, height: medida } });
  await pagina.setContent(`<!doctype html><html lang="es"><body>${favicon}</body></html>`);
  dibujos.push(await pagina.screenshot({ type: 'png', omitBackground: true }));
  await pagina.close();
}
const cabecera = Buffer.alloc(6 + 16 * medidas.length);
cabecera.writeUInt16LE(1, 2); // tipo: ícono
cabecera.writeUInt16LE(medidas.length, 4);
let posicion = cabecera.length;
medidas.forEach((medida, i) => {
  const entrada = 6 + 16 * i;
  cabecera.writeUInt8(medida, entrada);
  cabecera.writeUInt8(medida, entrada + 1);
  cabecera.writeUInt16LE(1, entrada + 4); // planos
  cabecera.writeUInt16LE(32, entrada + 6); // bits por píxel
  cabecera.writeUInt32LE(dibujos[i].length, entrada + 8);
  cabecera.writeUInt32LE(posicion, entrada + 12);
  posicion += dibujos[i].length;
});
writeFileSync(resolve(raiz, 'public/favicon.ico'), Buffer.concat([cabecera, ...dibujos]));
console.log('✓ public/favicon.ico');

await navegador.close();
