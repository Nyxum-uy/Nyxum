// Las imágenes de los mails (public/correo/), que usa public/servidor/correos.php:
//   fondo.gif            el degradado de marca moviéndose lento, para la cabecera. Es chico (240 px) y el mail
//                        lo estira: como es todo difuso no se nota, y así pesa poco
//   grano.png            el grano de película, que va quieto arriba del fondo y tapa los escalones de color del GIF
//   fondo.jpg            el mismo fondo quieto, para quien pide menos movimiento (Apple Mail lo respeta)
//   linea.gif            la línea fina con el degradado, que se desliza debajo de la cabecera
//   logo.png             "Nyxum*" en blanco, con el fondo transparente
//   titulo-NOMBRE.gif    cada título: arranca apagado y se enciende palabra por palabra, una sola vez
//   titulo-NOMBRE.png    el mismo título quieto, para quien pide menos movimiento y para el Outlook viejo
//   avance.gif           la barrita del paso actual, que se llena una vez
//   *.woff2              las fuentes que piden los mails (Apple Mail las muestra; Gmail no)
//
// Los títulos están en public/servidor/titulos.json. Si se cambia uno, hay que correr
// `npm run imagenes -- correo`. Gmail guarda copia de las imágenes: el cambio se ve en los mails nuevos
// recién cuando esa copia vence, así que para un cambio importante conviene usar otro nombre.

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { escribirGif, escribirPng } from './gif.mjs';

const NEGRO = [11, 11, 12];
const ACENTOS = { coral: [244, 80, 46], lila: [205, 176, 242], menta: [166, 227, 216] };

// A una vez y media del tamaño en que se ven (700 px): nítidos en Retina y livianos para bajar con datos
const TITULO = { ancho: 1050, alto: 252, letra: 114, renglon: 110, base: 99 };
const BARRA = { ancho: 360, alto: 8 };
const DEMORA = 3; // centésimas de segundo por cuadro: 33 por segundo

/** Todos los colores que puede tener un título: del fondo al acento, al blanco y sus mezclas. */
function paletaDeTitulo(acento) {
  const mezclar = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const colores = [NEGRO];
  for (let m = 0; m <= 9; m++) {
    const tinta = mezclar(acento, [255, 255, 255], m / 9);
    const pasos = m === 0 || m === 9 ? 20 : 9;
    for (let i = 1; i <= pasos; i++) colores.push(mezclar(NEGRO, tinta, i / pasos));
  }
  return colores;
}

/** Pasa los píxeles RGBA de un cuadro al color más parecido de la paleta. */
function aIndices(pixeles, paleta, memoria) {
  const indices = new Uint8Array(pixeles.length / 4);
  for (let i = 0; i < indices.length; i++) {
    const [r, g, b] = [pixeles[i * 4], pixeles[i * 4 + 1], pixeles[i * 4 + 2]];
    const clave = (r << 16) | (g << 8) | b;
    let mejor = memoria.get(clave);
    if (mejor === undefined) {
      let distancia = Infinity;
      paleta.forEach(([pr, pg, pb], n) => {
        const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2;
        if (d < distancia) [distancia, mejor] = [d, n];
      });
      memoria.set(clave, mejor);
    }
    indices[i] = mejor;
  }
  return indices;
}

