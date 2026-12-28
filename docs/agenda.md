# Mails y agenda de demos

**Este repositorio es público: no poner acá claves ni contraseñas.**

## El recorrido

1. Alguien completa el formulario. Nos llega "Nuevo mensaje" y a esa persona, "Recibimos tu mensaje".
2. Tocamos **Confirmar revisión** en nuestro mail y confirmamos en la página que se abre. Al cliente le llega un mail para elegir día y hora.
3. El cliente elige en el almanaque el día y la hora (o toca "Lo antes posible", que marca el primer turno libre) y, si quiere, en qué calendario guardarla (Google, Apple, Outlook u otro): al confirmar se le abre con todo cargado. A los dos nos llega la confirmación, con el link de Meet y los botones para el calendario. El del cliente le pide que responda con un ejemplo de la tarea, para preparar la demo; el nuestro muestra también las próximas demos agendadas. La página cuenta cuánto falta.
4. Un día antes y una hora antes, a los dos nos llega un recordatorio.
5. Cualquiera de los dos puede cambiar o cancelar desde su mail. Al otro le llega el aviso.
   - **El cliente**, hasta 12 horas antes (los mails le piden que avise con 24). Después, la página le dice que nos escriba.
   - **Nosotros**, hasta que empieza, y podemos pasarla a un horario desde una hora en adelante, sin esperar las 48.

Al cambiar el horario, el archivo de Apple corrige el evento que ya estaba. Google Calendar y Outlook crean uno nuevo, y hay que borrar el anterior a mano: el mail lo avisa.

Los links de los mails llevan una firma. Quien tenga el link puede usarlo, así que **no reenvíen a un cliente los mails que nos llegan a nosotros**.

## Qué va en el hosting

En la carpeta personal, **al lado** de `public_html` y no adentro, va una carpeta `nyxum-privado` con un archivo `config.php`:

```php
<?php
return [
    'brevo_clave' => 'ACÁ VA LA CLAVE DE BREVO',
    'meet' => 'https://meet.google.com/xxx-xxxx-xxx',
];
```

Lo demás se crea solo en esa carpeta: `secreto.txt` (la firma de los links; si se borra, dejan de andar los links ya mandados), `agenda.sqlite` (los pedidos y las reuniones) y `limites/`.

Para los recordatorios, en cPanel → **Cron Jobs**, cada 5 minutos (`*/5` en minuto y `*` en el resto). Cambiar USUARIO y CARPETA: es la ruta que muestra el administrador de archivos parado en la carpeta del sitio:

```
/usr/local/bin/php /home/USUARIO/public_html/CARPETA/servidor/recordatorios.php
```

## Cambiar horarios o bloquear días

Se agregan a `config.php`, sin volver a subir el sitio. Lo que no se pone queda como está acá:

```php
    'hora_inicio' => 9,            // primer turno
    'hora_fin' => 18,              // a esta hora termina el último
    'duracion' => 30,              // minutos
    'anticipacion_horas' => 48,    // desde cuándo puede agendar el cliente
    'anticipacion_nosotros_horas' => 1, // y desde cuándo la podemos mover nosotros
    'limite_cambios_horas' => 12,  // hasta cuándo puede cambiar o cancelar el cliente
    'dias_a_mostrar' => 14,
    'dias_bloqueados' => ['2027-01-01', '2027-01-06'],
```

Los mails y la página toman solos esos valores. Quedan escritos a mano "avisanos con 24 horas" y "lunes a domingo" (`public/servidor/correos.php` y `src/js/agenda.js`) y "30 minutos" en `reunion/index.html`.

## La clave de Brevo

Se crea **sin vencimiento** y con acceso **restringido**: solo "Emails transaccionales", en "Todos". Igual caduca si pasa 90 días sin uso; para que no pase, el cron hace una consulta por semana. Si la clave deja de servir, nos llega un aviso por mail: hay que crear otra igual en Brevo (*SMTP y API → Claves API*) y pegarla en `config.php`.

No activar el bloqueo de "IP no autorizadas" para las claves API: Bluehost puede cambiar de dirección y se cortarían los envíos.

## Cambiar el diseño o los textos de los mails

- Los textos y la plantilla están en `public/servidor/correos.php`.
- Los títulos son imágenes animadas, porque Gmail no anima texto. Las palabras y el color están en `public/servidor/titulos.json`; después de cambiarlas hay que correr `npm run imagenes -- correo` y subir el sitio.
- El fondo que se mueve es `correo/fondo.gif` (lento, en bucle), con el grano quieto de `grano.png` encima. La línea finita de abajo es `linea.gif`. Salen del mismo comando.
- Cada imagen va con una marca (`?v=…`) que cambia sola con el archivo, así Gmail y Cloudflare no muestran una copia vieja.
- Los títulos se animan una sola vez. A quien tiene activado "reducir movimiento" en Apple Mail le llegan el título y el fondo quietos.
- Para verlos sin mandar nada: `NYXUM_PRIVADO=/tmp/prueba php tests/php/vista-correos.php /tmp/prueba/vista`.

## Si algo no anda

- **No llega ningún mail del recorrido:** en Brevo, *Transaccional → Registros* muestra cada envío.
- **"Darse de baja" o "Anular la suscripción" en Gmail:** lo agrega Brevo a todos los mails y en el plan gratis no se puede sacar. Si un cliente lo toca, Brevo deja de mandarle mails, también los recordatorios: aparece en Brevo, en *Configuración → Emails transaccionales → Contactos bloqueados*, y conviene escribirle desde Gmail. En nuestra casilla no pasa nada: antes de cada aviso, el sitio la vuelve a habilitar sola.
- **El aviso llega en texto simple y sin botón:** no se pudo guardar el pedido. Revisar que exista `nyxum-privado` y que el PHP del hosting tenga SQLite (`pdo_sqlite`).
- **No llegan los recordatorios:** revisar el cron.

## Datos que se guardan

Nombre, empresa, mail, mensaje y la reunión. Se borran solos al año. El borrador para explicarlo en el sitio está en [politica-de-privacidad.md](politica-de-privacidad.md).
