<?php
// Lo que comparten enviar.php, agenda.php y recordatorios.php: configuración, base de datos,
// links firmados y respuestas. Esta carpeta no se puede abrir desde la web (servidor/.htaccess).
//
// Los datos privados viven FUERA de la web, en la carpeta personal del hosting:
//   ~/nyxum-privado/config.php     la clave de Brevo y el link de Meet (lo crea Stefa, ver README)
//   ~/nyxum-privado/secreto.txt    la firma de los links (se crea sola la primera vez)
//   ~/nyxum-privado/agenda.sqlite  solicitudes y reuniones (se crea sola)
declare(strict_types=1);

const DESTINO = 'somosnyxum.uy@gmail.com';
const REMITENTE = 'web@nyxum.uy';
const NOMBRE_REMITENTE = 'Nyxum';
const ZONA = 'America/Montevideo';

date_default_timezone_set(ZONA);

/** Carpeta privada: fuera de public_html, para que nada de ahí se pueda bajar desde la web. */
function carpetaPrivada(): string
{
    $propia = getenv('NYXUM_PRIVADO');
    if ($propia) return rtrim($propia, '/');
    if (preg_match('#^(.*?)/public_html(/|$)#', __DIR__, $m)) return $m[1] . '/nyxum-privado';
    $casa = getenv('HOME') ?: '';
    if ($casa === '' && function_exists('posix_getpwuid')) $casa = posix_getpwuid(posix_geteuid())['dir'] ?? '';
    if ($casa === '') $casa = dirname(__DIR__, 3);
    return rtrim($casa, '/') . '/nyxum-privado';
}

function config(): array
{
    static $config = null;
    if ($config !== null) return $config;

    $carpeta = carpetaPrivada();
    if (!is_dir($carpeta)) @mkdir($carpeta, 0700, true);
    $archivo = "$carpeta/config.php";
    $propia = is_file($archivo) ? require $archivo : [];

    $config = array_merge([
        'brevo_clave' => '',          // la API key de Brevo (SMTP y API → Claves de API)
        'brevo_api' => 'https://api.brevo.com/v3', // solo se cambia en las pruebas
        'meet' => '',                 // link fijo de Google Meet
        'sitio' => 'https://nyxum.uy',
        'hora_inicio' => 9,           // primer turno del día
        'hora_fin' => 18,             // el último turno termina a esta hora
        'duracion' => 30,             // minutos por reunión
        'anticipacion_horas' => 48,   // el primer turno que se le ofrece al cliente
        'anticipacion_nosotros_horas' => 1, // y a nosotros, cuando movemos una demo
        'limite_cambios_horas' => 12, // el cliente cambia o cancela hasta estas horas antes; nosotros, siempre
        'dias_a_mostrar' => 14,
        'dias_bloqueados' => [],      // ['2027-01-01', ...]: días sin turnos
        'correos_a_carpeta' => '',    // solo para probar en la compu: guarda los mails en vez de mandarlos
    ], is_array($propia) ? $propia : []);

    $secreto = "$carpeta/secreto.txt";
    if (!is_file($secreto)) {
        @file_put_contents($secreto, bin2hex(random_bytes(32)), LOCK_EX);
        @chmod($secreto, 0600);
    }
    $config['secreto'] = trim((string) @file_get_contents($secreto));
    if (strlen($config['secreto']) < 32) throw new RuntimeException('No se pudo crear la firma de los links');
    return $config;
}

