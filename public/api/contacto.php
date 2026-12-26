<?php
// Formulario de contacto de nyxum.uy (Bluehost). Por cada consulta manda dos mails con Brevo:
//   1. El aviso a Nyxum (somosnyxum.uy@gmail.com) con nombre, empresa, mail y la tarea que
//      la persona quiere dejar de hacer. "Responder" le contesta directo a quien escribió.
//   2. La confirmación a quien escribió: la consulta llegó y en un par de horas le escribimos.
//      "Responder" le llega a somosnyxum.uy@gmail.com.
//
// La clave de Brevo NO está acá: está en nyxum-privado/brevo.php, una carpeta de Bluehost
// afuera de public_html (nadie la puede abrir desde la web). El modelo de ese archivo es
// servidor/brevo.ejemplo.php, en el repo. Los pasos para configurarlo, en el README.
//
// Contra el abuso: la trampa para bots (bot-field), solo acepta envíos desde nyxum.uy, un
// tope por persona por hora y uno por día para todo el sitio (el plan gratis de Brevo
// manda 300 mails por día y cada consulta usa 2). Lo que escribe la persona solo va en el
// aviso a Nyxum: a su casilla le llega un texto fijo, así nadie puede usar el formulario
// para mandarle mensajes a otro.
//
// Escrito para PHP 7.4 en adelante (Bluehost deja elegir la versión en cPanel).
//
// Vista previa de los dos mails, sin mandar nada (en la compu, con PHP instalado):
//   php public/api/contacto.php --vista-previa capturas/correos

declare(strict_types=1);

const NYXUM_LARGO_MAXIMO = ['nombre' => 100, 'empresa' => 120, 'email' => 254, 'mensaje' => 5000];

// Paleta y letras de la marca (src/styles/tokens.css), en hexadecimal: es lo que mejor
// entienden los programas de mail. Gmail no carga fuentes propias: ahí los títulos salen
// en Helvetica/Arial, y la marca la lleva la imagen de la cabecera.
const NYXUM_COLOR = [
    'fondo' => '#0B0B0C',
    'superficie' => '#141416',
    'superficie_alta' => '#1C1C1F',
    'linea' => '#2C2C30',
    'texto' => '#FFFFFF',
    'suave' => '#B9B9BC',
    'tenue' => '#929294',
    'coral' => '#F4502E',
    'lila' => '#CDB0F2',
    'menta' => '#A6E3D8',
];
const NYXUM_LETRA_TITULO = "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif";
const NYXUM_LETRA_TEXTO = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

if (PHP_SAPI === 'cli') {
    nyxum_vista_previa($argv);
    exit;
}
nyxum_atender();

// ===================================================================================
// El pedido
// ===================================================================================

function nyxum_atender(): void
{
    // Los errores van al registro de PHP (cPanel → Errors), nunca a la respuesta
    ini_set('display_errors', '0');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');

    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        nyxum_responder(405, 'metodo');
    }

    // Solo desde el propio sitio: otra página no puede usar este formulario
    $origen = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origen !== '' && !nyxum_mismo_sitio($origen)) {
        nyxum_responder(403, 'origen');
    }

    // La trampa para bots: una persona no ve ese campo. Al bot se le dice que salió bien.
    if (trim((string) ($_POST['bot-field'] ?? '')) !== '') {
        nyxum_responder(200);
    }

    $datos = nyxum_leer_datos($_POST);
    if ($datos === null) {
        nyxum_responder(422, 'datos');
    }

    $config = nyxum_config();
    if ($config === null) {
        error_log('Nyxum contacto: falta nyxum-privado/brevo.php, o le falta la clave o el remitente.');
        nyxum_responder(500, 'configuracion');
    }

    if (!nyxum_permitir($config)) {
        nyxum_responder(429, 'limite');
    }

    // Primero el aviso a Nyxum: si no sale, la persona ve el error y el mail para escribir directo
    if (!nyxum_brevo($config, nyxum_mail_aviso($datos, $config))) {
        nyxum_responder(502, 'envio');
    }
    // La confirmación es un extra: si falla, la consulta igual llegó
    if (!nyxum_brevo($config, nyxum_mail_confirmacion($datos, $config))) {
        error_log('Nyxum contacto: llegó el aviso, pero no salió la confirmación.');
    }
    nyxum_responder(200);
}