/** Corre en el navegador: dibuja un título en el segundo `t` y devuelve sus píxeles (o un PNG). */
function dibujarTitulo({ lineas, acento, medidas, negro, t, png }) {
  const { ancho, alto, letra, renglon, base: primera } = medidas;
  const lienzo = (globalThis.lienzo ??= new OffscreenCanvas(ancho, alto));
  const c = lienzo.getContext('2d', { willReadFrequently: true });
  const rgb = (color, alfa) => `rgb(${color.map(Math.round).join(' ')} / ${alfa})`;
  const entre = (n) => Math.min(1, Math.max(0, n));
  const frenar = (n) => 1 - (1 - n) ** 3;
  const suave = (n) => n * n * (3 - 2 * n);
  const APAGADO = 0.36;

  c.fillStyle = rgb(negro, 1);
  c.fillRect(0, 0, ancho, alto);
  c.font = `800 ${letra}px Bricolage`;
  c.letterSpacing = `${-0.045 * letra}px`;
  c.textBaseline = 'alphabetic';

  let palabra = 0;
  let x = 0;
  let base = 0;
  lineas.forEach((linea, n) => {
    // La tinta de la primera letra arranca en el borde, alineada con el texto del mail
    x = 2 + c.measureText(linea).actualBoundingBoxLeft;
    base = primera + n * renglon;
    for (const texto of linea.split(' ')) {
      // Cada palabra pasa de apagada al color de acento y de ahí al blanco. Sin desenfoque ni
      // desplazamiento: solo cambia el color, y por eso va fluido y pesa la mitad
      const p = entre((t - palabra * 0.17) / 0.9);
      const luz = suave(entre(p / 0.6));
      const inicio = suave(entre(p / 0.45));
      const hacia = suave(entre((p - 0.4) / 0.6));
      const color = [255, 255, 255].map((v, i) => {
        const prendido = acento[i] + (v - acento[i]) * hacia;
        return v + (prendido - v) * inicio;
      });
      c.fillStyle = rgb(color, APAGADO + (1 - APAGADO) * luz);
      c.fillText(texto, x, base);
      x += c.measureText(`${texto} `).width;
      palabra++;
    }
    x -= c.measureText(' ').width;
  });

  // El asterisco de Nyxum en el lugar del punto final: se prenden los 8 brazos mientras gira 45°
  const arranque = (palabra - 1) * 0.17 + 0.35;
  const giro = 1 - 2 ** (-9 * entre((t - arranque) / 1));
  const radio = letra * 0.19;
  c.save();
  c.translate(x + letra * 0.05 + radio, base - letra * 0.72 + radio);
  c.rotate((-Math.PI / 4) * (1 - (t > arranque + 1 ? 1 : giro)));
  for (let i = 0; i < 8; i++) {
    const brazo = frenar(entre((t - arranque - i * 0.05) / 0.35));
    c.fillStyle = rgb(acento, APAGADO + (1 - APAGADO) * brazo);
    c.save();
    c.rotate((i * Math.PI) / 4);
    // Desde un poco afuera del centro, para que los brazos a medio prender no se sumen
    c.fillRect(brazo === 1 ? 0 : radio * 0.36, -radio * 0.16, brazo === 1 ? radio : radio * 0.64, radio * 0.32);
    c.restore();
  }
  c.restore();

  const fin = arranque + 1;
  const sobra = ancho - (x + letra * 0.05 + radio * 2);
  if (png) {
    return lienzo.convertToBlob({ type: 'image/png' }).then(async (b) => ({ fin, sobra, png: Array.from(new Uint8Array(await b.arrayBuffer())) }));
  }
  const datos = c.getImageData(0, 0, ancho, alto).data;
  let binario = '';
  for (let i = 0; i < datos.length; i += 32768) binario += String.fromCharCode(...datos.subarray(i, i + 32768));
  return { fin, sobra, pixeles: btoa(binario) };
}

async function titulos(navegador, carpeta, raiz, estilosBase) {
  const lista = JSON.parse(readFileSync(resolve(raiz, 'public/servidor/titulos.json'), 'utf8'));
  await Promise.all(
    Object.entries(lista).map(async ([nombre, { lineas, acento }]) => {
      const pagina = await navegador.newPage();
      await pagina.setContent(`<!doctype html><style>${estilosBase}</style><p style="font-weight:800">Nyxum</p>`);
      await pagina.evaluate(() => document.fonts.load('800 100px Bricolage'));
      const pedido = { lineas, acento: ACENTOS[acento], medidas: TITULO, negro: NEGRO };

      const quieto = await pagina.evaluate(dibujarTitulo, { ...pedido, t: 99, png: true });
      if (quieto.sobra < 0) throw new Error(`El título "${nombre}" no entra: le sobran ${Math.round(-quieto.sobra)} px`);
      writeFileSync(resolve(carpeta, `titulo-${nombre}.png`), Buffer.from(quieto.png));

      const paleta = paletaDeTitulo(ACENTOS[acento]);
      const memoria = new Map();
      const cuadros = [];
      for (let t = 0; t < quieto.fin + 0.08; t += DEMORA / 100) {
        const { pixeles } = await pagina.evaluate(dibujarTitulo, { ...pedido, t });
        // El primer cuadro espera: mientras tanto el archivo termina de bajar y después no se tranca
        cuadros.push({ indices: aIndices(Buffer.from(pixeles, 'base64'), paleta, memoria), demora: t ? DEMORA : 60 });
      }
      const gif = escribirGif({ ancho: TITULO.ancho, alto: TITULO.alto, paleta, cuadros });
      writeFileSync(resolve(carpeta, `titulo-${nombre}.gif`), gif);
      await pagina.close();
      console.log(`✓ public/correo/titulo-${nombre}.gif (${Math.round(gif.length / 1024)} KB, ${cuadros.length} cuadros) y .png (${Math.round(quieto.png.length / 1024)} KB)`);
    }),
  );
}

