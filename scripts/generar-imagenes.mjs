// Genera las imágenes para compartir y para la pantalla de inicio del celular:
//   public/og-nyxum.jpg          1200 × 630: la vista previa al compartir el link (WhatsApp, redes)
//   public/apple-touch-icon.png  180 × 180: el ícono al guardar el sitio en un iPhone
//   public/logo-nyxum.png        512 × 512: el logo para buscadores (datos estructurados)
//   public/favicon.png           192 × 192: el ícono de la pestaña en PNG (Google no acepta SVG en sus resultados)
//   public/favicon.ico           16, 32 y 48 px: el mismo ícono, para lo que lo busca en la raíz sin mirar el HTML
//   public/correo/cabecera.jpg   600 × 200 (al doble): la cabecera de los mails (servidor/correos.php)
//   public/correo/*.woff2        las fuentes que piden los mails (Apple Mail las muestra; Gmail no)
//
// Se arman con HTML y CSS (las mismas fuentes, colores y grano del sitio) y se sacan
// con el Chromium de Playwright. Nada de imágenes de stock.
//
// Uso: npm run imagenes   (necesita `npx playwright install chromium` la primera vez)
//      npm run imagenes -- correo   solo las de los mails

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

// El mismo favicon.svg, con las esquinas transparentes
const favicon = `
  <style>* { margin: 0; } img { display: block; width: 100vw; height: 100vh; }</style>
  <img src="data:image/svg+xml;base64,${enBase64('public/favicon.svg')}" alt="" />
`;

// Cabecera de los mails: el degradado de marca con grano y el logotipo. En los mails el degradado
// va como imagen porque Gmail no muestra degradados de CSS.
const correo = `
  <style>
    ${estilosBase}
    body {
      background:
        radial-gradient(52% 120% at 86% 112%, rgb(244 80 46 / 0.9), transparent 72%),
        radial-gradient(40% 110% at 52% 130%, rgb(244 80 46 / 0.45), transparent 70%),
        radial-gradient(40% 100% at 94% 6%, rgb(205 176 242 / 0.7), transparent 72%),
        radial-gradient(26% 80% at 104% 60%, rgb(166 227 216 / 0.6), transparent 72%),
        #0B0B0C;
    }
    main { position: absolute; left: 44px; bottom: 38px; }
    .wordmark {
      display: inline-flex;
      align-items: flex-start;
      margin-left: -0.04em;
      font-size: 76px;
      font-weight: 800;
      letter-spacing: -0.055em;
      line-height: 0.82;
    }
    .wordmark .asterisco { width: 0.34em; margin: 0.01em 0 0 0.02em; }
  </style>
  <main><span class="wordmark">Nyxum<span class="asterisco"></span></span></main>
`;

const soloCorreo = process.argv[2] === 'correo';
mkdirSync(resolve(raiz, 'public/correo'), { recursive: true });
for (const [origen, destino] of [
  ['bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2', 'bricolage-800.woff2'],
  ['inter/files/inter-latin-400-normal.woff2', 'inter-400.woff2'],
  ['inter/files/inter-latin-600-normal.woff2', 'inter-600.woff2'],
]) {
  copyFileSync(resolve(raiz, 'node_modules/@fontsource', origen), resolve(raiz, 'public/correo', destino));
  console.log(`✓ public/correo/${destino}`);
}

const navegador = await chromium.launch();
// [archivo, html, ancho, alto, escala]: el logo es el mismo ícono dibujado a más resolución
for (const [archivo, html, ancho, alto, escala = 1] of [
  ['public/og-nyxum.jpg', og, 1200, 630],
  ['public/apple-touch-icon.png', icono, 180, 180],
  ['public/logo-nyxum.png', icono, 180, 180, 512 / 180],
  ['public/favicon.png', favicon, 192, 192],
  ['public/correo/cabecera.jpg', correo, 600, 200, 2],
].filter(([archivo]) => !soloCorreo || archivo.includes('/correo/'))) {
  const pagina = await navegador.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: escala });
  await pagina.setContent(`<!doctype html><html lang="es"><body>${html}</body></html>`);
  await pagina.evaluate(() => document.fonts.ready);
  // La vista previa va en JPEG: con el grano, un PNG pesa ~800 KB y WhatsApp puede no mostrarlo
  const jpeg = archivo.endsWith('.jpg');
  await pagina.screenshot({ path: resolve(raiz, archivo), type: jpeg ? 'jpeg' : 'png', quality: jpeg ? 84 : undefined, omitBackground: !jpeg });
  await pagina.close();
  console.log(`✓ ${archivo}`);
}

if (soloCorreo) {
  await navegador.close();
  process.exit(0);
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