/** Responde y termina. Con JavaScript, JSON; sin JavaScript, una página mínima. */
function nyxum_responder(int $estado, string $error = ''): void
{
    http_response_code($estado);
    $ok = $estado === 200;
    if (strpos((string) ($_SERVER['HTTP_ACCEPT'] ?? ''), 'application/json') !== false) {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($ok ? ['ok' => true] : ['ok' => false, 'error' => $error]);
        exit;
    }
    header('Content-Type: text/html; charset=utf-8');
    $titulo = $ok ? 'Mensaje enviado.' : 'No pudimos enviar el mensaje.';
    $texto = $ok
        ? 'Te mandamos un mail de confirmación. En un par de horas te escribimos.'
        : 'Probá de nuevo o escribinos a <a href="mailto:somosnyxum.uy@gmail.com">somosnyxum.uy@gmail.com</a>.';
    echo '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<title>' . $titulo . ' · Nyxum*</title><h1>' . $titulo . '</h1><p>' . $texto . '</p>'
        . '<p><a href="/contacto/">Volver a la página de contacto</a></p></html>';
    exit;
}

function nyxum_mismo_sitio(string $origen): bool
{
    $partes = parse_url($origen);
    if (!is_array($partes) || empty($partes['host'])) {
        return false;
    }
    $host = strtolower($partes['host'] . (isset($partes['port']) ? ':' . $partes['port'] : ''));
    return $host === strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
}

/** Los campos, limpios y validados; null si falta algo o algo no corresponde. */
function nyxum_leer_datos(array $entrada): ?array
{
    $datos = [];
    foreach (NYXUM_LARGO_MAXIMO as $campo => $maximo) {
        $valor = $entrada[$campo] ?? '';
        if (!is_string($valor)) {
            return null;
        }
        // Sin caracteres de control (los saltos de línea solo en el mensaje)
        $valor = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $valor);
        if ($valor === null) {
            return null; // no es UTF-8 válido
        }
        if ($campo !== 'mensaje') {
            $valor = preg_replace('/\s+/u', ' ', $valor);
        }
        $valor = trim(str_replace("\r\n", "\n", $valor));
        if (nyxum_largo($valor) > $maximo) {
            return null;
        }
        $datos[$campo] = $valor;
    }
    if ($datos['nombre'] === '' || $datos['mensaje'] === '') {
        return null;
    }
    if (!filter_var($datos['email'], FILTER_VALIDATE_EMAIL)) {
        return null;
    }
    return $datos;
}

/**
 * La configuración privada: nyxum-privado/brevo.php, afuera de la carpeta pública.
 * Se busca al lado de public_html y hasta dos carpetas más arriba (en Bluehost, un
 * dominio adicional puede vivir en public_html/otro-sitio). Para las pruebas en la
 * compu, la variable de entorno NYXUM_CONFIG dice dónde está.
 */
function nyxum_config(): ?array
{
    $rutas = [];
    $deEntorno = getenv('NYXUM_CONFIG');
    if (is_string($deEntorno) && $deEntorno !== '') {
        $rutas[] = $deEntorno;
    }
    $raiz = rtrim((string) ($_SERVER['DOCUMENT_ROOT'] ?? ''), '/\\');
    if ($raiz !== '') {
        $carpeta = dirname($raiz);
        for ($i = 0; $i < 3; $i++) {
            $rutas[] = $carpeta . '/nyxum-privado/brevo.php';
            $carpeta = dirname($carpeta);
        }
    }
    foreach ($rutas as $ruta) {
        if (!is_file($ruta)) {
            continue;
        }
        $config = require $ruta;
        if (!is_array($config) || empty($config['brevo_api_key']) || empty($config['remitente_email'])) {
            return null;
        }
        return array_merge([
            'remitente_nombre' => 'Nyxum',
            'aviso_a' => 'somosnyxum.uy@gmail.com',
            'responder_a' => 'somosnyxum.uy@gmail.com',
            'sitio' => 'https://nyxum.uy',
            'brevo_url' => 'https://api.brevo.com/v3/smtp/email',
            'limite_por_hora' => 5,
            'limite_por_dia' => 100,
        ], $config, ['carpeta_privada' => dirname($ruta)]);
    }
    return null;
}