const mezclar = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** La barrita del paso actual: se llena con el degradado de marca, de coral a menta. */
function barra(carpeta) {
  const vacio = [42, 42, 47];
  const { coral, lila, menta } = ACENTOS;
  const paleta = [vacio, ...Array.from({ length: 180 }, (_, i) => (i < 90 ? mezclar(coral, lila, i / 90) : mezclar(lila, menta, (i - 90) / 89)).map(Math.round))];
  const cuadros = [];
  for (let t = 0; t <= 2.2; t += DEMORA / 100) {
    const p = Math.min(1, Math.max(0, (t - 0.4) / 1.7));
    const lleno = (0.1 + 0.9 * (1 - (1 - p) ** 3)) * BARRA.ancho;
    const indices = new Uint8Array(BARRA.ancho * BARRA.alto);
    for (let i = 0; i < indices.length; i++) {
      const x = i % BARRA.ancho;
      if (x < lleno) indices[i] = 1 + Math.min(179, Math.floor((x / BARRA.ancho) * 180));
    }
    cuadros.push({ indices, demora: DEMORA });
  }
  guardar(carpeta, 'avance.gif', escribirGif({ ...BARRA, paleta, cuadros }));
}

/** La línea fina de abajo de la cabecera: el degradado se desliza y vuelve a empezar sin que se note. */
function linea(carpeta) {
  const { coral, lila, menta } = ACENTOS;
  const borde = [30, 30, 33];
  const paradas = [borde, borde, coral, lila, menta, borde];
  const ancho = 240;
  const paleta = Array.from({ length: ancho }, (_, i) => {
    const p = (i / ancho) * paradas.length;
    return mezclar(paradas[Math.floor(p)], paradas[(Math.floor(p) + 1) % paradas.length], p % 1).map(Math.round);
  });
  const cuadros = Array.from({ length: ancho / 2 }, (_, n) => ({
    indices: Uint8Array.from({ length: ancho * 2 }, (_, i) => ((i % ancho) - n * 2 + ancho) % ancho),
    demora: 8,
  }));
  guardar(carpeta, 'linea.gif', escribirGif({ ancho, alto: 2, paleta, cuadros, repetir: true }));
}

/** Reduce muchos colores a unos pocos: parte la caja con más variación hasta tener `cantidad`. */
function elegirPaleta(muestras, cantidad) {
  const cajas = [muestras];
  const rango = (caja) => {
    let mejor = [0, 0];
    for (let c = 0; c < 3; c++) {
      let [min, max] = [255, 0];
      for (const color of caja) {
        if (color[c] < min) min = color[c];
        if (color[c] > max) max = color[c];
      }
      if (max - min > mejor[0]) mejor = [max - min, c];
    }
    return mejor;
  };
  const rangos = [rango(muestras)];
  while (cajas.length < cantidad) {
    // Pesa más el rango que la cantidad de píxeles: los saltos de color se ven, las zonas grandes no
    let i = 0;
    cajas.forEach((caja, n) => {
      if (caja.length > 1 && rangos[n][0] * caja.length ** 0.2 > rangos[i][0] * cajas[i].length ** 0.2) i = n;
    });
    const canal = rangos[i][1];
    const orden = cajas[i].sort((a, b) => a[canal] - b[canal]);
    const medio = (orden[0][canal] + orden.at(-1)[canal]) / 2;
    let corte = orden.findIndex((color) => color[canal] > medio);
    if (corte < 1) corte = orden.length >> 1;
    cajas[i] = orden.slice(0, corte);
    cajas.push(orden.slice(corte));
    rangos[i] = rango(cajas[i]);
    rangos.push(rango(cajas.at(-1)));
  }
  return cajas.map((caja) => [0, 1, 2].map((c) => Math.round(caja.reduce((suma, color) => suma + color[c], 0) / caja.length)));
}

