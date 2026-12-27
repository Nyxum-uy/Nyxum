// Escribe las imágenes de los mails que Playwright no sabe hacer: GIF animados y PNG con paleta.
// Gmail no anima nada con CSS, pero sí muestra GIF. Sin `repetir`, el GIF se reproduce una sola vez
// y queda quieto en el último cuadro.
//
// Cada cuadro guarda solo el rectángulo que cambió, y lo que no cambió va transparente: por eso pesa poco.

import { crc32, deflateSync } from 'node:zlib';

/** Compresión LZW, la del formato GIF. `bits`: bits por color (2 a 8). */
function lzw(indices, bits) {
  const limpiar = 1 << bits;
  const fin = limpiar + 1;
  const salida = [];
  let acumulado = 0;
  let cantidad = 0;
  let ancho = bits + 1;
  let proximo = fin + 1;
  let tabla = new Map();

  const escribir = (codigo) => {
    acumulado |= codigo << cantidad;
    cantidad += ancho;
    while (cantidad >= 8) {
      salida.push(acumulado & 255);
      acumulado >>>= 8;
      cantidad -= 8;
    }
  };

  escribir(limpiar);
  let previo = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const clave = (previo << 8) | indices[i];
    const codigo = tabla.get(clave);
    if (codigo !== undefined) {
      previo = codigo;
      continue;
    }
    escribir(previo);
    if (proximo < 4096) {
      if (proximo === 1 << ancho) ancho++;
      tabla.set(clave, proximo++);
    } else {
      escribir(limpiar);
      tabla = new Map();
      proximo = fin + 1;
      ancho = bits + 1;
    }
    previo = indices[i];
  }
  escribir(previo);
  if (proximo === 1 << ancho && ancho < 12) ancho++;
  escribir(fin);
  if (cantidad > 0) salida.push(acumulado & 255);
  return salida;
}

/** El rectángulo donde un cuadro es distinto del anterior, o null si son iguales. */
function cambio(antes, ahora, ancho, alto) {
  let x0 = ancho, y0 = alto, x1 = -1, y1 = -1;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      if (antes[y * ancho + x] === ahora[y * ancho + x]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? null : { x0, y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 };
}

/**
 * @param {{ancho: number, alto: number, paleta: number[][], cuadros: {indices: Uint8Array, demora: number}[]}} gif
 *   paleta: hasta 255 colores [r, g, b]; demora: en centésimas de segundo; repetir: vuelve a empezar siempre
 */
export function escribirGif({ ancho, alto, paleta, cuadros, repetir = false }) {
  const transparente = paleta.length;
  const bits = Math.max(2, Math.ceil(Math.log2(paleta.length + 1)));
  const dos = (n) => [n & 255, n >> 8];

  // Los cuadros iguales al anterior no se guardan: se le suma su tiempo al que ya está
  const partes = [];
  cuadros.forEach(({ indices, demora }, i) => {
    const zona = i ? cambio(cuadros[i - 1].indices, indices, ancho, alto) : { x0: 0, y0: 0, ancho, alto };
    if (!zona) {
      partes.at(-1).demora += demora;
      return;
    }
    const recorte = new Uint8Array(zona.ancho * zona.alto);
    for (let y = 0; y < zona.alto; y++) {
      for (let x = 0; x < zona.ancho; x++) {
        const p = (y + zona.y0) * ancho + x + zona.x0;
        recorte[y * zona.ancho + x] = i && cuadros[i - 1].indices[p] === indices[p] ? transparente : indices[p];
      }
    }
    partes.push({ zona, recorte, demora });
  });

  const bytes = [...Buffer.from('GIF89a'), ...dos(ancho), ...dos(alto), 0x80 | 0x70 | (bits - 1), 0, 0];
  for (let i = 0; i < 1 << bits; i++) bytes.push(...(paleta[i] ?? [0, 0, 0]));
  if (repetir) bytes.push(0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0);
  for (const { zona, recorte, demora } of partes) {
    // 0x05: el cuadro queda puesto y el que sigue se dibuja arriba, con un color transparente
    bytes.push(0x21, 0xf9, 4, 0x05, ...dos(demora), transparente, 0);
    bytes.push(0x2c, ...dos(zona.x0), ...dos(zona.y0), ...dos(zona.ancho), ...dos(zona.alto), 0, bits);
    const datos = lzw(recorte, bits);
    for (let i = 0; i < datos.length; i += 255) {
      const bloque = datos.slice(i, i + 255);
      bytes.push(bloque.length, ...bloque);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return Buffer.from(bytes);
}

/** Un PNG de hasta 4 colores [r, g, b, a]: para el grano, que en un PNG común pesaría diez veces más. */
export function escribirPng({ ancho, alto, paleta, indices }) {
  const largo = Math.ceil(ancho / 4);
  const filas = Buffer.alloc((largo + 1) * alto);
  for (let i = 0; i < indices.length; i++) {
    const x = i % ancho;
    filas[Math.floor(i / ancho) * (largo + 1) + 1 + (x >> 2)] |= indices[i] << (6 - 2 * (x & 3));
  }
  const bloque = (tipo, datos) => {
    const cuerpo = Buffer.concat([Buffer.from(tipo), datos]);
    const salida = Buffer.alloc(cuerpo.length + 8);
    salida.writeUInt32BE(datos.length, 0);
    cuerpo.copy(salida, 4);
    salida.writeUInt32BE(crc32(cuerpo), cuerpo.length + 4);
    return salida;
  };
  const medidas = Buffer.alloc(13);
  medidas.writeUInt32BE(ancho, 0);
  medidas.writeUInt32BE(alto, 4);
  medidas.set([2, 3, 0, 0, 0], 8); // 2 bits por píxel, con paleta
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloque('IHDR', medidas),
    bloque('PLTE', Buffer.from(paleta.flatMap((c) => c.slice(0, 3)))),
    bloque('tRNS', Buffer.from(paleta.map((c) => c[3]))),
    bloque('IDAT', deflateSync(filas, { level: 9 })),
    bloque('IEND', Buffer.alloc(0)),
  ]);
}
