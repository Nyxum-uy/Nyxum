# Nyxum\* · sitio web

Lo repetitivo, resuelto. Sitio de Nyxum hecho con Vite, HTML, CSS y JavaScript (sin frameworks).
El sitio publicado es **https://nyxum.uy** y se actualiza subiendo un zip al hosting
([cómo publicarlo](#publicación-en-nyxumuy-la-principal)).
El brief completo y las fases de trabajo están en [CLAUDE.md](CLAUDE.md).

## Páginas

| Dirección | Archivo | Qué tiene |
|---|---|---|
| `/` | `index.html` | Hero, del caos al nexo, manifiesto, la demo en 48 horas, "Cómo trabajamos" y "Qué automatizamos" en corto (se abren ahí mismo, con una animación que se maneja), para quién, seguridad (con una escena animada por compromiso), banda |
| `/como-trabajamos/` | `como-trabajamos/index.html` | Las 4 tarjetas, el proceso paso a paso (con la demo) y preguntas frecuentes |
| `/que-automatizamos/` | `que-automatizamos/index.html` | Cinta de tareas y los 4 ejemplos con sus mini-interfaces (cada uno lleva a su página) |
| `/que-automatizamos/reservas-y-turnos/` y las otras 3 | `que-automatizamos/<servicio>/index.html` | Una página por servicio (reservas y turnos, reportes automáticos, mails y mensajes, planillas y stock): la mini-interfaz, el problema, cómo lo resolvemos, preguntas frecuentes y links a las otras. Comparten `src/paginas/servicio.js` |
| `/nosotros/` | `nosotros/index.html` | Quiénes somos: el nombre, cómo pensamos y las personas (link en el footer) |
| `/contacto/` | `contacto/index.html` | Formulario (en nyxum.uy lo manda `public/enviar.php`) y qué pasa después |
| `/revision/` | `revision/index.html` | Interna: confirmamos que revisamos un pedido (se llega desde el mail). No va a los buscadores |
| `/reunion/` | `reunion/index.html` | La demo: elegir día y hora, cambiar o cancelar (se llega desde los mails). No va a los buscadores |
| (cualquier otra) | `404.html` | Página no encontrada (en nyxum.uy la muestra `public/.htaccess`) |

La navegación, el footer y el cierre ("Contanos qué te frena") son iguales en todas: están una sola vez
en `src/parciales/` y Vite los pega en cada página al armar (`<!-- parcial: nav -->` en el HTML).
El link de la página en la que estás queda marcado solo (`aria-current`).

Para sumar una página: crear su HTML (copiando una interior, con su `<!-- parcial: datos-empresa -->`), su entrada
en `src/paginas/`, y agregarla a `PAGINAS` en `vite.config.js` (entra sola al mapa del sitio, con la fecha de su
último commit).

## Requisitos

- Node 26 (la versión está en `.nvmrc`; Netlify usa la misma).

## Comandos

```bash
npm install                       # instalar dependencias (la primera vez)
npx playwright install chromium webkit firefox   # navegadores para las pruebas (la primera vez)

npm run dev       # servidor local con recarga en vivo → http://localhost:5173
npm run build     # genera el sitio final en dist/
npm run preview   # sirve dist/ para verlo como va a quedar publicado
npm run go-live   # rearma dist/ cada vez que guardás, para verlo con "Go Live" (ver abajo)
npm test          # pruebas con Playwright en compu y celulares (ver abajo)
npm run test:fluidez  # mide los cuadros por segundo al recorrer cada página (de a una, tarda ~5 min)
npm run zip -- 6  # arma el sitio para nyxum.uy y lo deja en Descargas, en un zip con ese número (ver "Publicación")
npm run grano     # regenera src/assets/grano.png (textura de grano del hero)
npm run imagenes  # regenera la vista previa para compartir y los íconos en PNG e ICO (public/)
npm run imagenes -- correo   # solo las de los mails: fondo que se mueve, logo y títulos animados (public/correo/)
```

`npm run preview` manda la misma Content-Security-Policy que Netlify (la lee de `netlify.toml`),
así las pruebas detectan cualquier cosa que la CSP bloquearía en producción.

Las pruebas guardan capturas en `capturas/` para revisarlas (esa carpeta no se sube al repo).

**Dónde se prueba** (`playwright.config.js`): Chrome/Edge, Safari y Firefox en compu (1440 px), iPhone 15,
iPhone SE, Android (Pixel 7) y un Android angosto (320 px). Además, notebook de Windows (1366), MacBook Air (1280),
monitor (1920), tablet y celulares acostados. Para correr uno solo: `npx playwright test --project=iphone`.
En Android la prueba de fluidez frena el procesador 4 veces, para parecerse a un celular de gama media.
Las pruebas arman el sitio en `dist-pruebas/`, así se pueden correr con `npm run go-live` abierto.

- **`windows`**: laptop con Windows típica (1920 × 1080 con el zoom del sistema en 125%), con las barras de
  scroll ocupando lugar, la ruedita de a saltos de 100 px y el zoom en 150% (`tests/windows.spec.js`).
- **`github-pages`** y **`github-pages-iphone`**: el sitio armado para `/Nyxum/`, como lo publica el workflow,
  en `dist-pruebas-pages/` (puerto 4174): links, estilos, fuentes y páginas (`tests/github-pages.spec.js`).
- **Pantallas de 120, 144 y 240 Hz** (`tests/alta-frecuencia.spec.js`, va con `npm run test:fluidez`): compara el
  sitio a 60 Hz con un Chrome sin límite de cuadros; el scroll, la cinta y el fondo se tienen que mover igual.
- **Mails y agenda** (`tests/agenda.spec.js`): el recorrido completo, hasta cuándo se puede cambiar, los recordatorios y capturas de los mails.
  Necesita PHP 8.1 o más en la compu; si no hay, se saltea. Si `php` no está en el PATH:
  `PHP=/ruta/a/php npx playwright test tests/agenda.spec.js --project=desktop`. No manda mails de verdad.
- **Firefox** no arranca en macOS 27 (falla el Firefox de Playwright, no el sitio): en la Mac se saltea.
  En Windows sí anda: `npx playwright test --project=desktop-firefox`.

Funciona igual en Windows y en Mac. El MCP de Playwright para Claude Code (`.mcp.json`) se arranca con
`node` desde `node_modules`, así no depende de `cmd` (Windows) ni de la terminal de Mac: solo hace falta `npm install`.

### Verlo con "Go Live" (Live Server)

"Go Live" no puede mostrar los archivos fuente tal cual (el navegador no sabe leer los `import` de CSS
ni las librerías de `node_modules`): sin Vite, la página sale sin estilos. Por eso `.vscode/settings.json`
le indica a Live Server que muestre `dist/`, el sitio ya armado.

1. En una terminal de VS Code: `npm run go-live` (dejala abierta; rearma `dist/` cada vez que guardás).
2. Tocá **Go Live**. Cada vez que guardes un cambio, la página se recarga sola con la versión nueva.

El formulario no envía desde Go Live (eso lo hace el hosting de nyxum.uy); para probarlo está `npm test`.

Si cambia `vite.config.js` (por ejemplo, al sumar una página), hay que cortar `npm run go-live`
(Ctrl + C) y volver a correrlo: la configuración se lee solo al arrancar.

## Estructura

```
index.html, como-trabajamos/, que-automatizamos/ (y una carpeta por servicio), nosotros/, contacto/,
revision/, reunion/, 404.html
netlify.toml                build y cabeceras de seguridad
vite.config.js              lista de páginas, parciales, mapa del sitio y robots.txt
src/
  comun.js                  lo de todas las páginas: fuentes, estilos base, navegación y arranque del movimiento
  paginas/*.js              entrada de cada página: suma los estilos y el JS de sus secciones
  parciales/                navegación, footer, cierre y datos-empresa (datos estructurados para buscadores), compartidos
  styles/tokens.css         colores, tipografía, espacios y movimiento
  styles/base.css           reset y estilos globales
  styles/componentes.css    botones, vidrio, borde degradé, mini-interfaces
  styles/iconos.css         un ícono por clase (.icono--mail, etc.)
  styles/transiciones.css   el paso suave de una página a otra (View Transitions)
  styles/cursor.css         el cursor con el asterisco
  styles/secciones/         un CSS por sección (cabecera.css: la de las páginas interiores)
  js/nav.js, formulario.js  menú y formulario (livianos, cargan siempre)
  js/cinta.js               la cinta de tareas de "Qué automatizamos" y su botón de pausa
  js/explicadores.js        inicio: los renglones que se abren ahí mismo, el recorrido de los pasos (se toca o se
                            arrastra el asterisco) y el comparador "A mano" / "Automático". Sin GSAP: anda desde el arranque
  js/agenda.js              /revision/ y /reunion/: el calendario de turnos, confirmar, cambiar y cancelar
  js/movimiento.js          entrada del movimiento: se descarga aparte y no con movimiento reducido
  js/scroll.js              scroll suave (Lenis) sincronizado con ScrollTrigger
  js/asterisco-scroll.js    "Del caos al nexo": sección fijada donde los círculos forman el asterisco
  js/demo.js                el reloj de 0 a 48 horas de la demo, atado al scroll
  js/proceso.js             el paso a paso de "Cómo trabajamos": la línea se llena y cada etapa se enciende
  js/reveals.js             textos que aparecen (data-revelar en el HTML) y parallax
  js/ui-mocks.js            mini-interfaces animadas
  js/seguridad.js           las escenas de "Tus datos, cuidados": permisos, el mensaje que va y vuelve, la galleta tachada
  js/interacciones.js       lo que responde al mouse, al tocar y al scroll: asterisco, "Nyxum", botones, tarjetas, navegación
  js/cursor.js              el cursor con el asterisco (solo con mouse y con movimiento; en los campos vuelve el de siempre)
  js/al-acercarse.js        arma cada sección recién cuando se está por ver
  js/hero-shader.js         fondo vivo del hero, de las cabeceras y de la banda (WebGL 2); arranca con el primer gesto y se retira solo si el equipo no da
  js/shader-worker.js       en Chrome y Edge el fondo vivo se dibuja en otro hilo (un worker): no traba el scroll ni el cursor
  js/shader-dibujo.js       el dibujo en sí (lo usa el worker, o la página en Firefox y Safari)
  shaders/degradado.*       el shader del degradado de marca (modo hero y modo banda; cada página con su color al frente)
  assets/asterisco.svg      el asterisco de 8 puntas
  assets/iconos/            íconos de línea propios
  assets/grano.png          textura de grano (generada por scripts/generar-grano.mjs)
public/                     favicon (SVG, PNG e ICO), ícono para iPhone, logo para buscadores (512 px), vista previa para
                            compartir y lo que usa solo el hosting: .htaccess, enviar.php, agenda.php y servidor/
  correo/                   las imágenes y fuentes de los mails (las arma scripts/imagenes-correo.mjs)
  servidor/                 el PHP de los mails y la agenda (cerrado desde la web)
docs/                       mails y agenda, Brevo y el borrador de la política de privacidad
scripts/                    scripts de apoyo
tests/                      pruebas de Playwright
```

`sitemap.xml` y `robots.txt` no están en el repo: los genera el build con la dirección del sitio.

## Publicación en nyxum.uy (la principal)

El sitio está en **https://nyxum.uy**, en un hosting Apache con PHP (Bluehost). **No se actualiza con el push:** hay
que armar un zip y subirlo a mano.

1. Hacer primero el commit: las fechas del mapa del sitio salen del último commit de cada página.
2. Con `npm run go-live` cerrado (también escribe en `dist/`), correr `npm run zip -- 6`, con el número que siga.
   Arma el sitio con `URL=https://nyxum.uy` (la dirección del canonical, la vista previa al compartir y el mapa del
   sitio) y sin `BASE`, revisa que no falte nada y deja `nyxum-uy-web-v6.zip` en Descargas.
3. En el administrador de archivos del hosting, subirlo a la carpeta del sitio y extraerlo ahí, pisando lo anterior.
   Extraer no borra archivos viejos: si se saca una página, hay que borrar su carpeta a mano o redirigirla en `.htaccess`.
4. Entrar a https://nyxum.uy y mandar un mensaje de prueba por el formulario.

Mejor no comprimir `dist/` a mano en Windows: el zip puede salir con rutas o permisos que el hosting no acepta
(el detalle está en `scripts/armar-zip.mjs`).

Estos archivos de `public/` son solo para este hosting:

- **`enviar.php`**: recibe el formulario, guarda el pedido y manda dos mails: a nosotros y al cliente. Si cambian los
  campos obligatorios de `contacto/index.html`, hay que cambiarlos también ahí.
- **`agenda.php`** y **`servidor/`**: la agenda de demos, los mails y los recordatorios. Cómo funciona, qué hay que
  configurar en el hosting y cómo cambiar horarios o bloquear días está en [docs/agenda.md](docs/agenda.md).
- **`.htaccess`**: https, página 404, envío del formulario (los POST a `/` y `/contacto/` van a `enviar.php`) y cabeceras de seguridad.
  También pide que las páginas no se guarden (`Cache-Control: no-cache`): adelante del hosting está Cloudflare, que si no
  sigue mostrando la versión anterior un rato después de subir un zip.
  La Content-Security-Policy tiene que ser igual a la de `netlify.toml`, que es la que revisan las pruebas.

## Publicación en GitHub Pages (copia de prueba)

La copia de prueba está en **https://nyxum-uy.github.io/Nyxum/**. GitHub Pages no sabe armar el sitio: si publica los
archivos del repo tal cual, sale sin estilos ni animaciones. Por eso lo publica un workflow
(`.github/workflows/github-pages.yml`): cada vez que se sube algo a `main`, arma el sitio con Vite y publica `dist/`.
Se puede seguir en la pestaña **Actions** del repo (tarda un par de minutos).

**La primera vez:** en el repo, *Settings → Pages → Build and deployment → Source*: elegir **GitHub Actions**
(si queda en "Deploy from a branch", sigue mostrando los archivos sin armar).

Como el sitio vive en la carpeta `/Nyxum/`, el workflow le pasa a Vite `BASE=/Nyxum/` y Vite se la agrega a
scripts, estilos, fuentes e imágenes; `vite.config.js` se la agrega a los links entre páginas. En la compu y en
nyxum.uy, `BASE` no se usa y todo queda en la raíz, como siempre.

**Lo que no anda en GitHub Pages:**

- **El formulario de contacto no envía y la agenda no abre.** GitHub Pages no ejecuta PHP: al enviar aparece el aviso de error con el
  mail para escribir directo.
- **Sin cabeceras de seguridad** (la Content-Security-Policy y las demás de `netlify.toml`): GitHub Pages no deja
  configurarlas.
- **`robots.txt` no cuenta:** Google solo lo lee en la raíz del dominio, no en `/Nyxum/`.

## Publicación en Netlify (alternativa, hoy no se usa)

Si algún día se publica en Netlify (plan gratis), se conecta a este repo y cada push a `main` publica una versión nueva.
`netlify.toml` hace falta igual: de ahí sacan la Content-Security-Policy el build y las pruebas.
No hay claves ni datos sensibles en el código; Netlify no necesita ninguna variable de entorno.

**La primera vez:**

1. Subir el repo a GitHub (`git push`).
2. En Netlify: **Add new site → Import an existing project → GitHub** y elegir este repo.
   El comando (`npm run build`), la carpeta (`dist`) y las cabeceras de seguridad ya están en `netlify.toml`;
   la versión de Node la toma de `.nvmrc`. Tocar **Deploy**.
3. **Formulario:** en *Forms*, tocar **Enable form detection** (en los sitios nuevos viene apagado)
   y volver a publicar (*Deploys → Trigger deploy*).
4. **Que cada mensaje llegue a somosnyxum.uy@gmail.com:** en *Forms → Submission notifications* tocar
   **Add notification → Email notification**, elegir el evento *New form submission*, poner
   somosnyxum.uy@gmail.com y el formulario *contacto*, y guardar.
   - Si esa cuenta de Gmail no es la que se usa para entrar a Netlify, Netlify le manda un mail de confirmación:
     hay que abrirlo y confirmar (hasta entonces no llega ningún aviso). Mirar también en *Spam*.
   - Los avisos llegan desde formresponses@netlify.com con el asunto "Nuevo mensaje desde la web de Nyxum"
     (sale del campo oculto `subject` del formulario). Al tocar **Responder** en Gmail, la respuesta va directo
     al mail que dejó la persona (Netlify lo toma del campo `email`).
   - Conviene armar un filtro en Gmail para que esos avisos nunca vayan a *Spam* (de: formresponses@netlify.com).
5. Probar el formulario en el sitio publicado y ver que el mensaje llegue al Gmail (y en *Forms → contacto*).
5. **Dominio propio (cuando lo tengan):** en *Domain management* agregar el dominio y volver a publicar.
   La dirección completa que usan el canonical y la vista previa al compartir sale de la variable `URL` de Netlify,
   así que se actualiza sola en esa publicación.

**Antes de difundir el link:**

- Mirar la vista previa del link pegándolo en un chat de WhatsApp.

La imagen de la vista previa (`public/og-nyxum.jpg`), el ícono para iPhone (`public/apple-touch-icon.png`) y el logo
para buscadores (`public/logo-nyxum.png`) y el ícono de la pestaña en PNG e ICO (`public/favicon.png` y
`public/favicon.ico`, porque Google no acepta SVG) se generan con `npm run imagenes`; hay que volver a correrlo solo si cambia el logo o el eslogan.

## Buscadores (SEO)

Lo técnico ya está resuelto en el código: título y descripción propios en cada página, canonical, Open Graph,
`sitemap.xml` con fechas, `robots.txt`, datos estructurados (la empresa y el sitio en todas las páginas, la ruta
de cada página, cada servicio y las preguntas frecuentes) y una página por servicio con texto propio.

Las pruebas revisan que los datos estructurados sean JSON válido y que las preguntas frecuentes declaradas sean
las mismas que se ven: **si cambian una pregunta en la página, cambiarla también en el bloque `ld+json` de arriba**.

**Pendiente (no se resuelve con código):**

- [x] **Dominio propio:** nyxum.uy.
- [x] **Google Search Console:** nyxum.uy verificado, mapa del sitio enviado y portada indexada.
- [ ] **Ícono en los resultados de Google:** publicar la versión con `favicon.png` y pedir la indexación de la portada
      en Search Console. Puede tardar de días a semanas.
- [ ] **Bing Webmaster Tools:** se puede importar desde Search Console.
- [ ] **Mirar qué busca la gente:** a las semanas, ver en *Rendimiento* (Search Console) qué buscó la gente que
      llegó, y ajustar títulos y textos con eso.
- [ ] **Perfil de Empresa de Google**, como "empresa de zona de servicio" (sin mostrar dirección), con el mismo
      nombre, web y mail del sitio. Es lo que más pesa para búsquedas como "automatización Montevideo".
- [ ] **Confirmar las herramientas** que nombran las páginas de servicio (Google Calendar, Excel, Google Sheets,
      WhatsApp): solo tienen que quedar las que de verdad usamos. Están marcadas con `CONFIRMAR` en cada HTML.
- [ ] **Completar `/nosotros/`**: apellido, rol y una frase de cada uno (`[dato pendiente]`).
- [ ] **Caso real** (La Cocina de Pedro, si da permiso): una página con el problema, la solución y el resultado
      es el mejor contenido que puede tener el sitio.