/** El degradado de la cabecera en el momento `t` (de 0 a 1, y el 1 empalma con el 0). */
function degradado(t, ancho, alto) {
  const v = 2 * Math.PI * t;
  // [color, fuerza, centro x, centro y, radio x, radio y]. Cada mancha hace su propia vuelta, corta
  const manchas = [
    [ACENTOS.coral, 1, 0.66 + 0.075 * Math.sin(v), 1.04 + 0.09 * Math.cos(v), 0.3 + 0.02 * Math.sin(v + 1), 0.56 + 0.05 * Math.cos(v + 2)],
    [ACENTOS.lila, 0.94, 0.93 + 0.06 * Math.cos(v + 0.8), -0.04 + 0.1 * Math.sin(v + 0.8), 0.27, 0.54 + 0.04 * Math.sin(v)],
    [ACENTOS.menta, 0.92, 1.03 + 0.035 * Math.sin(v + 2.4), 0.62 + 0.11 * Math.cos(v + 2.4), 0.14 + 0.015 * Math.cos(v), 0.36],
  ];
  const pixeles = new Float32Array(ancho * alto * 3);
  for (let i = 0; i < ancho * alto; i++) {
    const x = ((i % ancho) + 0.5) / ancho;
    const y = (Math.floor(i / ancho) + 0.5) / alto;
    // A la izquierda termina en el negro liso del mail, para que no se note el corte con el título
    const m = Math.min(1, Math.max(0, (x - 0.04) / 0.5));
    const velo = m * m * (3 - 2 * m);
    let color = NEGRO;
    for (const [tinta, fuerza, cx, cy, rx, ry] of manchas) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      color = mezclar(color, tinta, fuerza * velo * Math.exp(-(d ** 1.35) * 0.95));
    }
    pixeles.set(color, i * 3);
  }
  return pixeles;
}

/** El fondo de la cabecera: una vuelta lenta de 12 segundos, que empalma sola. */
function fondoVivo(carpeta) {
  const [ancho, alto, cantidad] = [240, 92, 96];
  const campos = Array.from({ length: cantidad }, (_, n) => degradado(n / cantidad, ancho, alto));
  const muestras = [];
  campos.forEach((campo, n) => {
    if (n % 10) return;
    for (let i = 0; i < campo.length; i += 9) muestras.push([campo[i], campo[i + 1], campo[i + 2]]);
  });
  const paleta = [NEGRO, ...elegirPaleta(muestras, 254)];
  const memoria = new Map();
  const cuadros = campos.map((campo) => {
    const pixeles = new Uint8Array((campo.length / 3) * 4);
    for (let i = 0; i < campo.length / 3; i++) for (let c = 0; c < 3; c++) pixeles[i * 4 + c] = Math.round(campo[i * 3 + c]);
    return { indices: aIndices(pixeles, paleta, memoria), demora: 12 };
  });
  guardar(carpeta, 'fondo.gif', escribirGif({ ancho, alto, paleta, cuadros, repetir: true }));
}

