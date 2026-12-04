# Nexus\* · sitio web

Lo repetitivo, resuelto. One-page de Nexus hecho con Vite, HTML, CSS y JavaScript (sin frameworks).
El brief completo y las fases de trabajo están en [CLAUDE.md](CLAUDE.md).

## Requisitos

- Node 26 (la versión está en `.nvmrc`; Netlify usa la misma).

## Comandos

```bash
npm install                       # instalar dependencias (la primera vez)
npx playwright install chromium   # navegador para las pruebas (la primera vez)

npm run dev       # servidor local con recarga en vivo → http://localhost:5173
npm run build     # genera el sitio final en dist/
npm run preview   # sirve dist/ para verlo como va a quedar publicado
npm test          # pruebas con Playwright (desktop 1440px y mobile 390px)
npm run grano     # regenera src/assets/grano.png (textura de grano del hero)
```

`npm run preview` manda la misma Content-Security-Policy que Netlify (la lee de `netlify.toml`),
así las pruebas detectan cualquier cosa que la CSP bloquearía en producción.

Las pruebas guardan capturas en `capturas/` para revisarlas (esa carpeta no se sube al repo).

## Estructura

```
index.html                  página principal
politica-de-privacidad.html
netlify.toml                build y cabeceras de seguridad
src/
  main.js                   entrada del one-page: fuentes, estilos y JS
  legal.js                  entrada liviana de la política de privacidad
  styles/tokens.css         colores, tipografía, espacios y movimiento
  styles/base.css           reset y estilos globales
  styles/componentes.css    botones, vidrio, borde degradé, mini-interfaces
  styles/iconos.css         un ícono por clase (.icono--mail, etc.)
  styles/secciones/         un CSS por sección
  js/nav.js, formulario.js  menú y formulario (livianos, cargan siempre)
  js/movimiento.js          entrada del movimiento: se descarga aparte y no con movimiento reducido
  js/scroll.js              scroll suave (Lenis) sincronizado con ScrollTrigger
  js/asterisco-scroll.js    "Del caos al nexo": sección fijada donde los círculos forman el asterisco
  js/reveals.js             textos que aparecen (data-revelar en el HTML) y parallax
  js/ui-mocks.js            mini-interfaces animadas
  js/al-acercarse.js        arma cada sección recién cuando se está por ver
  js/hero-shader.js         fondo vivo del hero y de la banda (WebGL 2); carga último y se retira solo si el equipo no da
  shaders/degradado.*       el shader del degradado de marca (modo hero y modo banda)
  assets/asterisco.svg      el asterisco de 8 puntas
  assets/iconos/            íconos de línea propios
  assets/grano.png          textura de grano (generada por scripts/generar-grano.mjs)
public/                     favicon y robots.txt
scripts/                    scripts de apoyo
tests/                      pruebas de Playwright
```

## Publicación

Netlify (plan gratis) conectado a este repo: una vez conectado (Fase 5), cada push a `main` publica el sitio.
El formulario usa Netlify Forms. No hay claves ni datos sensibles en el código.
