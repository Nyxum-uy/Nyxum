<?php
// Formulario de contacto de nyxum.uy. .htaccess trae acá los envíos del formulario.
// Guarda la solicitud (en ~/nyxum-privado, fuera de la web) y manda dos mails con el diseño de Nyxum:
//   - a nosotros: los datos y el botón "Confirmar revisión";
//   - al cliente: "Recibimos tu mensaje".
// Si algo falla al guardar o con Brevo, el aviso a nosotros sale igual: nunca se pierde un contacto.
declare(strict_types=1);

require_once __DIR__ . '/servidor/reuniones.php';

const MAXIMO_POR_HORA = 5; // envíos por persona (IP)
const AVISOS_POR_MAIL = 2; // "Recibimos tu mensaje" por hora a una misma casilla: nadie puede llenarle el mail a otro

function responder(int $codigo, string $texto): never
{
    http_response_code($codigo);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    echo '<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
        . '<meta name="robots" content="noindex"><title>Nyxum</title><p>' . $texto . '</p><p><a href="/">Volver al inicio</a></p></html>';
    exit;
}

function campo(string $nombre, int $maximo): string
{
    $valor = $_POST[$nombre] ?? '';
    if (!is_string($valor) || !preg_match('//u', $valor)) return '';
    $valor = trim(str_replace("\0", '', $valor));
    return preg_match('/^.{0,' . $maximo . '}/us', $valor, $m) ? $m[0] : '';
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    responder(405, 'Usá el formulario de contacto.');
}

if (!mismoOrigen()) responder(403, 'No pudimos enviar el mensaje.');

// Trampa para bots: la gente no ve este campo. Se responde como si hubiera salido bien.
if (($_POST['bot-field'] ?? '') !== '') responder(200, 'Mensaje enviado.');

$nombre = linea(campo('nombre', 120));
$empresa = linea(campo('empresa', 160));
$email = linea(campo('email', 200));
$mensaje = campo('mensaje', 5000);

if ($nombre === '' || $mensaje === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    responder(422, 'Falta algún dato o el mail no es válido. Volvé atrás y revisalo.');
}

if (!dentroDelLimite('formulario', MAXIMO_POR_HORA)) {
    responder(429, 'Recibimos varios mensajes seguidos. Escribinos a ' . DESTINO . '.');
}

try {
    $s = guardarSolicitud($nombre, $empresa, $email, $mensaje);
    $avisados = mandar(DESTINO, 'Nyxum', aNosotrosNuevo($s), $email);
    if (dentroDelLimite('aviso', AVISOS_POR_MAIL, mb_strtolower($email))) mandar($email, $nombre, alClienteRecibido($s));
} catch (Throwable $e) {
    // Sin base de datos o sin config: el aviso de siempre, en texto, para no perder el contacto
    error_log('Nyxum: ' . $e->getMessage());
    $cuerpo = "Nombre: $nombre\nEmpresa: " . ($empresa !== '' ? $empresa : '(no la puso)') . "\nMail: $email\n\n"
        . "¿Qué tarea te gustaría dejar de hacer?\n$mensaje\n\n--\nEnviado desde el formulario de nyxum.uy. Con Responder le contestás directo.\n"
        . '(No se pudo guardar la solicitud, así que este mail no trae el botón de confirmar. Revisá ~/nyxum-privado en el hosting.)';
    $avisados = mail(
        DESTINO,
        '=?UTF-8?B?' . base64_encode('Nuevo mensaje desde la web de Nyxum') . '?=',
        chunk_split(base64_encode($cuerpo)),
        [
            'From' => 'Web de Nyxum <' . REMITENTE . '>',
            'Reply-To' => $email,
            'MIME-Version' => '1.0',
            'Content-Type' => 'text/plain; charset=UTF-8',
            'Content-Transfer-Encoding' => 'base64',
        ],
        '-f' . REMITENTE
    );
}

$avisados
    ? responder(200, 'Mensaje enviado. Te llega un mail de confirmación.')
    : responder(500, 'No pudimos enviar el mensaje. Escribinos a ' . DESTINO . '.');