/** El grano: puntitos claros y oscuros, más ralos hacia la izquierda, donde el fondo es liso. */
function grano(carpeta) {
  const [ancho, alto] = [1000, 382];
  let semilla = 7;
  const azar = () => {
    semilla = (semilla * 1664525 + 1013904223) >>> 0;
    return semilla / 2 ** 32;
  };
  const indices = Uint8Array.from({ length: ancho * alto }, (_, i) => {
    const densidad = 0.34 * Math.min(1, Math.max(0, ((i % ancho) / ancho - 0.12) / 0.5));
    const n = azar();
    if (n < densidad * 0.5) return 1;
    if (n < densidad * 0.7) return 2;
    return n > 1 - densidad ? 3 : 0;
  });
  const paleta = [[0, 0, 0, 0], [255, 255, 255, 20], [255, 255, 255, 38], [0, 0, 0, 46]];
  guardar(carpeta, 'grano.png', escribirPng({ ancho, alto, paleta, indices }));
}

function guardar(carpeta, nombre, datos) {
  writeFileSync(resolve(carpeta, nombre), datos);
  console.log(`✓ public/correo/${nombre} (${Math.round(datos.length / 1024)} KB)`);
}

export async function imagenesDeCorreo(navegador, raiz, estilosBase) {
  const carpeta = resolve(raiz, 'public/correo');
  mkdirSync(carpeta, { recursive: true });
  for (const [origen, destino] of [
    ['bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2', 'bricolage-800.woff2'],
    ['inter/files/inter-latin-400-normal.woff2', 'inter-400.woff2'],
    ['inter/files/inter-latin-600-normal.woff2', 'inter-600.woff2'],
  ]) {
    copyFileSync(resolve(raiz, 'node_modules/@fontsource', origen), resolve(carpeta, destino));
    console.log(`✓ public/correo/${destino}`);
  }

  // El fondo se estira a lo ancho de la mitad derecha de la cabecera: a la izquierda tiene que
  // terminar en el negro liso del mail, para que no se note el corte con el título
  const fondo = `
    <style>
      ${estilosBase}
      body { background: #0B0B0C; }
      i { position: absolute; border-radius: 50%; }
      i:nth-of-type(1) { left: 38%; top: 58%; width: 56%; height: 92%; background: rgb(244 80 46); filter: blur(70px); }
      i:nth-of-type(2) { left: 66%; top: -46%; width: 52%; height: 92%; background: rgb(205 176 242 / 0.92); filter: blur(74px); }
      i:nth-of-type(3) { left: 88%; top: 34%; width: 26%; height: 62%; background: rgb(166 227 216 / 0.95); filter: blur(56px); }
      b { position: absolute; inset: 0; background: linear-gradient(90deg, #0B0B0C 4%, rgb(11 11 12 / 0.7) 24%, transparent 52%); }
      body::after { mask: linear-gradient(90deg, transparent 4%, #000 52%); }
    </style><i></i><i></i><i></i><b></b>`;
  const logo = `
    <style>
      ${estilosBase}
      body { background: none; }
      body::after { display: none; }
      .wordmark { position: absolute; left: 0; top: 6px; display: inline-flex; align-items: flex-start; margin-left: -0.05em; font-size: 46px; font-weight: 800; letter-spacing: -0.055em; line-height: 0.82; }
      .wordmark .asterisco { width: 0.34em; margin: 0.01em 0 0 0.02em; }
    </style>
    <span class="wordmark">Nyxum<span class="asterisco"></span></span>`;
  for (const [archivo, html, ancho, alto, escala] of [
    ['fondo.jpg', fondo, 1100, 420, 1],
    ['logo.png', logo, 180, 52, 2],
  ]) {
    const pagina = await navegador.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: escala });
    await pagina.setContent(`<!doctype html><html lang="es"><body>${html}</body></html>`);
    await pagina.evaluate(() => document.fonts.ready);
    const jpeg = archivo.endsWith('.jpg');
    const datos = await pagina.screenshot({ path: resolve(carpeta, archivo), type: jpeg ? 'jpeg' : 'png', quality: jpeg ? 82 : undefined, omitBackground: !jpeg });
    await pagina.close();
    console.log(`✓ public/correo/${archivo} (${Math.round(datos.length / 1024)} KB)`);
  }

  barra(carpeta);
  linea(carpeta);
  grano(carpeta);
  fondoVivo(carpeta);
  await titulos(navegador, carpeta, raiz, estilosBase);
}