/**
 * Topes: cada persona (por su IP) hasta limite_por_hora consultas por hora, y el sitio
 * entero hasta limite_por_dia por día. Se anota en nyxum-privado/registro/, con la IP
 * cifrada (no queda guardada tal cual). Si no se puede anotar, deja pasar.
 */
function nyxum_permitir(array $config): bool
{
    $carpeta = $config['carpeta_privada'] . '/registro';
    if (!is_dir($carpeta) && !@mkdir($carpeta, 0700, true)) {
        error_log('Nyxum contacto: no se pudo crear ' . $carpeta . ' (los topes no se aplican).');
        return true;
    }
    $archivo = @fopen($carpeta . '/envios.json', 'c+');
    if ($archivo === false) {
        error_log('Nyxum contacto: no se pudo abrir el registro de envíos (los topes no se aplican).');
        return true;
    }
    flock($archivo, LOCK_EX);
    $envios = json_decode((string) stream_get_contents($archivo), true);
    $ahora = time();
    $envios = array_values(array_filter(is_array($envios) ? $envios : [], function ($envio) use ($ahora) {
        return is_array($envio) && isset($envio[0], $envio[1]) && $envio[0] > $ahora - 86400;
    }));
    $quien = hash_hmac('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? ''), (string) $config['brevo_api_key']);
    $suyos = count(array_filter($envios, function ($envio) use ($quien, $ahora) {
        return $envio[1] === $quien && $envio[0] > $ahora - 3600;
    }));
    $permitido = $suyos < (int) $config['limite_por_hora'] && count($envios) < (int) $config['limite_por_dia'];
    if ($permitido) {
        $envios[] = [$ahora, $quien];
        ftruncate($archivo, 0);
        rewind($archivo);
        fwrite($archivo, (string) json_encode($envios));
    } else {
        error_log('Nyxum contacto: se llegó a un tope de envíos.');
    }
    flock($archivo, LOCK_UN);
    fclose($archivo);
    return $permitido;
}

/** Manda un mail con la API de Brevo. true si Brevo lo aceptó. */
function nyxum_brevo(array $config, array $mail): bool
{
    $cuerpo = (string) json_encode($mail, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $cabeceras = ['accept: application/json', 'content-type: application/json', 'api-key: ' . $config['brevo_api_key']];
    $respuesta = '';
    $estado = 0;
    if (function_exists('curl_init')) {
        $pedido = curl_init((string) $config['brevo_url']);
        curl_setopt_array($pedido, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $cuerpo,
            CURLOPT_HTTPHEADER => $cabeceras,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 15,
        ]);
        $respuesta = (string) curl_exec($pedido);
        $estado = (int) curl_getinfo($pedido, CURLINFO_RESPONSE_CODE);
        if ($estado === 0) {
            $respuesta = curl_error($pedido);
        }
    } else {
        // Sin la extensión curl (raro en Bluehost): lo mismo con las funciones de archivos
        $contexto = stream_context_create(['http' => [
            'method' => 'POST',
            'header' => implode("\r\n", $cabeceras),
            'content' => $cuerpo,
            'timeout' => 15,
            'ignore_errors' => true,
        ]]);
        $respuesta = (string) @file_get_contents((string) $config['brevo_url'], false, $contexto);
        $lineas = function_exists('http_get_last_response_headers') ? (http_get_last_response_headers() ?? []) : ($http_response_header ?? []);
        foreach ($lineas as $linea) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#', $linea, $partes)) {
                $estado = (int) $partes[1];
            }
        }
    }
    if ($estado >= 200 && $estado < 300) {
        return true;
    }
    error_log('Nyxum contacto: Brevo respondió ' . $estado . ': ' . substr($respuesta, 0, 300));
    return false;
}

// ===================================================================================
// Los mails
// ===================================================================================

