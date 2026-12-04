// Genera src/assets/grano.png: un mosaico de ruido blanco con transparencia ("grano de película").
// Se usa una imagen en lugar de un filtro SVG (feTurbulence) porque el filtro se calcula píxel
// por píxel en cada dibujado y en Lighthouse mobile costaba ~0,5 s de bloqueo.
//
// Uso: node scripts/generar-grano.mjs
// Es determinístico (misma semilla → mismo archivo), así que se puede regenerar sin cambios.

import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const LADO = 128; // px; se repite en mosaico
const SEMILLA = 18331;
const OPACIDAD_MAXIMA = 110; // de 255

// Generador pseudoaleatorio chico y repetible (mulberry32)
function aleatorio(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const azar = aleatorio(SEMILLA);

// Píxeles en escala de grises + alfa (tipo de color 4): blanco con alfa variable.
// Cada fila empieza con el byte de filtro 0.
const filas = Buffer.alloc((LADO * 2 + 1) * LADO);
for (let y = 0; y < LADO; y++) {
  const inicio = y * (LADO * 2 + 1);
  filas[inicio] = 0;
  for (let x = 0; x < LADO; x++) {
    // Curva al cubo: la mayoría de los puntos casi transparentes y algunos más brillantes
    const alfa = Math.round(azar() ** 3 * OPACIDAD_MAXIMA);
    filas[inicio + 1 + x * 2] = 255;
    filas[inicio + 2 + x * 2] = alfa;
  }
}

function bloque(tipo, datos) {
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(datos.length);
  const tipoYDatos = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
  const control = Buffer.alloc(4);
  control.writeUInt32BE(crc32(tipoYDatos) >>> 0);
  return Buffer.concat([largo, tipoYDatos, control]);
}

const cabecera = Buffer.alloc(13);
cabecera.writeUInt32BE(LADO, 0); // ancho
cabecera.writeUInt32BE(LADO, 4); // alto
cabecera[8] = 8; // bits por canal
cabecera[9] = 4; // escala de grises + alfa
cabecera[10] = 0; // compresión
cabecera[11] = 0; // filtro
cabecera[12] = 0; // sin entrelazado

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  bloque('IHDR', cabecera),
  bloque('IDAT', deflateSync(filas, { level: 9 })),
  bloque('IEND', Buffer.alloc(0)),
]);

const destino = new URL('../src/assets/grano.png', import.meta.url);
writeFileSync(destino, png);
console.log(`grano.png: ${LADO}x${LADO}, ${(png.length / 1024).toFixed(1)} KB`);
