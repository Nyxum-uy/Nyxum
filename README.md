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
npm run go-live   # rearma dist/ cada vez que guardás, para verlo con "Go Live" (ver abajo)
npm test          # pruebas con Playwright (desktop 1440px y mobile 390px)
npm run grano     # regenera src/assets/grano.png (textura de grano del hero)
npm run imagenes  # regenera la vista previa para compartir y el ícono para iPhone (public/)
```

`npm run preview` manda la misma Content-Security-Policy que Netlify (la lee de `netlify.toml`),
así las pruebas detectan cualquier cosa que la CSP bloquearía en producción.

Las pruebas guardan capturas en `capturas/` para revisarlas (esa carpeta no se sube al repo).

### Verlo con "Go Live" (Live Server)

"Go Live" no puede mostrar los archivos fuente tal cual (el navegador no sabe leer los `import` de CSS
ni las librerías de `node_modules`): sin Vite, la página sale sin estilos. Por eso `.vscode/settings.json`
le indica a Live Server que muestre `dist/`, el sitio ya armado.

1. En una terminal de VS Code: `npm run go-live` (dejala abierta; rearma `dist/` cada vez que guardás).
2. Tocá **Go Live**. Cada vez que guardes un cambio, la página se recarga sola con la versión nueva.

El formulario no envía desde Go Live (eso lo hace Netlify ya publicado); para probarlo está `npm test`.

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
  js/interacciones.js       lo que responde al mouse, al tocar y al scroll: asterisco, "Nexus", botones, tarjetas, navegación
  js/al-acercarse.js        arma cada sección recién cuando se está por ver
  js/hero-shader.js         fondo vivo del hero y de la banda (WebGL 2); carga último y se retira solo si el equipo no da
  shaders/degradado.*       el shader del degradado de marca (modo hero y modo banda)
  assets/asterisco.svg      el asterisco de 8 puntas
  assets/iconos/            íconos de línea propios
  assets/grano.png          textura de grano (generada por scripts/generar-grano.mjs)
public/                     favicon, ícono para iPhone, vista previa para compartir y robots.txt
scripts/                    scripts de apoyo
tests/                      pruebas de Playwright
```

## Publicación en Netlify

El sitio se publica en Netlify (plan gratis), conectado a este repo: cada push a `main` publica una versión nueva.
No hay claves ni datos sensibles en el código; Netlify no necesita ninguna variable de entorno.

**La primera vez:**

1. Subir el repo a GitHub (`git push`).
2. En Netlify: **Add new site → Import an existing project → GitHub** y elegir este repo.
   El comando (`npm run build`), la carpeta (`dist`) y las cabeceras de seguridad ya están en `netlify.toml`;
   la versión de Node la toma de `.nvmrc`. Tocar **Deploy**.
3. **Formulario:** en *Site configuration → Forms*, tocar **Enable form detection** (en los sitios nuevos viene apagado)
   y volver a publicar (*Deploys → Trigger deploy*). Después, en *Forms → Form notifications*, agregar un aviso por mail
   a somosnexus.uy@gmail.com para enterarse de cada mensaje.
4. Probar el formulario en el sitio publicado y ver que el mensaje llegue (en *Forms → contacto*).
5. **Dominio propio (cuando lo tengan):** en *Domain management* agregar el dominio y volver a publicar.
   La dirección completa que usan el canonical y la vista previa al compartir sale de la variable `URL` de Netlify,
   así que se actualiza sola en esa publicación.

**Antes de difundir el link:**

- Revisar la política de privacidad con alguien que sepa y completar los `[datos pendientes]`.
- Mirar la vista previa del link pegándolo en un chat de WhatsApp.

La imagen de la vista previa (`public/og-nexus.jpg`) y el ícono para iPhone (`public/apple-touch-icon.png`)
se generan con `npm run imagenes`; hay que volver a correrlo solo si cambia el logo o el eslogan.
