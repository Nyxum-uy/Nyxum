# Mails y agenda de demos

**Este repositorio es público: no poner acá claves ni contraseñas.**

## El recorrido

1. Alguien completa el formulario. Nos llega "Nuevo mensaje" y a esa persona, "Recibimos tu mensaje".
2. Tocamos **Confirmar revisión** en nuestro mail y confirmamos en la página que se abre. Al cliente le llega un mail para elegir día y hora.
3. El cliente elige un horario. A los dos nos llega la confirmación, con el link de Meet y los botones para agregarla al calendario.
4. Un día antes y una hora antes, a los dos nos llega un recordatorio.
5. Cualquiera de los dos puede cambiar o cancelar desde su mail. Al otro le llega el aviso.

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

Para los recordatorios, en cPanel → **Cron Jobs**, cada 10 minutos (cambiar USUARIO por el del hosting):

```
php /home/USUARIO/public_html/servidor/recordatorios.php
```

## Cambiar horarios o bloquear días

Se agregan a `config.php`, sin volver a subir el sitio. Lo que no se pone queda como está acá:

```php
    'hora_inicio' => 9,            // primer turno
    'hora_fin' => 18,              // a esta hora termina el último
    'duracion' => 30,              // minutos
    'anticipacion_horas' => 48,    // desde cuándo se puede agendar
    'dias_a_mostrar' => 14,
    'dias_bloqueados' => ['2027-01-01', '2027-01-06'],
```

Los mails y la página dicen "30 minutos", "48 horas" y "lunes a domingo, de 9 a 18": si cambian esos valores, hay que cambiar también esos textos en `public/servidor/correos.php` y `reunion/index.html`.

## Si algo no anda

- **No llega ningún mail del recorrido:** en Brevo, *Transaccional → Registros* muestra cada envío.
- **El aviso llega en texto simple y sin botón:** no se pudo guardar el pedido. Revisar que exista `nyxum-privado` y que el PHP del hosting tenga SQLite (`pdo_sqlite`).
- **No llegan los recordatorios:** revisar el cron.

## Datos que se guardan

Nombre, empresa, mail, mensaje y la reunión. Se borran solos al año. El borrador para explicarlo en el sitio está en [politica-de-privacidad.md](politica-de-privacidad.md).
