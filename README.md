# Nyxum\* · sitio web

Lo repetitivo, resuelto. Sitio de Nyxum hecho con Vite, HTML, CSS y JavaScript (sin frameworks).
El brief completo y las fases de trabajo están en [CLAUDE.md](CLAUDE.md).

## Páginas

| Dirección | Archivo | Qué tiene |
|---|---|---|
| `/` | `index.html` | Hero, del caos al nexo, manifiesto, la demo en 48 horas, "Cómo trabajamos" y "Qué automatizamos" en corto (se abren ahí mismo, con una animación que se maneja), para quién, seguridad (con una escena animada por compromiso), banda |
| `/como-trabajamos/` | `como-trabajamos/index.html` | Las 4 tarjetas, el proceso paso a paso (con la demo) y preguntas frecuentes |
| `/que-automatizamos/` | `que-automatizamos/index.html` | Cinta de tareas y los 4 ejemplos con sus mini-interfaces (cada uno lleva a su página) |
| `/que-automatizamos/reservas-y-turnos/` y las otras 3 | `que-automatizamos/<servicio>/index.html` | Una página por servicio (reservas y turnos, reportes automáticos, mails y mensajes, planillas y stock): la mini-interfaz, el problema, cómo lo resolvemos, preguntas frecuentes y links a las otras. Comparten `src/paginas/servicio.js` |
| `/nosotros/` | `nosotros/index.html` | Quiénes somos: el nombre, cómo pensamos y las personas (link en el footer) |
| `/contacto/` | `contacto/index.html` | Formulario (los mails salen por Brevo, ver [Mails del formulario](#mails-del-formulario-brevo)) y qué pasa después |
| (cualquier otra) | `404.html` | Página no encontrada (Netlify la muestra sola) |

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
npm run grano     # regenera src/assets/grano.png (textura de grano del hero)
npm run imagenes  # regenera la vista previa para compartir y el ícono para iPhone (public/)
npm run correos   # arma los dos mails del formulario con datos de ejemplo en capturas/correos/ (necesita PHP)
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

El formulario no envía desde Go Live (necesita el PHP de Bluehost); para probarlo está `npm test`.

Si cambia `vite.config.js` (por ejemplo, al sumar una página), hay que cortar `npm run go-live`
(Ctrl + C) y volver a correrlo: la configuración se lee solo al arrancar.

## Estructura

```
index.html, como-trabajamos/, que-automatizamos/ (y una carpeta por servicio), nosotros/, contacto/,
404.html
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
public/                     favicon, ícono para iPhone, logo para buscadores (512 px) y vista previa para compartir
public/api/contacto.php     recibe el formulario y manda los dos mails por Brevo (corre en Bluehost)
public/correo/              la cabecera y la fuente que usan esos mails
servidor/brevo.ejemplo.php  modelo de la configuración privada (la clave de Brevo va en Bluehost, nunca acá)
scripts/                    scripts de apoyo
tests/                      pruebas de Playwright (correo-php.spec.js: el PHP de los mails, con un Brevo de mentira)
```

`sitemap.xml` y `robots.txt` no están en el repo: los genera el build con la dirección del sitio.

## Publicación en GitHub Pages (la de ahora)

El sitio está en **https://nyxum-uy.github.io/Nyxum/**. GitHub Pages no sabe armar el sitio: si publica los
archivos del repo tal cual, sale sin estilos ni animaciones. Por eso lo publica un workflow
(`.github/workflows/github-pages.yml`): cada vez que se sube algo a `main`, arma el sitio con Vite y publica `dist/`.
Se puede seguir en la pestaña **Actions** del repo (tarda un par de minutos).

**La primera vez:** en el repo, *Settings → Pages → Build and deployment → Source*: elegir **GitHub Actions**
(si queda en "Deploy from a branch", sigue mostrando los archivos sin armar).

Como el sitio vive en la carpeta `/Nyxum/`, el workflow le pasa a Vite `BASE=/Nyxum/` y Vite se la agrega a
scripts, estilos, fuentes e imágenes; `vite.config.js` se la agrega a los links entre páginas. En la compu y en
Netlify, `BASE` no se usa y todo queda en la raíz, como siempre.

**Lo que no anda en GitHub Pages:**

- **El formulario de contacto no envía.** Lo recibe `api/contacto.php`, y GitHub Pages no corre PHP. Al enviar
  aparece el aviso de error con el mail para escribir directo. Donde anda es en nyxum.uy (Bluehost).
- **Sin cabeceras de seguridad** (la Content-Security-Policy y las demás de `netlify.toml`): GitHub Pages no deja
  configurarlas.
- **`robots.txt` no cuenta:** Google solo lo lee en la raíz del dominio (`nyxum-uy.github.io/robots.txt`), no en
  `/Nyxum/`. El mapa del sitio igual se puede mandar a mano en Search Console:
  `https://nyxum-uy.github.io/Nyxum/sitemap.xml`.

## Mails del formulario (Brevo)

Cuando alguien envía el formulario de `/contacto/`, `api/contacto.php` (en Bluehost) manda dos mails por
[Brevo](https://www.brevo.com):

1. **Aviso a somosnyxum.uy@gmail.com**, con el asunto "Nueva consulta: nombre (empresa)": nombre, empresa, mail y
   la tarea que quiere dejar de hacer. Al tocar **Responder** en Gmail, la respuesta le va directo a la persona.
2. **Confirmación a la persona**, con el asunto "Recibimos tu consulta": que la vamos a revisar y que en un par de
   horas le escribimos. No repite nada de lo que escribió (solo el nombre de pila, si es un nombre de verdad), así
   nadie puede usar el formulario para mandarle mensajes a otro desde nuestra dirección.

Los dos van con los colores y la letra de la marca. La cabecera (`public/correo/cabecera.jpg`, se rearma con
`npm run imagenes -- correo`) y la fuente se cargan desde nyxum.uy. Gmail no carga fuentes propias: ahí los títulos
salen en Helvetica o Arial; en el Mail de iPhone y Mac salen en Bricolage. Para verlos sin mandar nada:
`npm run correos` y abrir `capturas/correos/aviso.html` y `confirmacion.html`.
Los textos están en `public/api/contacto.php` (`nyxum_mail_aviso` y `nyxum_mail_confirmacion`).

**Cuidados que ya trae:**

- La clave de Brevo no está en el repo ni llega al navegador: vive en un archivo privado en Bluehost, fuera de
  `public_html` (`nyxum-privado/brevo.php`, que Git ignora).
- Campo trampa para bots (`bot-field`): si viene lleno, responde "enviado" y no manda nada.
- Solo acepta envíos desde el mismo sitio, con largos máximos en cada campo y el mail validado.
- Topes: 5 envíos por hora desde una misma conexión y 100 por día en total (se cambian en `brevo.php`).
  Para contar, las direcciones IP no se guardan tal cual (solo un código que no se puede revertir) y se borran a
  las 24 horas.
- Si falla el aviso a nosotros, la persona ve el error con el mail para escribir directo (no se pierde la consulta
  en silencio). Si falla solo la confirmación, igual le aparece "enviado", porque a nosotros sí nos llegó.

**Plan gratis de Brevo:** 300 mails por día. Cada consulta usa 2, así que alcanza para unas 150 consultas por día.
Si algún día no alcanza, o quieren sacar el logo de Brevo de los mails, el plan Starter cuesta unos US$ 9 por mes;
cambiar de plan no toca el código.

### Ponerlo en marcha (una sola vez)

1. **Cuenta en Brevo** (gratis) en brevo.com, con somosnyxum.uy@gmail.com. Si Brevo pide activar el envío de
   mails transaccionales, completar lo que pregunta.
2. **Autenticar nyxum.uy** (sin esto los mails van a *Spam* o Brevo cambia el remitente): en Brevo,
   *Settings → Senders, domains & dedicated IPs → Domains → Add a domain*, poner `nyxum.uy` y elegir cargar los
   registros a mano. Cargarlos en Bluehost en *Domains → nyxum.uy → DNS* (o *cPanel → Zone Editor*):
   - El **código de Brevo** (un TXT que empieza con `brevo-code:`).
   - El **DKIM** (uno o dos registros, tal cual los muestra Brevo).
   - El **DMARC**: nyxum.uy **ya tiene uno** (`v=DMARC1; p=none`). No crear otro: **editar ese** y dejarlo como lo
     pide Brevo. Con dos registros DMARC, no vale ninguno.
   - Si Brevo pide SPF, agregar `include:spf.brevo.com` al SPF que ya existe (`v=spf1 ... ~all`), sin crear otro.

   Volver a Brevo y tocar *Authenticate this email domain*. Los cambios de DNS pueden tardar unas horas.
3. **Dirección que envía** (por ejemplo `hola@nyxum.uy`; **está pendiente de elegir**). En Brevo,
   *Senders → Add a sender*, con esa dirección y el nombre "Nyxum". Si Brevo pide confirmarla con un código, crear
   la casilla en Bluehost (*Email → Create*) para recibirlo. Las respuestas no van a esa casilla: van a
   somosnyxum.uy@gmail.com.
4. **Clave de la API:** en Brevo, *SMTP & API → API Keys → Generate a new API key* (nombre: `nyxum-web`).
   Se ve una sola vez: copiarla directo al paso 5. No mandarla por WhatsApp ni por mail.
5. **Configuración privada:** en Bluehost, *cPanel → File Manager*, en la carpeta de inicio (la que **tiene**
   `public_html`, no adentro), crear la carpeta `nyxum-privado` y adentro el archivo `brevo.php`, copiando
   [servidor/brevo.ejemplo.php](servidor/brevo.ejemplo.php) y completando la clave y la dirección del paso 3.
   Permisos del archivo: 600.
6. **PHP:** en *cPanel → MultiPHP Manager*, que nyxum.uy use PHP 7.4 o más nuevo (mejor 8.2 o más).
7. **Publicar:** `npm run build` y subir el contenido de `dist/` a `public_html`, como siempre. Ahora trae dos
   carpetas nuevas: `api/` y `correo/`. En el File Manager, activar *Settings → Show Hidden Files* para que suba
   `correo/.htaccess`. **No borrar el `.htaccess` que ya está en `public_html`**: tiene las cabeceras de seguridad.
8. **Probar:** en nyxum.uy/contacto/, mandar una consulta con un mail propio. Tienen que llegar los dos mails.
   La primera vez, mirar en *Spam* y marcar "No es spam". En Brevo, *Transactional → Logs* muestra cada envío.

### Si algo falla

- **Sale "No pudimos enviar el mensaje":** mirar el archivo `error_log` en `public_html/api/` (o *cPanel → Errors*).
  Las líneas empiezan con "Nyxum contacto:" y dicen qué pasó:
  - `falta nyxum-privado/brevo.php`: el archivo del paso 5 no está en su lugar, o le falta la clave o la dirección.
  - `Brevo respondió 401` con `unrecognised IP address`: Brevo bloquea la clave cuando la usa una dirección nueva.
    En Brevo, *Security → Authorised IPs*, autorizar la IP que figura en el mensaje (la del servidor de Bluehost).
  - `Brevo respondió 401` sin eso: la clave está mal copiada.
  - `Brevo respondió 400` que habla del `sender`: la dirección del paso 3 no está validada en Brevo.
- **Llega el aviso pero no la confirmación:** en *Transactional → Logs* de Brevo se ve si el mail de la persona
  rebotó (por ejemplo, si lo escribió mal).
- **Llegan a Spam:** revisar que nyxum.uy figure como autenticado en Brevo.

Las pruebas (`tests/correo-php.spec.js`) prueban el PHP de verdad contra un Brevo de mentira: los dos mails, el
campo trampa, los datos mal cargados, los topes, otros sitios y las fallas de Brevo. Necesitan PHP en la compu
(`winget install PHP.PHP.NTS.8.2` en Windows, `brew install php` en Mac); si no está, se saltean.

## Publicación en Netlify

> **Hoy el sitio está en Bluehost (nyxum.uy).** Netlify no corre PHP: si vuelven a publicar ahí, el formulario
> no envía hasta pasar `api/contacto.php` a una función de Netlify.

El sitio se puede publicar en Netlify (plan gratis), conectado a este repo: cada push a `main` publica una versión nueva.
No hay claves ni datos sensibles en el código; Netlify no necesita ninguna variable de entorno.

**La primera vez:**

1. Subir el repo a GitHub (`git push`).
2. En Netlify: **Add new site → Import an existing project → GitHub** y elegir este repo.
   El comando (`npm run build`), la carpeta (`dist`) y las cabeceras de seguridad ya están en `netlify.toml`;
   la versión de Node la toma de `.nvmrc`. Tocar **Deploy**.
3. **Dominio propio (cuando lo tengan):** en *Domain management* agregar el dominio y volver a publicar.
   La dirección completa que usan el canonical y la vista previa al compartir sale de la variable `URL` de Netlify,
   así que se actualiza sola en esa publicación.

**Antes de difundir el link:**

- Mirar la vista previa del link pegándolo en un chat de WhatsApp.

La imagen de la vista previa (`public/og-nyxum.jpg`), el ícono para iPhone (`public/apple-touch-icon.png`) y el logo
para buscadores (`public/logo-nyxum.png`) se generan con `npm run imagenes`; hay que volver a correrlo solo si cambia el logo o el eslogan.

## Buscadores (SEO)

Lo técnico ya está resuelto en el código: título y descripción propios en cada página, canonical, Open Graph,
`sitemap.xml` con fechas, `robots.txt`, datos estructurados (la empresa y el sitio en todas las páginas, la ruta
de cada página, cada servicio y las preguntas frecuentes) y una página por servicio con texto propio.

Las pruebas revisan que los datos estructurados sean JSON válido y que las preguntas frecuentes declaradas sean
las mismas que se ven: **si cambian una pregunta en la página, cambiarla también en el bloque `ld+json` de arriba**.

**Pendiente (no se resuelve con código):**

- [ ] **Dominio propio antes de difundir**, idealmente `.uy`, configurado como dominio principal en Netlify.
      Mudarse después obliga a Google a volver a aprender todas las direcciones.
- [ ] **Google Search Console** (y Bing Webmaster Tools): verificar el dominio y mandar `/sitemap.xml`.
      A las semanas, mirar en *Rendimiento* qué buscó la gente que llegó, y ajustar títulos y textos con eso.
- [ ] **Perfil de Empresa de Google**, como "empresa de zona de servicio" (sin mostrar dirección), con el mismo
      nombre, web y mail del sitio. Es lo que más pesa para búsquedas como "automatización Montevideo".
- [ ] **Confirmar las herramientas** que nombran las páginas de servicio (Google Calendar, Excel, Google Sheets,
      WhatsApp): solo tienen que quedar las que de verdad usamos. Están marcadas con `CONFIRMAR` en cada HTML.
- [ ] **Completar `/nosotros/`**: apellido, rol y una frase de cada uno (`[dato pendiente]`).
- [ ] **Caso real** (La Cocina de Pedro, si da permiso): una página con el problema, la solución y el resultado
      es el mejor contenido que puede tener el sitio.

