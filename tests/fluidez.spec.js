import { mkdirSync, writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { vigilar, CAPTURAS } from './utilidades.js';

// Fluidez: se recorre cada página como una persona y se mide cuánto tarda cada cuadro.
// A 60 cuadros por segundo cada cuadro dura ~16,7 ms; un "tirón" que se nota es un cuadro
// de más de 50 ms (se saltearon 2 o más).
//
// En Android se frena el procesador 4 veces (como hace Lighthouse) para parecerse a un
// celular de gama media. En iPhone no se puede frenar (WebKit no lo permite): se mide tal cual.
//
// Se corren aparte y de a una (npm run test:fluidez): con otras pruebas en paralelo la
// compu está ocupada y los cuadros salen más lentos de lo que son.
//
// Los resultados quedan en capturas/fluidez/<dispositivo>-<página>.json para compararlos.

const PAGINAS = [
  { ruta: '/', nombre: 'inicio' },
  { ruta: '/como-trabajamos/', nombre: 'como-trabajamos' },
  { ruta: '/que-automatizamos/', nombre: 'que-automatizamos' },
  { ruta: '/contacto/', nombre: 'contacto' },
  { ruta: '/reunion/', nombre: 'reunion' },
];

const TIRON_MS = 50;

/** Empieza a anotar la duración de cada cuadro. */
const empezar = (page) =>
  page.evaluate(() => {
    window.__cuadros = [];
    window.__midiendo = true;
    let anterior;
    const anotar = (t) => {
      if (!window.__midiendo) return;
      if (anterior !== undefined) window.__cuadros.push(t - anterior);
      anterior = t;
      requestAnimationFrame(anotar);
    };
    requestAnimationFrame(anotar);
  });

/** Deja de anotar y resume: cuadros por segundo, el peor cuadro y los tirones. */
const terminar = (page) =>
  page.evaluate((tiron) => {
    window.__midiendo = false;
    const c = window.__cuadros;
    const total = c.reduce((a, b) => a + b, 0);
    const orden = [...c].sort((a, b) => a - b);
    const redondo = (n) => Math.round(n * 10) / 10;
    return {
      cuadros: c.length,
      fps: redondo((c.length / total) * 1000),
      medianaMs: redondo(orden[orden.length >> 1]),
      p95Ms: redondo(orden[Math.floor(orden.length * 0.95)]),
      peorMs: redondo(orden[orden.length - 1]),
      tirones: c.filter((d) => d > tiron).length,
      tironesPct: redondo((c.filter((d) => d > tiron).length / c.length) * 100),
    };
  }, TIRON_MS);

/** Baja hasta el final: con la ruedita (Lenis) en la compu, con el dedo en el celular. */
async function bajarTodo(page, conMouse) {
  if (conMouse) {
    const alto = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < alto * 1.1; y += 100) {
      await page.mouse.wheel(0, 100);
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(1200); // Lenis termina de frenar
    return;
  }
  // Un pulgar que arrastra parejo, ~900 px por segundo, hasta abajo
  await page.evaluate(
    () =>
      new Promise((listo) => {
        let ultimo;
        const paso = (t) => {
          const dt = ultimo === undefined ? 16 : t - ultimo;
          ultimo = t;
          window.scrollBy(0, (900 * dt) / 1000);
          const abajo = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
          if (abajo) setTimeout(listo, 800);
          else requestAnimationFrame(paso);
        };
        requestAnimationFrame(paso);
      }),
  );
}

let cdp;
test.beforeEach(async ({ page, browserName, isMobile }) => {
  if (browserName === 'chromium' && isMobile) {
    cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
});

for (const { ruta, nombre } of PAGINAS) {
  test(`fluidez: ${nombre} se recorre sin tirones`, { tag: '@fluidez' }, async ({ page, isMobile }, info) => {
    test.setTimeout(120_000);
    const { errores } = vigilar(page);
    await page.goto(ruta);
    await expect(page.locator('html')).toHaveClass(/con-movimiento/);
    await page.evaluate(() => document.fonts.ready);

    // Primer gesto: arranca el fondo vivo (shader), como cuando entra una persona
    if (isMobile) await page.touchscreen.tap(5, 5).catch(() => {});
    else await page.mouse.move(400, 300);
    await page.waitForTimeout(2500); // entrada del hero y prueba de rendimiento del shader

    // 1) Quieto en el hero, con el fondo vivo andando
    await empezar(page);
    if (!isMobile) for (let i = 0; i < 30; i++) await page.mouse.move(400 + i * 10, 300 + i * 4);
    await page.waitForTimeout(2500);
    const quieto = await terminar(page);
    const shader = await page.locator('html').getAttribute('data-shader');

    // 2) Bajando hasta el final
    await empezar(page);
    await bajarTodo(page, !isMobile);
    const bajando = await terminar(page);

    // Cada prueba puede correr en otro proceso: cada una guarda su propio archivo
    mkdirSync(`${CAPTURAS}/fluidez`, { recursive: true });
    writeFileSync(`${CAPTURAS}/fluidez/${info.project.name}-${nombre}.json`, JSON.stringify({ shader, quieto, bajando }, null, 2));
    info.annotations.push({
      type: 'fluidez',
      description: `${nombre} · shader: ${shader} · quieto ${quieto.fps} fps · bajando ${bajando.fps} fps, peor cuadro ${bajando.peorMs} ms, tirones ${bajando.tirones} (${bajando.tironesPct}%)`,
    });

    expect(errores, 'errores en la consola').toEqual([]);
    // Fluida: casi todos los cuadros a tiempo y ningún congelamiento
    expect(bajando.tironesPct, 'porcentaje de cuadros con tirón al bajar').toBeLessThanOrEqual(isMobile ? 5 : 3);
    expect(bajando.peorMs, 'el peor cuadro al bajar (un congelamiento se nota)').toBeLessThan(isMobile ? 400 : 250);
    expect(quieto.fps, 'cuadros por segundo con el hero quieto').toBeGreaterThanOrEqual(isMobile ? 25 : 45);
  });
}

// La agenda con datos: acá no hay PHP, así que las respuestas del servidor son de mentira.
// Se mide mientras se usa: pasar de mes, elegir día, hora y calendario, y confirmar.
const FIRMA = (rol) => `#t=${rol}.0123456789abcdef.${'a'.repeat(24)}`;

function turnosDeMentira() {
  return Array.from({ length: 14 }, (_, d) => {
    const dia = new Date(Date.UTC(2027, 0, 25 + d)); // cruza de enero a febrero
    return {
      fecha: dia.toISOString().slice(0, 10),
      dia: `${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][dia.getUTCDay()]} ${dia.getUTCDate()} de ${['enero', 'febrero'][dia.getUTCMonth()]}`,
      turnos: Array.from({ length: 18 }, (_, i) => ({ inicio: dia.getTime() / 1000 + (12 + i / 2) * 3600, hora: `${String(9 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}` })),
    };
  });
}

async function servidorDeMentira(page) {
  const base = { nombre: 'Ana', empresa: 'Ejemplo', email: 'ana@ejemplo.com', mensaje: 'Una tarea', recibido: 'lunes 18 de enero a las 10:00', duracion: 30, anticipacion_horas: 48, limite_horas: 12, hoy: '2027-01-22', puede_cambiar: true, reunion: null };
  await page.route('**/agenda.php', (ruta) => {
    const pedido = new URLSearchParams(ruta.request().postData());
    const datos = { ...base, rol: pedido.get('t')[0], revisada: pedido.get('t')[0] !== 'r', turnos: turnosDeMentira() };
    if (pedido.get('accion') === 'confirmar') Object.assign(datos, { revisada: true, revisado: 'lunes 18 de enero a las 11:00', confirmada: true, ya_estaba: false });
    if (pedido.get('accion') === 'agendar') {
      Object.assign(datos, {
        reunion: { inicio: Number(pedido.get('inicio')), cuando: 'martes 2 de febrero, de 10:30 a 11:00 (hora de Uruguay)', dia: 'martes 2 de febrero', hora: '10:30', fin: '11:00', limite: 'lunes 1 de febrero a las 22:30' },
        meet: 'https://meet.google.com/abc-defg-hij',
        calendario: { google: 'https://calendar.google.com/', outlook: 'https://outlook.live.com/', ics: '/agenda.php?accion=ics' },
      });
    }
    return ruta.fulfill({ json: datos });
  });
}

const RECORRIDOS = {
  reunion: async (page, tocar) => {
    for (const boton of ['Mes siguiente', 'Mes anterior', 'Mes siguiente']) await tocar(page.getByRole('button', { name: boton }), 1000);
    await tocar(page.locator('.hoja__pagina .hoja__dia--libre').nth(1), 1000);
    await tocar(page.locator('.agenda__turno').nth(3), 900);
    await tocar(page.locator('.agenda__opcion').last(), 700);
    await tocar(page.locator('.agenda__opcion').last(), 700); // lo saca: acá no hay que abrir nada
    await tocar(page.getByRole('button', { name: 'Confirmar horario' }), 1800);
    await expect(page.locator('.hoja--dia')).toBeVisible();
  },
  revision: async (page, tocar) => {
    await tocar(page.getByRole('button', { name: 'Confirmar revisión' }), 2500);
    await expect(page.getByRole('status')).toContainText('Listo');
  },
};

for (const [nombre, usar] of Object.entries(RECORRIDOS)) {
  test(`fluidez: usar /${nombre}/ no se traba`, { tag: '@fluidez' }, async ({ page, isMobile }, info) => {
    const { errores } = vigilar(page);
    await servidorDeMentira(page);
    await page.goto(`/${nombre}/${FIRMA(nombre === 'reunion' ? 'c' : 'r')}`);
    await expect(page.locator('html')).toHaveClass(/con-movimiento/);
    await expect(page.locator('.agenda__panel')).toBeVisible();
    if (isMobile) await page.touchscreen.tap(5, 5).catch(() => {});
    else await page.mouse.move(400, 300);
    await page.waitForTimeout(2500);

    await empezar(page);
    await usar(page, async (boton, despues) => {
      await (isMobile ? boton.tap() : boton.click());
      await page.waitForTimeout(despues); // se mide la animación entera
    });
    const usando = await terminar(page);

    mkdirSync(`${CAPTURAS}/fluidez`, { recursive: true });
    writeFileSync(`${CAPTURAS}/fluidez/${info.project.name}-usar-${nombre}.json`, JSON.stringify({ usando }, null, 2));
    expect(errores, 'errores en la consola').toEqual([]);
    expect(usando.tironesPct, 'porcentaje de cuadros con tirón').toBeLessThanOrEqual(isMobile ? 5 : 3);
    expect(usando.peorMs, 'el peor cuadro').toBeLessThan(isMobile ? 400 : 250);
  });
}