/** El aviso a Nyxum, con todos los datos de la consulta. */
function nyxum_mail_aviso(array $datos, array $config): array
{
    $c = NYXUM_COLOR;
    $nombre = $datos['nombre'];
    $empresa = $datos['empresa'];
    $saludo = nyxum_primer_nombre($nombre);
    $cuando = (new DateTime('now', new DateTimeZone('America/Montevideo')))->format('d/m/Y \a \l\a\s H:i');
    $asunto = 'Nueva consulta: ' . nyxum_recortar($nombre, 60) . ($empresa !== '' ? ' (' . nyxum_recortar($empresa, 60) . ')' : '');
    $mailto = 'mailto:' . $datos['email'] . '?subject=' . rawurlencode('Tu consulta a Nyxum');

    $fila = function (string $etiqueta, string $valorHtml, bool $ultima = false) use ($c): string {
        $borde = $ultima ? '' : 'border-bottom:1px solid ' . $c['linea'] . ';';
        return '<tr>'
            . '<td width="96" valign="top" style="padding:12px 12px 12px 0;' . $borde . 'font:400 14px/1.5 ' . NYXUM_LETRA_TEXTO . ';color:' . $c['tenue'] . ';">' . $etiqueta . '</td>'
            . '<td valign="top" style="padding:12px 0;' . $borde . 'font:500 15px/1.5 ' . NYXUM_LETRA_TEXTO . ';color:' . $c['texto'] . ';word-break:break-word;">' . $valorHtml . '</td>'
            . '</tr>';
    };

    $contenido =
        nyxum_parrafo('Nueva consulta desde la web', 'tenue', 14, '0 0 10px')
        . nyxum_titulo('<span style="color:' . $c['lila'] . ';">' . nyxum_e($nombre) . '</span> nos escribió.')
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 28px;border-top:1px solid ' . $c['linea'] . ';border-bottom:1px solid ' . $c['linea'] . ';">'
        . $fila('Nombre', nyxum_e($nombre))
        . $fila('Empresa', $empresa !== '' ? nyxum_e($empresa) : '<span style="color:' . $c['tenue'] . ';">No la dejó</span>')
        . $fila('Mail', '<a href="' . nyxum_e($mailto) . '" style="color:' . $c['lila'] . ';text-decoration:underline;">' . nyxum_e($datos['email']) . '</a>', true)
        . '</table>'
        . nyxum_parrafo('¿Qué tarea le gustaría dejar de hacer?', 'tenue', 14, '0 0 10px')
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px;">'
        . '<tr><td style="background:' . $c['superficie_alta'] . ';border-left:3px solid ' . $c['coral'] . ';border-radius:4px 12px 12px 4px;padding:18px 20px;font:400 16px/1.6 ' . NYXUM_LETRA_TEXTO . ';color:' . $c['texto'] . ';word-break:break-word;">'
        . nl2br(nyxum_e($datos['mensaje']), false)
        . '</td></tr></table>'
        . nyxum_boton('Responder a ' . ($saludo !== '' ? nyxum_e($saludo) : 'esta persona'), $mailto)
        . nyxum_parrafo('O tocá “Responder” en este mail: le llega directo a ' . nyxum_e($nombre) . '.', 'suave', 14, '16px 0 0');

    $pie = 'Llegó desde el formulario de contacto de ' . nyxum_e(nyxum_dominio($config)) . ' el ' . nyxum_e($cuando) . ' (hora de Uruguay).';

    $texto = "Nueva consulta desde la web\n\n"
        . "Nombre: {$nombre}\n"
        . 'Empresa: ' . ($empresa !== '' ? $empresa : 'No la dejó') . "\n"
        . "Mail: {$datos['email']}\n\n"
        . "¿Qué tarea le gustaría dejar de hacer?\n{$datos['mensaje']}\n\n"
        . "Respondé este mail para contestarle directo.\n\n"
        . "Llegó el {$cuando} (hora de Uruguay).";

    return [
        'sender' => ['name' => (string) $config['remitente_nombre'], 'email' => (string) $config['remitente_email']],
        'to' => [['email' => (string) $config['aviso_a'], 'name' => 'Nyxum']],
        'replyTo' => ['email' => $datos['email'], 'name' => nyxum_recortar($nombre, 70)],
        'subject' => $asunto,
        'htmlContent' => nyxum_plantilla($asunto, nyxum_recortar(str_replace("\n", ' ', $datos['mensaje']), 110), $contenido, $pie, $config),
        'textContent' => $texto,
        'tags' => ['contacto-aviso'],
    ];
}

