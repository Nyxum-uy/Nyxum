// Genera las imágenes para compartir y para la pantalla de inicio del celular:
//   public/og-nyxum.jpg          1200 × 630: la vista previa al compartir el link (WhatsApp, redes)
//   public/apple-touch-icon.png  180 × 180: el ícono al guardar el sitio en un iPhone
//   public/logo-nyxum.png        512 × 512: el logo para buscadores (datos estructurados)
//   public/correo/cabecera.jpg   600 × 200 (al doble de resolución): la cabecera de los mails
//                                del formulario (public/api/contacto.php)
// Y copia la letra de los títulos de los mails a public/correo/fuentes/ (Mail de Apple y
// el iPhone la cargan desde nyxum.uy; Gmail usa Helvetica/Arial).
//
// Se arman con HTML y CSS (las mismas fuentes, colores y grano del sitio) y se sacan
// con el Chromium de Playwright. Nada de imágenes de stock.
//
// Uso: npm run imagenes            todas (necesita `npx playwright install chromium` la primera vez)
//      npm run imagenes -- correo  solo las que tengan "correo" en el nombre

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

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

// Cabecera de los mails: franja ancha con el logo a la izquierda, sobre negro, y el
// degradado hacia la derecha (el logo queda sobre la parte oscura, bien legible)
const cabeceraCorreo = `
  <style>
    ${estilosBase}
    body {
      background:
        radial-gradient(46% 150% at 86% 120%, rgb(244 80 46 / 1), transparent 70%),
        radial-gradient(34% 110% at 58% 135%, rgb(244 80 46 / 0.5), transparent 72%),
        radial-gradient(40% 130% at 82% -16%, rgb(205 176 242 / 0.9), transparent 72%),
        radial-gradient(26% 100% at 104% 48%, rgb(166 227 216 / 0.78), transparent 72%),
        #0B0B0C;
    }
    main { position: absolute; left: 40px; bottom: 44px; }
    .wordmark {
      display: inline-flex;
      align-items: flex-start;
      margin-left: -0.04em;
      font-size: 84px;
      font-weight: 800;
      letter-spacing: -0.055em;
      line-height: 0.82;
    }
    .wordmark .asterisco { width: 0.34em; margin: 0.01em 0 0 0.02em; }
  </style>
  <main><span class="wordmark">Nyxum<span class="asterisco"></span></span></main>
`;

// Solo las que tengan en el nombre lo que se pasó al script (npm run imagenes -- correo)
const solo = process.argv[2];

if (!solo || 'correo'.includes(solo)) {
  mkdirSync(resolve(raiz, 'public/correo/fuentes'), { recursive: true });
  copyFileSync(
    resolve(raiz, 'node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2'),
    resolve(raiz, 'public/correo/fuentes/bricolage-grotesque-800.woff2'),
  );
  console.log('✓ public/correo/fuentes/bricolage-grotesque-800.woff2');
}

const navegador = await chromium.launch();
// [archivo, html, ancho, alto, escala]: el logo es el mismo ícono dibujado a más resolución
for (const [archivo, html, ancho, alto, escala = 1] of [
  ['public/og-nyxum.jpg', og, 1200, 630],
  ['public/apple-touch-icon.png', icono, 180, 180],
  ['public/logo-nyxum.png', icono, 180, 180, 512 / 180],
  ['public/correo/cabecera.jpg', cabeceraCorreo, 600, 200, 2],
].filter(([archivo]) => !solo || archivo.includes(solo))) {
  const pagina = await navegador.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: escala });
  await pagina.setContent(`<!doctype html><html lang="es"><body>${html}</body></html>`);
  await pagina.evaluate(() => document.fonts.ready);
  // La vista previa va en JPEG: con el grano, un PNG pesa ~800 KB y WhatsApp puede no mostrarlo
  const jpeg = archivo.endsWith('.jpg');
  await pagina.screenshot({ path: resolve(raiz, archivo), type: jpeg ? 'jpeg' : 'png', quality: jpeg ? 84 : undefined });
  await pagina.close();
  console.log(`✓ ${archivo}`);
}
await navegador.close();
