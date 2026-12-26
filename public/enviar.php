<?php
// Formulario de contacto de nyxum.uy: recibe el envío y lo manda por mail.
// .htaccess trae acá todos los POST del sitio. No guarda los mensajes en el servidor.
declare(strict_types=1);

const DESTINO = 'somosnyxum.uy@gmail.com';
const REMITENTE = 'web@nyxum.uy';
const MAXIMO_POR_HORA = 5; // envíos por persona (IP)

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

/** Una sola línea: sin saltos ni caracteres de control (evita que agreguen cabeceras al mail). */
function linea(string $valor): string
{
    return trim((string) preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $valor));
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    responder(405, 'Usá el formulario de contacto.');
}

// Solo desde nuestras páginas
$origen = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origen !== '' && strcasecmp((string) parse_url($origen, PHP_URL_HOST), explode(':', $_SERVER['HTTP_HOST'] ?? '')[0]) !== 0) {
    responder(403, 'No pudimos enviar el mensaje.');
}

// Trampa para bots: la gente no ve este campo. Se responde como si hubiera salido bien.
if (($_POST['bot-field'] ?? '') !== '') responder(200, 'Mensaje enviado.');

$nombre = linea(campo('nombre', 120));
$empresa = linea(campo('empresa', 160));
$email = linea(campo('email', 200));
$mensaje = campo('mensaje', 5000);

if ($nombre === '' || $mensaje === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    responder(422, 'Falta algún dato o el mail no es válido. Volvé atrás y revisalo.');
}

// Límite por hora: guarda solo una huella de la IP y las horas de envío, fuera de la web
$archivo = sys_get_temp_dir() . '/nyxum-' . hash('sha256', __DIR__ . ($_SERVER['REMOTE_ADDR'] ?? ''));
$control = @fopen($archivo, 'c+');
if ($control) {
    flock($control, LOCK_EX);
    $envios = array_filter(explode(',', (string) stream_get_contents($control)), fn ($t) => (int) $t > time() - 3600);
    if (count($envios) >= MAXIMO_POR_HORA) responder(429, 'Recibimos varios mensajes seguidos. Escribinos a ' . DESTINO . '.');
    $envios[] = (string) time();
    ftruncate($control, 0);
    rewind($control);
    fwrite($control, implode(',', $envios));
    fclose($control);
}

$cuerpo = "Nombre: $nombre\nEmpresa: " . ($empresa !== '' ? $empresa : '(no la puso)') . "\nMail: $email\n\n"
    . "¿Qué tarea te gustaría dejar de hacer?\n$mensaje\n\n--\nEnviado desde el formulario de nyxum.uy. Con Responder le contestás directo.";

$enviado = mail(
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

$enviado
    ? responder(200, 'Mensaje enviado. Te respondemos a tu mail.')
    : responder(500, 'No pudimos enviar el mensaje. Escribinos a ' . DESTINO . '.');