function base(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $archivo = carpetaPrivada() . '/agenda.sqlite';
    $nueva = !is_file($archivo);
    $pdo = new PDO('sqlite:' . $archivo, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    if ($nueva) @chmod($archivo, 0600);
    $pdo->exec('PRAGMA busy_timeout = 5000');
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec(<<<SQL
        CREATE TABLE IF NOT EXISTS solicitudes (
            id TEXT PRIMARY KEY,
            creada INTEGER NOT NULL,
            nombre TEXT NOT NULL,
            empresa TEXT NOT NULL DEFAULT '',
            email TEXT NOT NULL,
            mensaje TEXT NOT NULL,
            revisada INTEGER
        );
        CREATE TABLE IF NOT EXISTS reuniones (
            id TEXT PRIMARY KEY,
            solicitud TEXT NOT NULL REFERENCES solicitudes(id) ON DELETE CASCADE,
            inicio INTEGER NOT NULL,
            estado TEXT NOT NULL DEFAULT 'agendada',
            secuencia INTEGER NOT NULL DEFAULT 0,
            aviso24 INTEGER,
            aviso1 INTEGER,
            creada INTEGER NOT NULL
        );
        CREATE UNIQUE INDEX IF NOT EXISTS turno_ocupado ON reuniones(inicio) WHERE estado = 'agendada';
        CREATE UNIQUE INDEX IF NOT EXISTS una_por_solicitud ON reuniones(solicitud) WHERE estado = 'agendada';
        SQL);
    return $pdo;
}

function nuevoId(): string
{
    return bin2hex(random_bytes(8));
}

// ---------- Links firmados ----------
// Cada link lleva quién lo usa (r: nosotros confirmamos la revisión, c: el cliente, n: nosotros
// con la reunión), el id de la solicitud y una firma. Sin el secreto del hosting no se puede
// armar uno válido, y cambiar una letra lo invalida.

function b64url(string $datos): string
{
    return rtrim(strtr(base64_encode($datos), '+/', '-_'), '=');
}

function firmar(string $rol, string $id): string
{
    $firma = substr(hash_hmac('sha256', "$rol|$id", config()['secreto'], true), 0, 18);
    return "$rol.$id." . b64url($firma);
}

/** Devuelve [rol, id] si el link es válido, o null. */
function leerFirma(string $token, array $roles): ?array
{
    if (!preg_match('/^([rcn])\.([0-9a-f]{16})\.([\w-]{24})$/', $token, $m)) return null;
    if (!in_array($m[1], $roles, true)) return null;
    return hash_equals(firmar($m[1], $m[2]), $token) ? [$m[1], $m[2]] : null;
}

function enlace(string $pagina, string $rol, string $id): string
{
    return rtrim(config()['sitio'], '/') . "/$pagina/#t=" . firmar($rol, $id);
}

// ---------- Respuestas y textos ----------

function json(int $codigo, array $datos): never
{
    http_response_code($codigo);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function h(string $texto): string
{
    return htmlspecialchars($texto, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Una sola línea: sin saltos ni caracteres de control. */
function linea(string $valor): string
{
    return trim((string) preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $valor));
}

/**
 * Nombre para saludar al cliente: solo letras, espacios, apóstrofo y guion, hasta 40.
 * Así nadie puede usar el formulario para mandarle a otro un mail con un link o un texto propio.
 */
function saludo(string $nombre): string
{
    $limpio = trim((string) preg_replace('/[^\p{L}\s\'-]+/u', '', $nombre));
    $limpio = (string) preg_replace('/\s+/u', ' ', $limpio);
    $primero = explode(' ', $limpio)[0] ?? '';
    return mb_substr($primero, 0, 40);
}

/**
 * Límite de pedidos por hora de una IP (o de lo que diga $de, por ejemplo un mail); false si se pasó.
 * Guarda solo una huella y las horas.
 */
function dentroDelLimite(string $para, int $maximo, ?string $de = null): bool
{
    try {
        $carpeta = carpetaPrivada() . '/limites';
        if (!is_dir($carpeta)) @mkdir($carpeta, 0700, true);
        $archivo = "$carpeta/$para-" . hash('sha256', config()['secreto'] . ($de ?? $_SERVER['REMOTE_ADDR'] ?? ''));
    } catch (Throwable) {
        return true; // sin carpeta privada no hay límite, pero el formulario sigue andando
    }
    $control = @fopen($archivo, 'c+');
    if (!$control) return true;
    flock($control, LOCK_EX);
    $veces = array_filter(explode(',', (string) stream_get_contents($control)), fn ($t) => (int) $t > time() - 3600);
    $permitido = count($veces) < $maximo;
    if ($permitido) $veces[] = (string) time();
    ftruncate($control, 0);
    rewind($control);
    fwrite($control, implode(',', $veces));
    fclose($control);
    return $permitido;
}

/** Solo pedidos que vienen de nuestras páginas. */
function mismoOrigen(): bool
{
    $origen = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origen === '') return true;
    return strcasecmp((string) parse_url($origen, PHP_URL_HOST), explode(':', $_SERVER['HTTP_HOST'] ?? '')[0]) === 0;
}