/** La confirmación a quien escribió: un texto fijo, sin nada de lo que escribió salvo su nombre. */
function nyxum_mail_confirmacion(array $datos, array $config): array
{
    $c = NYXUM_COLOR;
    $saludo = nyxum_primer_nombre($datos['nombre']);
    $asunto = 'Recibimos tu consulta';
    $resumen = 'La vamos a revisar y en un par de horas te escribimos.';

    $paso = function (string $numero, string $texto, bool $ultimo = false) use ($c): string {
        return '<tr>'
            . '<td width="44" valign="top" style="padding:0 0 ' . ($ultimo ? '0' : '14px') . ';">'
            . '<div style="width:30px;height:30px;border-radius:15px;border:1px solid ' . $c['menta'] . ';color:' . $c['menta'] . ';font:700 14px/30px ' . NYXUM_LETRA_TEXTO . ';text-align:center;">' . $numero . '</div>'
            . '</td>'
            . '<td valign="top" style="padding:4px 0 ' . ($ultimo ? '0' : '14px') . ';font:400 16px/1.5 ' . NYXUM_LETRA_TEXTO . ';color:' . $c['texto'] . ';">' . $texto . '</td>'
            . '</tr>';
    };

    $contenido =
        nyxum_parrafo($saludo !== '' ? 'Hola, ' . nyxum_e($saludo) . '.' : 'Hola.', 'suave', 17, '0 0 10px')
        . nyxum_titulo('Recibimos tu consulta.')
        . nyxum_parrafo('Ya le llegó a nuestro equipo. La vamos a revisar y <span style="color:' . $c['lila'] . ';">en un par de horas</span> te escribimos a este mail.', 'texto', 17, '18px 0 32px')
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px;background:' . $c['superficie_alta'] . ';border-radius:16px;">'
        . '<tr><td style="padding:22px 22px 24px;">'
        . '<p style="margin:0 0 16px;font:800 18px/1.3 ' . NYXUM_LETRA_TITULO . ';letter-spacing:-0.01em;color:' . $c['texto'] . ';">Qué pasa después</p>'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
        . $paso('1', 'Te escribimos a este mail.')
        . $paso('2', 'Nos contás los detalles de la tarea.')
        . $paso('3', 'En 48 horas ves la demo funcionando. Sin costo.', true)
        . '</table></td></tr></table>'
        . nyxum_parrafo('¿Te quedó algo por contarnos? Respondé este mail y nos llega directo.', 'suave', 16, '0 0 24px')
        . nyxum_parrafo('El equipo de Nyxum', 'texto', 16, '0');

    $pie = 'Te llegó este mail porque escribiste en el formulario de ' . nyxum_e(nyxum_dominio($config)) . '. Si no fuiste vos, podés ignorarlo.';

    $texto = ($saludo !== '' ? "Hola, {$saludo}.\n\n" : "Hola.\n\n")
        . "Recibimos tu consulta.\n\n"
        . "Ya le llegó a nuestro equipo. La vamos a revisar y en un par de horas te escribimos a este mail.\n\n"
        . "Qué pasa después:\n1. Te escribimos a este mail.\n2. Nos contás los detalles de la tarea.\n3. En 48 horas ves la demo funcionando. Sin costo.\n\n"
        . "¿Te quedó algo por contarnos? Respondé este mail y nos llega directo.\n\n"
        . "El equipo de Nyxum\n" . nyxum_dominio($config) . " · Instagram @nyxum_uy\n\n"
        . 'Te llegó este mail porque escribiste en el formulario de ' . nyxum_dominio($config) . '. Si no fuiste vos, podés ignorarlo.';

    return [
        'sender' => ['name' => (string) $config['remitente_nombre'], 'email' => (string) $config['remitente_email']],
        'to' => [['email' => $datos['email'], 'name' => nyxum_recortar($datos['nombre'], 70)]],
        'replyTo' => ['email' => (string) $config['responder_a'], 'name' => 'Nyxum'],
        'subject' => $asunto,
        'htmlContent' => nyxum_plantilla($asunto, $resumen, $contenido, $pie, $config),
        'textContent' => $texto,
        'tags' => ['contacto-confirmacion'],
    ];
}

/**
 * El marco común: fondo negro, la cabecera con el logo sobre el degradado, la caja del
 * contenido y el pie. Con tablas y estilos en línea, que es lo que respetan Gmail y Outlook.
 * Se declara oscuro (color-scheme) para que el modo oscuro del celular no le invierta los colores.
 */
