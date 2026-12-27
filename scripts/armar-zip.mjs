// Arma el sitio para https://nyxum.uy y lo deja en un zip listo para subir al hosting.
//
// Uso: npm run zip -- 6   →   Descargas/nyxum-uy-web-v6.zip
//
// El zip se escribe acá, sin programas aparte, porque los de Windows fallan en algo que en
// el hosting (Linux) importa: Compress-Archive puede poner las rutas con "\" y tar deja los
// archivos con permiso de escritura para todos, y así el servidor puede negarse a correr enviar.php.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { build } from 'vite';

const SITIO = 'https://nyxum.uy';
const EN_LA_RAIZ = [
  'index.html', '404.html', '.htaccess', 'enviar.php', 'favicon.png', 'favicon.ico', 'favicon.svg',
  // La agenda de demos y los mails
  'agenda.php', 'revision/index.html', 'reunion/index.html', 'correo/fondo.gif', 'correo/fondo.jpg', 'correo/grano.png', 'correo/linea.gif', 'correo/logo.png',
  'servidor/.htaccess', 'servidor/nucleo.php', 'servidor/calendario.php', 'servidor/correos.php', 'servidor/titulos.json',
  'servidor/reuniones.php', 'servidor/recordatorios.php',
];

const version = process.argv[2];
if (!/^\d+$/.test(version ?? '')) throw new Error('Falta el número de versión. Por ejemplo: npm run zip -- 6');
const destino = join(homedir(), 'Downloads', `nyxum-uy-web-v${version}.zip`);
if (existsSync(destino)) throw new Error(`Ya existe ${destino}: usá el número que sigue.`);

// vite.config.js las lee al arrancar. Sin BASE: el sitio va en la raíz del dominio
process.env.URL = SITIO;
delete process.env.BASE;
const raiz = resolve(import.meta.dirname, '..');
await build({ root: raiz });

const dist = resolve(raiz, 'dist');
const archivos = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entrada) => entrada.isFile())
  // Las copias que a veces deja iCloud en la carpeta ("index 2.html") no van
  .filter((entrada) => !/ \d+(\.\w+)?$/.test(entrada.name))
  .map((entrada) => join(entrada.parentPath, entrada.name))
  .map((ruta) => ({ nombre: relative(dist, ruta).replaceAll('\\', '/'), datos: readFileSync(ruta) }))
  .sort((a, b) => (a.nombre < b.nombre ? -1 : 1));

// Antes de cerrar el zip: que no falte nada y que ninguna dirección apunte a otro lado
const faltan = EN_LA_RAIZ.filter((nombre) => !archivos.some((archivo) => archivo.nombre === nombre));
if (faltan.length) throw new Error(`Faltan en dist/: ${faltan.join(', ')}`);
for (const { nombre, datos } of archivos) {
  if (/\.(html|xml|txt)$/.test(nombre) && /localhost|github\.io/.test(datos.toString())) {
    throw new Error(`${nombre} tiene direcciones que no son de ${SITIO}`);
  }
}

// Formato zip: cada archivo con su encabezado, después el índice y un cierre
const ahora = new Date();
const hora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1);
const fecha = ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();
const PERMISOS = 0o100644; // lo escribe el dueño, los demás solo leen

const partes = [];
const indice = [];
let posicion = 0;
for (const { nombre, datos } of archivos) {
  const comprimido = deflateRawSync(datos, { level: 9 });
  const ruta = Buffer.from(nombre);

  // Lo que comparten el encabezado y el índice
  const comun = Buffer.alloc(26);
  comun.writeUInt16LE(20, 0); // versión del formato
  comun.writeUInt16LE(0x0800, 2); // nombres en UTF-8
  comun.writeUInt16LE(8, 4); // comprimido con deflate
  comun.writeUInt16LE(hora, 6);
  comun.writeUInt16LE(fecha, 8);
  comun.writeUInt32LE(crc32(datos), 10);
  comun.writeUInt32LE(comprimido.length, 14);
  comun.writeUInt32LE(datos.length, 18);
  comun.writeUInt16LE(ruta.length, 22);

  const inicio = Buffer.from([0x50, 0x4b, 0x01, 0x02, 20, 3]); // 3: hecho en Unix, para que valgan los permisos
  const final = Buffer.alloc(14);
  final.writeUInt32LE(PERMISOS * 0x10000, 6);
  final.writeUInt32LE(posicion, 10);
  indice.push(inicio, comun, final, ruta);

  const encabezado = [Buffer.from([0x50, 0x4b, 0x03, 0x04]), comun, ruta, comprimido];
  partes.push(...encabezado);
  posicion += encabezado.reduce((total, parte) => total + parte.length, 0);
}

const cierre = Buffer.alloc(22);
cierre.writeUInt32LE(0x06054b50, 0);
cierre.writeUInt16LE(archivos.length, 8);
cierre.writeUInt16LE(archivos.length, 10);
cierre.writeUInt32LE(indice.reduce((total, parte) => total + parte.length, 0), 12);
cierre.writeUInt32LE(posicion, 16);

writeFileSync(destino, Buffer.concat([...partes, ...indice, cierre]), { flag: 'wx' });
console.log(`✓ ${destino} (${archivos.length} archivos)`);
