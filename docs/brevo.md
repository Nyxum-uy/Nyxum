# Brevo en nyxum.uy

Notas al 27/12/2026. Actualizar cuando cambie algo. **Este repositorio es público: no poner acá claves ni contraseñas.**

## Hecho

- El dominio `nyxum.uy` quedó autenticado en Brevo, con la opción automática. Se ve en **Configuración → Remitentes, dominio, IP → Dominios**.
- En el DNS de Bluehost quedaron los registros `brevo1._domainkey` y `brevo2._domainkey`.
- No se configuró el subdominio con marca, que es opcional. Por eso Brevo muestra "Sin marca".
- El correo no cambió: los registros MX, SPF y DMARC quedaron como estaban.

## Cómo salen los mails

**Desde la próxima versión del sitio** (la que trae la agenda), los mails salen por Brevo; si Brevo falla o no está la clave, salen con el correo del hosting. Está explicado en [agenda.md](agenda.md).

**Hasta que se suba esa versión:**

No pasa por Brevo. `public/enviar.php` manda cada mensaje con el correo del hosting (Bluehost), desde `web@nyxum.uy` a `somosnyxum.uy@gmail.com`.

## Prueba del formulario (27/12/2026)

Se mandó un mensaje de prueba desde https://nyxum.uy/contacto/ y llegó a **Recibidos** de somosnyxum.uy@gmail.com (no a Spam), desde "Web de Nyxum <web@nyxum.uy>", con nombre, empresa, mail y la tarea. Para avisarnos a nosotros alcanzaba con el correo del hosting; Brevo se suma para los mails a los clientes.

## Cuidado

- No usar `mail.nyxum.uy` para nada de Brevo, aunque Brevo lo recomiende: es el correo de Bluehost y podrían dejar de llegar los mails.
- El sitio no se publica con `git push`: hay que armar el zip y subirlo. Los pasos están en el `README.md`.

## Lo que hablamos el 27/12

1. Stefa pidió terminar de configurar Brevo con la página. Venían "del paso de Bluehost" de una charla anterior que no está guardada en la Mac.
2. Se miró el DNS: lo maneja Bluehost (`ns1` y `ns2.bluehost.com`), no había registros de Brevo y ya existían el SPF y un DMARC `p=none`.
3. Stefa siguió en Brevo, mandando capturas: agregar `nyxum.uy` → dejar vacío el subdominio con marca (Brevo sugería `mail`) → método **Automático** → "Tu dominio se ha autentificado" (puede tardar hasta 48 horas) → en la lista figura "Autentificado" y "Sin marca".
4. Se comprobó el DNS: `brevo1` y `brevo2._domainkey` apuntan a `b1` y `b2.nyxum-uy.dkim.brevo.com`, y lo del correo y la web no cambió. No apareció un registro `brevo-code`, y Brevo igual lo da por autenticado.
5. Primero se le dijo, por error, que el formulario no podía funcionar: se había mirado una copia vieja, todavía con Netlify Forms. La versión al día ya tiene `public/enviar.php`, que Francisco agregó el 26/12.
6. El sitio bloquea los pedidos automáticos (error 403 con verificación anti-robots), pero en el navegador de Stefa `nyxum.uy/contacto/` carga bien.
7. Stefa mandó el mensaje de prueba y llegó a Recibidos. Después pidió los mails con diseño y la agenda: sigue en [agenda.md](agenda.md).

Para mirar los registros: `dig @ns1.bluehost.com CNAME brevo1._domainkey.nyxum.uy`