function nyxum_plantilla(string $asunto, string $resumen, string $contenido, string $pie, array $config): string
{
    $c = NYXUM_COLOR;
    $sitio = rtrim((string) $config['sitio'], '/');
    $dominio = nyxum_dominio($config);
    return '<!doctype html>'
        . '<html lang="es"><head>'
        . '<meta charset="utf-8">'
        . '<meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="color-scheme" content="dark">'
        . '<meta name="supported-color-schemes" content="dark">'
        . '<title>' . nyxum_e($asunto) . '</title>'
        . '<style>'
        // Los programas que cargan fuentes (Mail de Apple, iPhone) usan la de la marca en los títulos
        . "@font-face{font-family:'Bricolage Grotesque';font-style:normal;font-weight:800;src:url('" . nyxum_e($sitio) . "/correo/fuentes/bricolage-grotesque-800.woff2') format('woff2');}"
        . ':root{color-scheme:dark;supported-color-schemes:dark;}'
        . 'body{margin:0;padding:0;background:' . $c['fondo'] . ';}'
        . 'a{color:' . $c['lila'] . ';}'
        . '@media (max-width:620px){.nyxum-caja{padding:28px 22px 30px !important;}.nyxum-titulo{font-size:28px !important;}}'
        . '</style>'
        . '</head>'
        . '<body style="margin:0;padding:0;background:' . $c['fondo'] . ';">'
        // El resumen que se ve en la bandeja, al lado del asunto
        . '<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">' . nyxum_e($resumen) . str_repeat('&#8199;&#65279;&#847; ', 30) . '</div>'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' . $c['fondo'] . ';">'
        . '<tr><td align="center" style="padding:24px 12px 40px;">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">'
        // Cabecera: si el programa no muestra imágenes, se lee "Nyxum*" igual
        . '<tr><td style="background:' . $c['fondo'] . ';border-radius:20px 20px 0 0;">'
        . '<a href="' . nyxum_e($sitio) . '/" style="text-decoration:none;">'
        . '<img src="' . nyxum_e($sitio) . '/correo/cabecera.jpg" width="600" height="200" alt="Nyxum*" '
        . 'style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:20px 20px 0 0;color:' . $c['texto'] . ';font:800 40px/200px ' . NYXUM_LETRA_TITULO . ';text-align:center;">'
        . '</a></td></tr>'
        . '<tr><td class="nyxum-caja" style="background:' . $c['superficie'] . ';border-radius:0 0 20px 20px;padding:40px 40px 40px;">'
        . $contenido
        . '</td></tr>'
        . '<tr><td style="padding:28px 8px 0;">'
        . '<p style="margin:0 0 6px;font:800 20px/1.2 ' . NYXUM_LETRA_TITULO . ';letter-spacing:-0.02em;color:' . $c['texto'] . ';">Nyxum<span style="color:' . $c['coral'] . ';">*</span></p>'
        . '<p style="margin:0 0 14px;font:400 14px/1.5 ' . NYXUM_LETRA_TEXTO . ';color:' . $c['suave'] . ';">Lo repetitivo, resuelto.</p>'
        . '<p style="margin:0 0 14px;font:400 14px/1.5 ' . NYXUM_LETRA_TEXTO . ';">'
        . '<a href="' . nyxum_e($sitio) . '/" style="color:' . $c['lila'] . ';text-decoration:none;">' . nyxum_e($dominio) . '</a>'
        . '<span style="color:' . $c['linea'] . ';">&nbsp;&nbsp;|&nbsp;&nbsp;</span>'
        . '<a href="https://www.instagram.com/nyxum_uy/" style="color:' . $c['lila'] . ';text-decoration:none;">Instagram @nyxum_uy</a>'
        . '</p>'
        . '<p style="margin:0;font:400 12px/1.5 ' . NYXUM_LETRA_TEXTO . ';color:' . $c['tenue'] . ';">' . $pie . '</p>'
        . '</td></tr>'
        . '</table></td></tr></table>'
        . '</body></html>';
}

function nyxum_titulo(string $html): string
{
    return '<h1 class="nyxum-titulo" style="margin:0;font:800 34px/1.1 ' . NYXUM_LETRA_TITULO . ';letter-spacing:-0.025em;color:' . NYXUM_COLOR['texto'] . ';">' . $html . '</h1>';
}

function nyxum_parrafo(string $html, string $color, int $tamano, string $margen): string
{
    return '<p style="margin:' . $margen . ';font:400 ' . $tamano . 'px/1.55 ' . NYXUM_LETRA_TEXTO . ';color:' . NYXUM_COLOR[$color] . ';">' . $html . '</p>';
}

/** Botón coral con texto negro, como en el sitio (5,6:1 de contraste) */
function nyxum_boton(string $textoHtml, string $enlace): string
{
    $c = NYXUM_COLOR;
    return '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
        . '<td style="background:' . $c['coral'] . ';border-radius:999px;">'
        . '<a href="' . nyxum_e($enlace) . '" style="display:inline-block;padding:15px 28px;font:600 16px/1 ' . NYXUM_LETRA_TEXTO . ';color:' . $c['fondo'] . ';text-decoration:none;border-radius:999px;">' . $textoHtml . '</a>'
        . '</td></tr></table>';
}

// ===================================================================================
// Ayudas
// ===================================================================================

function nyxum_e(string $texto): string
{
    return htmlspecialchars($texto, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function nyxum_largo(string $texto): int
{
    return function_exists('mb_strlen') ? mb_strlen($texto, 'UTF-8') : (int) preg_match_all('/./us', $texto);
}

function nyxum_recortar(string $texto, int $maximo): string
{
    if (nyxum_largo($texto) <= $maximo) {
        return $texto;
    }
    $corto = function_exists('mb_substr') ? mb_substr($texto, 0, $maximo - 1, 'UTF-8') : implode('', array_slice(preg_split('//u', $texto, -1, PREG_SPLIT_NO_EMPTY), 0, $maximo - 1));
    return rtrim($corto) . '…';
}

/**
 * El primer nombre para saludar ("Ana" de "Ana Pérez"). Si no parece un nombre (tiene
 * números, un link o un mail), se saluda sin nombre: así nadie puede meter un link en
 * el mail que le llega a otro.
 */
function nyxum_primer_nombre(string $nombre): string
{
    $partes = preg_split('/\s+/u', trim($nombre));
    $primero = is_array($partes) ? (string) ($partes[0] ?? '') : '';
    if ($primero === '' || nyxum_largo($primero) > 30 || !preg_match("/^\p{L}[\p{L}'’-]*$/u", $primero)) {
        return '';
    }
    return $primero;
}

function nyxum_dominio(array $config): string
{
    $host = parse_url((string) $config['sitio'], PHP_URL_HOST);
    return is_string($host) && $host !== '' ? (string) preg_replace('/^www\./', '', $host) : 'nyxum.uy';
}

/** Escribe los dos mails de muestra como HTML, para mirarlos en el navegador. */
function nyxum_vista_previa(array $argumentos): void
{
    $indice = array_search('--vista-previa', $argumentos, true);
    if ($indice === false) {
        fwrite(STDERR, "Uso: php public/api/contacto.php --vista-previa <carpeta> [--sitio https://nyxum.uy]\n");
        exit(1);
    }
    $carpeta = $argumentos[$indice + 1] ?? 'capturas/correos';
    $indiceSitio = array_search('--sitio', $argumentos, true);
    $config = [
        'remitente_nombre' => 'Nyxum',
        'remitente_email' => 'hola@nyxum.uy',
        'aviso_a' => 'somosnyxum.uy@gmail.com',
        'responder_a' => 'somosnyxum.uy@gmail.com',
        'sitio' => $indiceSitio !== false ? $argumentos[$indiceSitio + 1] : 'https://nyxum.uy',
    ];
    // Datos de muestra, claramente genéricos
    $datos = [
        'nombre' => 'Ana Pérez',
        'empresa' => 'Empresa de ejemplo',
        'email' => 'ana@ejemplo.com',
        'mensaje' => "Todos los lunes paso las ventas de la semana a una planilla y se la mando al dueño.\nMe lleva toda la mañana.",
    ];
    if (!is_dir($carpeta)) {
        mkdir($carpeta, 0777, true);
    }
    foreach (['aviso' => nyxum_mail_aviso($datos, $config), 'confirmacion' => nyxum_mail_confirmacion($datos, $config)] as $nombre => $mail) {
        file_put_contents("$carpeta/$nombre.html", $mail['htmlContent']);
        file_put_contents("$carpeta/$nombre.txt", "Asunto: {$mail['subject']}\n\n{$mail['textContent']}");
        echo "✓ $carpeta/$nombre.html  ({$mail['subject']})\n";
    }
}
