<?php
// Los mails de Nyxum: la plantilla con el diseño de marca, cada mail del recorrido y el envío
// (por Brevo; si Brevo no está configurado o falla, con el correo del hosting).
//
// La plantilla usa tablas y estilos en línea: es lo único que entienden igual Gmail, Outlook,
// Apple Mail y los celulares. Está pensada primero para el celular, en una columna; en pantallas
// anchas, unas pocas reglas con !important la pasan a dos columnas de lado a lado.
//
// Gmail no anima texto con CSS ni muestra degradados ni nuestras fuentes: por eso los títulos son
// imágenes animadas (correo/titulo-*.gif, se animan una vez) y el degradado que se mueve es otra
// (correo/fondo.gif, con el grano quieto de grano.png encima).
// Las arma scripts/imagenes-correo.mjs a partir de titulos.json.
declare(strict_types=1);

require_once __DIR__ . '/calendario.php';

const C_NEGRO = '#0B0B0C';
const C_SUPERFICIE = '#141416';
const C_SUPERFICIE_ALTA = '#1C1C1F';
const C_BORDE = '#2A2A2F';
const C_CORAL = '#F4502E';
const C_LILA = '#CDB0F2';
const C_MENTA = '#A6E3D8';
const C_TEXTO = '#FFFFFF';
const C_SUAVE = '#C4C4C8';  // 11:1 sobre la tarjeta
const C_TENUE = '#8E8E94';  // 5,6:1, solo textos chicos de apoyo

const F_TITULO = "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif";
const F_TEXTO = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

// ---------- Piezas de la plantilla ----------

function sitio(): string
{
    return rtrim(config()['sitio'], '/');
}

/**
 * La dirección de una imagen de los mails, con una marca que cambia cuando cambia el archivo.
 * Gmail y Cloudflare guardan copias: sin la marca, seguirían mostrando la versión anterior.
 */
function imagen(string $archivo): string
{
    static $marcas = [];
    $marcas[$archivo] ??= substr((string) @md5_file(dirname(__DIR__) . '/correo/' . $archivo), 0, 8);
    return sitio() . '/correo/' . $archivo . ($marcas[$archivo] !== '' ? '?v=' . $marcas[$archivo] : '');
}

/** Los títulos de titulos.json: ['recibido' => ['lineas' => [...], 'acento' => 'lila'], ...] */
function titulos(): array
{
    static $titulos = null;
    return $titulos ??= json_decode((string) file_get_contents(__DIR__ . '/titulos.json'), true, 8, JSON_THROW_ON_ERROR);
}

/** El color de cada mail: lila para lo que está en curso, menta para lo agendado, coral para lo que se cayó. */
function acento(string $titulo): string
{
    return ['lila' => C_LILA, 'menta' => C_MENTA, 'coral' => C_CORAL][titulos()[$titulo]['acento']];
}

/** El título animado. Con las imágenes bloqueadas se lee igual, por el texto alternativo. */
function pTitulo(string $titulo): string
{
    [$animado, $quieto] = [imagen("titulo-$titulo.gif"), imagen("titulo-$titulo.png")];
    $imagen = '<img src="%s" width="%s" alt="' . h(implode(' ', titulos()[$titulo]['lineas'])) . '." style="display:block;width:100%%;max-width:700px;height:auto;border:0;font-family:' . F_TITULO . ';font-size:34px;line-height:1.05;font-weight:800;letter-spacing:-1px;color:' . C_TEXTO . ';">';
    // Apple Mail respeta "reducir movimiento" con <picture>; el Outlook de escritorio viejo no anima: a los dos, la quieta
    // Con link, para que Gmail no le ponga arriba el botón de descargar la imagen
    return '<h1 style="margin:0;font-size:34px;line-height:1.05;color:' . C_TEXTO . ';"><a href="' . sitio() . '/" style="color:' . C_TEXTO . ';text-decoration:none;">'
        . '<!--[if mso]>' . sprintf($imagen, $quieto, '560') . '<![endif]-->'
        . '<!--[if !mso]><!--><picture><source media="(prefers-reduced-motion: reduce)" srcset="' . $quieto . '">' . sprintf($imagen, $animado, '700') . '</picture><!--<![endif]-->'
        . '</a></h1>';
}

/** La frase que abre el mail, más grande que el resto. */
function pEntrada(string $html): string
{
    return '<p class="entrada" style="margin:0 0 20px;max-width:860px;font-family:' . F_TEXTO . ';font-size:19px;line-height:1.5;color:' . C_TEXTO . ';">' . $html . '</p>';
}

function pParrafo(string $html): string
{
    return '<p style="margin:0 0 18px;font-family:' . F_TEXTO . ';font-size:16px;line-height:1.6;color:' . C_SUAVE . ';">' . $html . '</p>';
}

function pSubtitulo(string $texto): string
{
    return '<h2 style="margin:0 0 12px;font-family:' . F_TITULO . ';font-size:20px;line-height:1.2;font-weight:800;letter-spacing:-0.4px;color:' . C_TEXTO . ';">' . h($texto) . '</h2>';
}

/** Texto dentro de una tarjeta. */
function pTexto(string $html): string
{
    return '<p style="margin:0 0 14px;font-family:' . F_TEXTO . ';font-size:16px;line-height:1.55;color:' . C_SUAVE . ';">' . $html . '</p>';
}

/** Dos columnas en la compu; en el celular, una abajo de la otra. $arriba va de lado a lado. */
function pColumnas(string $izquierda, string $derecha, string $arriba = ''): string
{
    return ($arriba !== '' ? '<div class="arriba entra entra-1">' . $arriba . '</div>' : '')
        . '<div class="col-a entra entra-2">' . $izquierda . '</div><div class="col-b entra entra-3">' . $derecha . '</div>'
        . '<div style="clear:both;height:0;line-height:0;font-size:0;">&nbsp;</div>';
}

/** El marco de todas las tarjetas: mismo fondo, borde y puntas redondeadas. $suave es para lo secundario. */
function pMarco(string $filas, bool $suave = false): string
{
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;' . ($suave ? '' : 'background:' . C_SUPERFICIE_ALTA . ';') . 'border:1px solid ' . C_BORDE . ';border-radius:20px;border-collapse:separate;">' . $filas . '</table>';
}

/** Tarjeta con título y contenido. */
function pTarjeta(string $titulo, string $html, bool $suave = false): string
{
    return pMarco('<tr><td class="dato" style="padding:20px 22px 8px;">' . pSubtitulo($titulo) . $html . '</td></tr>', $suave);
}

/** Pasos numerados: [['Título', 'texto'], ...]. */
function pPasos(array $pasos): string
{
    $html = '';
    foreach ($pasos as $i => [$titulo, $texto]) {
        $html .= '<tr><td style="width:34px;padding:0 0 14px;vertical-align:top;font-family:' . F_TITULO . ';font-size:24px;line-height:1.1;font-weight:800;color:' . [C_CORAL, C_LILA, C_MENTA][$i % 3] . ';">' . ($i + 1) . '</td>'
            . '<td style="padding:0 0 14px;vertical-align:top;font-family:' . F_TEXTO . ';font-size:16px;line-height:1.5;color:' . C_SUAVE . ';">' . fuerte($titulo) . '<br>' . h($texto) . '</td></tr>';
    }
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' . $html . '</table>';
}

/** Ficha con filas de dato: [['Día', 'martes 5 de enero'], ...]. Los valores ya vienen escapados. */
function pFicha(array $filas, string $acento = C_LILA): string
{
    $html = '';
    foreach ($filas as $i => [$etiqueta, $valor]) {
        $separador = $i ? 'border-top:1px solid ' . C_BORDE . ';' : '';
        $html .= '<tr><td class="dato" style="padding:15px 22px;' . $separador . '">'
            . '<div style="font-family:' . F_TEXTO . ';font-size:13px;line-height:1.4;color:' . $acento . ';margin:0 0 2px;">' . h($etiqueta) . '</div>'
            . '<div style="font-family:' . F_TEXTO . ';font-size:16px;line-height:1.5;color:' . C_TEXTO . ';word-break:break-word;">' . $valor . '</div>'
            . '</td></tr>';
    }
    return pMarco($html);
}

/**
 * La demo de un vistazo: el día en grande, como una hoja de calendario, la hora y el link de Meet.
 * $modo: 'entrar' (link a Meet), 'entrar-ya' (el mismo, como botón principal) o 'cancelada' (tachada).
 * $antes: el horario anterior, si cambió. En el texto plano, el día y la hora quedan en un renglón.
 */
function pFecha(string $etiqueta, int $inicio, string $acento, string $modo = 'entrar', ?int $antes = null): string
{
    [$semana, $numero, $mes] = explode(' ', str_replace(' de ', ' ', diaEnPalabras($inicio)), 3);
    $cancelada = $modo === 'cancelada';
    $meet = config()['meet'];
    $tacha = $cancelada ? 'text-decoration:line-through;' : '';
    $tinta = $cancelada ? C_TENUE : C_TEXTO;
    $texto = fn (int $px, string $color, string $extra = '') => 'font-family:' . F_TEXTO . ';font-size:' . $px . 'px;line-height:1.4;color:' . $color . ';' . $extra;
    $fila = fn (string $html, string $extra = '') => '<tr><td class="dato" style="padding:15px 22px;border-top:1px solid ' . C_BORDE . ';' . $extra . '">' . $html . '</td></tr>';

    $filas = '<!--texto:' . h($etiqueta) . "\n" . h(cuando($inicio)) . "\n" . '-->'
        . '<tr><td class="dato" style="padding:20px 22px 4px;' . $texto(13, $acento) . '">' . h($etiqueta) . '</td></tr>'
        . '<tr><td class="dato" style="padding:0 22px 18px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>'
        . '<td style="padding:0 18px 0 0;vertical-align:middle;font-family:' . F_TITULO . ';font-size:84px;line-height:0.95;font-weight:800;letter-spacing:-4px;color:' . ($cancelada ? C_TENUE : $acento) . ';' . $tacha . '">' . $numero . '</td>'
        . '<td style="vertical-align:middle;"><div style="' . $texto(20, $tinta, 'font-weight:600;line-height:1.25;' . $tacha) . '">' . h($semana) . '</div>'
        . '<div style="' . $texto(20, C_SUAVE, 'line-height:1.25;' . $tacha) . '">de ' . h($mes) . '</div></td>'
        . '</tr></table></td></tr>'
        . $fila('<div style="' . $texto(20, $tinta, 'font-weight:600;' . $tacha) . '">' . hora($inicio) . ' a ' . hora($inicio + config()['duracion'] * 60) . '</div>'
            . '<div style="' . $texto(13, C_TENUE) . '">Hora de Uruguay</div>')
        . '<!--/texto-->';
    if ($antes) {
        $filas .= $fila('<div style="' . $texto(13, C_TENUE) . '">Antes era el</div><div style="' . $texto(16, C_TENUE, 'text-decoration:line-through;') . '">' . h(diaYHora($antes)) . '</div>');
    }
    if (!$cancelada && $meet !== '') {
        $filas .= $modo === 'entrar-ya'
            ? $fila(pBoton('Entrar a la reunión', $meet), 'padding-top:18px;padding-bottom:8px;')
            : $fila('<div style="' . $texto(13, C_TENUE) . '">Dónde</div><div style="' . $texto(16, C_TEXTO) . '">Google Meet: <a href="' . h($meet) . '" style="color:' . C_LILA . ';">entrar a la reunión</a></div>');
    }
    return pMarco($filas);
}

/** El saludo final, de personas y no de una empresa. */
function pFirma(string $despedida): string
{
    return '<div class="firma entra entra-4" style="padding:14px 0 8px;font-family:' . F_TEXTO . ';font-size:16px;line-height:1.5;color:' . C_SUAVE . ';">' . h($despedida)
        . '<br><span style="font-family:' . F_TITULO . ';font-size:22px;line-height:1.3;font-weight:800;letter-spacing:-0.5px;color:' . C_TEXTO . ';">Stefa y Fran</span></div>';
}

/** Botón que se ve igual en todos los programas de correo. */
function pBoton(string $texto, string $url, bool $principal = true): string
{
    $fondo = $principal ? C_CORAL : 'transparent';
    $color = $principal ? C_NEGRO : C_TEXTO;
    $borde = $principal ? C_CORAL : '#4A4A50';
    return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 8px 12px 0;display:inline-table;"><tr>'
        . '<td class="' . ($principal ? 'boton' : 'boton-2') . '" style="border-radius:999px;background:' . $fondo . ';border:1px solid ' . $borde . ';">'
        . '<a href="' . h($url) . '" style="display:inline-block;padding:' . ($principal ? '15px 28px' : '12px 20px') . ';font-family:' . F_TEXTO . ';font-size:' . ($principal ? 16 : 15) . 'px;line-height:1.2;font-weight:600;color:' . $color . ';text-decoration:none;border-radius:999px;">' . h($texto) . '</a>'
        . '</td></tr></table>';
}

function pBotones(string ...$botones): string
{
    return '<div style="margin:4px 0 2px;">' . implode('', $botones) . '</div>';
}

/** Dónde está el pedido: recibido → revisado → demo. La barrita del paso actual se llena sola. */
function pAvance(int $paso): string
{
    $celdas = '';
    foreach (['Mensaje recibido', 'Pedido revisado', 'Demo agendada'] as $i => $etiqueta) {
        $actual = $i === $paso - 1;
        $barra = $i < $paso ? C_MENTA : C_BORDE;
        $linea = $actual
            ? '<img src="' . imagen('avance.gif') . '" width="100%" height="4" alt="" style="display:block;width:100%;height:4px;border:0;border-radius:4px;">'
            : '&nbsp;';
        $celdas .= '<td width="33%" style="padding:0 ' . ($i < 2 ? '10px' : '0') . ' 0 0;vertical-align:top;">'
            . '<div style="height:4px;line-height:4px;font-size:0;background:' . $barra . ';border-radius:4px;overflow:hidden;">' . $linea . '</div>'
            . '<div class="paso" style="padding-top:10px;font-family:' . F_TEXTO . ';font-size:13px;line-height:1.3;color:' . ($i < $paso ? C_TEXTO : C_TENUE) . ';' . ($actual ? 'font-weight:600;' : '') . '">' . $etiqueta . '</div></td>';
    }
    return '<table role="presentation" class="avance entra entra-1" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 32px;"><tr>' . $celdas . '</tr></table>';
}

function pNota(string $html): string
{
    return '<p style="margin:0 0 16px;font-family:' . F_TEXTO . ';font-size:14px;line-height:1.55;color:' . C_TENUE . ';">' . $html . '</p>';
}

/** Arma el mail completo alrededor del contenido. $previa es la línea que se ve en la bandeja. */
function plantilla(string $previa, string $titulo, string $contenido): string
{
    $s = sitio();
    $tabla = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';
    // El fondo que se mueve (fondo.gif) va atrás y el grano quieto (grano.png) adelante, en el mismo lugar
    $lugar = 'background-repeat:no-repeat;background-position:right top;background-size:100% 128px;';
    $relleno = str_repeat('&#8203;&nbsp;', 40); // que la bandeja no muestre el resto después de la previa
    // Tres bloques de estilos a propósito: si a Gmail no le gusta algo de uno, descarta ese bloque entero.
    // El primero es el que necesita (pantalla ancha y botones); los otros dos los usa Apple Mail.
    $estilos = '<style>'
        . 'body{margin:0;padding:0;}'
        . '.boton a:hover{background:' . C_LILA . ' !important;}.boton-2 a:hover{background:#2A2A2F !important;}'
        . '.boton a,.boton-2 a{transition:background .3s ease;}'
        . '@media (max-width:400px){.paso{font-size:12px !important;}.dato{padding-left:18px !important;padding-right:18px !important;}}'
        . '@media (min-width:900px){'
        . '.fondo,.grano{background-size:50% 100% !important;}.grano{padding:0 5% 52px !important;}'
        . '.logo{padding:44px 0 92px !important;}'
        . '.titulo{width:52% !important;}'
        . '.banda{padding:52px 5% 44px !important;}'
        . '.avance{margin-bottom:52px !important;}.paso{font-size:15px !important;}'
        . '.entrada{font-size:23px !important;line-height:1.42 !important;}.arriba{margin-bottom:36px !important;}'
        . '.col-a{float:left !important;width:49% !important;}.col-b{float:right !important;width:49% !important;}.firma{padding-top:26px !important;}'
        . '.pie{padding:40px 5% 48px !important;}'
        . '.pie-a{float:left !important;}.pie-b{float:right !important;text-align:right !important;padding-top:4px !important;}'
        . '}</style>'
        . '<style>'
        . "@font-face{font-family:'Bricolage Grotesque';font-weight:800;src:url($s/correo/bricolage-800.woff2) format('woff2');}"
        . "@font-face{font-family:'Inter';font-weight:400;src:url($s/correo/inter-400.woff2) format('woff2');}"
        . "@font-face{font-family:'Inter';font-weight:600;src:url($s/correo/inter-600.woff2) format('woff2');}"
        . '</style>'
        . '<style>'
        . 'a[x-apple-data-detectors]{color:inherit !important;text-decoration:none !important;font:inherit !important;}'
        . '@keyframes entra{from{opacity:0;transform:translateY(18px);filter:blur(6px);}}'
        . '@media (prefers-reduced-motion:no-preference){.entra{animation:entra .9s cubic-bezier(.16,1,.3,1) both;}'
        . '.entra-1{animation-delay:.5s;}.entra-2{animation-delay:.65s;}.entra-3{animation-delay:.8s;}.entra-4{animation-delay:.95s;}}'
        . '@media (prefers-reduced-motion:reduce){.boton a,.boton-2 a{transition:none;}.fondo{background-image:url(' . imagen('fondo.jpg') . ') !important;}.grano,.linea{background-image:none !important;}}'
        . '</style>';

    return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">'
        . '<meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">'
        // El iPhone convierte solo las fechas y las horas en links azules, que sobre negro no se leen
        . '<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">'
        . '<title>Nyxum</title>' . $estilos . '</head>'
        . '<body style="margin:0;padding:0;background:' . C_NEGRO . ';">'
        . '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:' . C_NEGRO . ';">' . h($previa) . $relleno . '</div>'
        // El idioma va también acá: Gmail descarta el de <html>
        . $tabla . ' lang="es" style="background:' . C_NEGRO . ';">'
        // Cabecera. El degradado liso de atrás evita que el modo oscuro de Gmail en iPhone la aclare
        . '<tr><td style="background-color:' . C_NEGRO . ';background-image:linear-gradient(' . C_NEGRO . ',' . C_NEGRO . ');">'
        . $tabla . '><tr><td class="fondo" align="center" style="padding:0;background-image:url(' . imagen('fondo.gif') . ');' . $lugar . '">'
        . $tabla . '><tr><td class="grano" align="center" style="padding:0 24px 30px;background-image:url(' . imagen('grano.png') . ');' . $lugar . '">'
        . $tabla . ' style="max-width:1360px;">'
        . '<tr><td class="logo" align="left" style="padding:38px 0 72px;"><a href="' . $s . '/" style="text-decoration:none;"><img src="' . imagen('logo.png') . '" width="180" height="52" alt="Nyxum*" style="display:block;border:0;font-family:' . F_TITULO . ';font-size:32px;font-weight:800;color:' . C_TEXTO . ';"></a></td></tr>'
        . '<tr><td align="left"><div class="titulo">' . pTitulo($titulo) . '</div></td></tr>'
        . '</table></td></tr></table></td></tr></table></td></tr>'
        // Una línea finita con los colores de marca que se desliza despacio
        . '<tr><td class="linea" style="height:2px;line-height:2px;font-size:0;background-color:' . C_BORDE . ';background-image:url(' . imagen('linea.gif') . ');background-repeat:repeat-x;background-size:100% 2px;">&nbsp;</td></tr>'
        // Contenido
        . '<tr><td class="banda" align="center" style="padding:32px 24px 20px;background:' . C_SUPERFICIE . ';border-bottom:1px solid ' . C_BORDE . ';">'
        . $tabla . ' style="max-width:1360px;"><tr><td align="left">' . $contenido . '</td></tr></table></td></tr>'
        // Pie
        . '<tr><td class="pie" align="center" style="padding:28px 24px 36px;">'
        . $tabla . ' style="max-width:1360px;"><tr><td align="left">'
        . '<div class="pie-a" style="font-family:' . F_TITULO . ';font-size:24px;line-height:1.2;font-weight:800;letter-spacing:-0.6px;color:' . C_TEXTO . ';">Lo repetitivo, resuelto.</div>'
        . '<div class="pie-b" style="padding-top:10px;font-family:' . F_TEXTO . ';font-size:13px;line-height:1.7;color:' . C_TENUE . ';">'
        . '<a href="mailto:' . DESTINO . '" style="color:' . C_TENUE . ';text-decoration:underline;">' . DESTINO . '</a><br>'
        . '<a href="https://www.instagram.com/nyxum_uy/" style="color:' . C_TENUE . ';text-decoration:underline;">@nyxum_uy</a> en Instagram<br>'
        . 'Nyxum, Montevideo, Uruguay</div>'
        . '</td></tr></table></td></tr>'
        . '</table></body></html>';
}

/** Versión en texto plano: la leen algunos programas y ayuda a no caer en Spam. */
function textoPlano(string $html): string
{
    // La fecha en grande se reemplaza por la versión de un renglón que trae al lado
    $html = preg_replace('#<!--texto:(.*?)-->.*?<!--/texto-->#s', '<p>$1</p>', $html);
    $html = preg_replace(['#<head>.*?</head>#s', '#<div style="display:none.*?</div>#s', '#<div style="height:4px.*?</div>#s', '#<!--\[if mso\]>.*?<!\[endif\]-->#s', '#<!--.*?-->#s'], '', $html);
    $html = preg_replace('#<a [^>]*>(?:<picture>.*?)?<img[^>]*alt="([^"]*)"[^>]*>(?:</picture>)?</a>#s', "$1\n\n", $html);
    $html = preg_replace('#<img[^>]*alt="([^"]*)"[^>]*>#s', '$1', $html);
    $html = preg_replace('#<a [^>]*href="([^"]+)"[^>]*>(.*?)</a>#s', '$2 ($1)', $html);
    $html = preg_replace('#<(br|/p|/h1|/h2|/tr|/div)[^>]*>#i', "\n", $html);
    $texto = html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $texto = str_replace(["\u{200B}", "\u{A0}"], ['', ' '], $texto);
    return trim((string) preg_replace("/\n\s*\n\s*\n+/", "\n\n", preg_replace('/[ \t]+/', ' ', $texto)));
}

function correo(string $asunto, string $previa, string $titulo, string $contenido, ?array $adjunto = null): array
{
    $html = plantilla($previa, $titulo, $contenido);
    return ['asunto' => $asunto, 'html' => $html, 'texto' => textoPlano($html), 'adjunto' => $adjunto];
}

// ---------- Piezas que comparten varios mails ----------

/** Dónde se puede guardar la reunión. "apple" y "otro" usan el mismo archivo (.ics). */
const CALENDARIOS = ['google' => 'Google Calendar', 'apple' => 'Calendario de Apple', 'outlook' => 'Outlook', 'otro' => 'Otra aplicación'];

/** "Ana, tu demo quedó agendada." o, sin nombre, "Tu demo quedó agendada." (ya escapado) */
function conNombre(array $s, string $frase): string
{
    $hola = saludo($s['nombre']);
    if ($hola === '') return h($frase);
    return h($hola) . ', ' . h(mb_strtolower(mb_substr($frase, 0, 1)) . mb_substr($frase, 1));
}

function nombreCompleto(array $s): string
{
    return linea($s['nombre']) . ($s['empresa'] !== '' ? ', de ' . linea($s['empresa']) : '');
}

/** Igual, pero como sujeto de una frase: "Ana, de Ferretería X, agendó…" */
function sujeto(array $s): string
{
    return nombreCompleto($s) . ($s['empresa'] !== '' ? ',' : '');
}

function fuerte(string $texto): string
{
    return '<strong style="font-weight:600;color:' . C_TEXTO . ';">' . h($texto) . '</strong>';
}

function porMeet(): string
{
    return config()['meet'] !== '' ? ' por Google Meet' : '';
}

/**
 * Tarjeta para guardar la reunión en el calendario que use cada persona: los botones abren el evento
 * con todo cargado. $elegido es el que marcó en la página: va primero y se da por guardado.
 */
function pCalendario(array $s, array $r, bool $paraNosotros, string $titulo, string $elegido = ''): string
{
    // Al cambiar el horario, el archivo (.ics) corrige el evento; Google y Outlook crean uno nuevo
    $anterior = isset($r['antes']) ? ' Si ya la tenías en Google Calendar o en Outlook, borrá la anterior.' : '';
    $token = firmar($paraNosotros ? 'n' : 'c', $s['id']);
    $archivo = sitio() . '/agenda.php?' . http_build_query(['accion' => 'ics', 't' => $token]);
    $botones = [
        'google' => ['Google Calendar', enlaceGoogle($s, (int) $r['inicio'], $paraNosotros)],
        'archivo' => ['Apple y otros', $archivo],
        'outlook' => ['Outlook', enlaceOutlook($s, (int) $r['inicio'], $paraNosotros)],
    ];
    $primero = ['google' => 'google', 'outlook' => 'outlook', 'apple' => 'archivo', 'otro' => 'archivo'][$elegido] ?? null;
    if ($primero) $botones = [$primero => $botones[$primero]] + $botones;
    $nombre = $elegido === 'otro' ? 'tu calendario' : (CALENDARIOS[$elegido] ?? '');

    return pTarjeta(
        $elegido ? "¿La guardaste en $nombre?" : $titulo,
        pTexto(($elegido ? 'Si no llegaste a guardarla desde la página, hacelo desde acá: se abre con todo cargado.' : 'Se abre con el día, la hora y el link ya cargados.') . $anterior)
        . pBotones(...array_map(fn ($b) => pBoton($b[0], $b[1], false), array_values($botones)))
    );
}

/** Tarjeta para cambiar o cancelar. Al cliente le dice hasta cuándo puede; si ya no puede, que nos escriba. */
function pSurgioAlgo(array $s, array $r, string $titulo = '¿Te surgió algo?'): string
{
    $inicio = (int) $r['inicio'];
    if (!puedeCambiar($inicio, 'c')) {
        return pTarjeta($titulo, pTexto('Como falta poco, ya no se puede cambiar desde la página. Respondé este mail y lo vemos.'), true);
    }
    return pTarjeta(
        $titulo,
        pTexto('Si podés, avisanos con 24 horas. Desde acá la cambiás o la cancelás hasta el ' . fuerte(diaYHora(limiteDeCambios($inicio))) . ' (' . config()['limite_cambios_horas'] . ' horas antes).')
        . pBotones(pBoton('Cambiar o cancelar', enlace('reunion', 'c', $s['id']), false)),
        true
    );
}

function adjuntoIcs(array $s, array $r, bool $paraNosotros, bool $cancelada = false): array
{
    return ['nombre' => $cancelada ? 'demo-nyxum-cancelada.ics' : 'demo-nyxum.ics', 'contenido' => ics($s, $r, $paraNosotros, $cancelada)];
}

// ---------- Mails para el cliente ----------

function alClienteRecibido(array $s): array
{
    return correo(
        'Recibimos tu mensaje',
        'Stefa y Fran ya lo están revisando. Te escribimos para que elijas el día de tu demo.',
        'recibido',
        pAvance(1) . pColumnas(
            pTarjeta('Lo que sigue', pPasos([
                ['Revisamos tu mensaje', 'Stefa y Fran ya lo están viendo.'],
                ['Elegís el día y la hora', 'Te llega otro mail nuestro con la agenda.'],
                ['Te mostramos la demo', 'Una llamada de ' . config()['duracion'] . ' minutos' . porMeet() . ', con tu problema resuelto.'],
            ])),
            pTarjeta('¿Querés sumar algo?', pTexto('Una planilla, una captura o un detalle que te hayas olvidado: respondé este mail y nos llega directo.'))
            . pTarjeta('Para no perderte el próximo', pTexto('Te va a llegar de Nyxum, igual que este. Si no lo ves en tu bandeja principal, fijate en Promociones o en Spam.'), true),
            pEntrada(conNombre($s, 'Gracias por escribirnos.') . ' Stefa y Fran, de Nyxum, ya están revisando lo que nos contaste.')
        ) . pFirma('Hasta pronto,')
    );
}

function alClienteRevisado(array $s): array
{
    // Sin precios ni palabras de oferta: con eso, Gmail lo manda a la pestaña Promociones
    $hola = saludo($s['nombre']);
    $c = config();
    return correo(
        $hola !== '' ? "$hola, ya revisamos tu mensaje" : 'Ya revisamos tu mensaje',
        'Tenemos una idea de cómo automatizar tu tarea. Elegí el día y la hora de la llamada.',
        'revisado',
        pAvance(2) . pColumnas(
            pTarjeta(
                'Elegí tu horario',
                pTexto('Abrí el calendario y quedate con el día y la hora que te queden cómodos. Arrancan dentro de ' . $c['anticipacion_horas'] . ' horas, el tiempo que usamos para preparar tu demo.')
                . pBotones(pBoton('Elegir día y hora', enlace('reunion', 'c', $s['id'])))
                . pNota('Si ningún horario te sirve, respondé este mail y lo coordinamos.')
            ),
            pFicha([
                ['Cuánto dura', $c['duracion'] . ' minutos'],
                ['Dónde', $c['meet'] !== '' ? 'Google Meet' : 'Por videollamada'],
                ['Horarios', "Lunes a domingo, de {$c['hora_inicio']} a {$c['hora_fin']} (hora de Uruguay)"],
                ['Si después necesitás cambiarla', "Podés hasta {$c['limite_cambios_horas']} horas antes"],
            ]),
            pEntrada(conNombre($s, 'Ya revisamos tu pedido.') . ' Tenemos una idea de cómo automatizar la tarea que nos contaste y queremos mostrártela.')
        ) . pFirma('Nos vemos en la llamada,')
    );
}

function alClienteAgendada(array $s, array $r, string $calendario = ''): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        'Tu demo quedó confirmada: ' . diaYHora($inicio),
        'Te esperamos' . porMeet() . ' el ' . cuando($inicio) . '.',
        'agendada',
        pAvance(3) . pColumnas(
            pFecha('Tu demo', $inicio, acento('agendada'), 'entrar') . pCalendario($s, $r, false, 'Guardala en tu calendario', $calendario),
            pTarjeta('Ayudanos a prepararla', pTexto('Respondé este mail con un ejemplo de la tarea: una planilla, una captura o un mail. Así la demo se parece más a tu caso.'))
            . pSurgioAlgo($s, $r),
            pEntrada(conNombre($s, 'Quedó confirmado:') . ' nos vemos' . porMeet() . ' el ' . fuerte(diaYHora($inicio)) . '. Te vamos a mostrar la demo funcionando con tu caso.')
        ) . pNota('Te mandamos un recordatorio el día anterior y otro una hora antes.') . pFirma('Nos vemos,'),
        adjuntoIcs($s, $r, false)
    );
}

/** El cliente la cambió desde la página. */
function alClienteCambiada(array $s, array $r, string $calendario = ''): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        'Nuevo horario para tu demo: ' . diaYHora($inicio),
        'Pasamos tu demo al ' . cuando($inicio) . '.',
        'cambiada',
        pAvance(3) . pColumnas(
            pFecha('Nuevo horario', $inicio, acento('cambiada'), 'entrar', $r['antes'] ?? null),
            pCalendario($s, $r, false, 'Actualizá tu calendario', $calendario) . pSurgioAlgo($s, $r),
            pEntrada(conNombre($s, 'Listo, quedó el nuevo horario:') . ' nos vemos' . porMeet() . ' el ' . fuerte(diaYHora($inicio)) . '.')
        ) . pFirma('Nos vemos,'),
        adjuntoIcs($s, $r, false)
    );
}

/** La cambiamos nosotros. */
function alClienteMovida(array $s, array $r): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        'Nuevo horario para tu demo: ' . diaYHora($inicio),
        'Pasamos tu demo al ' . cuando($inicio) . '.',
        'movida',
        pAvance(3) . pColumnas(
            pFecha('Nuevo horario', $inicio, acento('movida'), 'entrar', $r['antes'] ?? null),
            pCalendario($s, $r, false, 'Actualizá tu calendario') . pSurgioAlgo($s, $r, '¿No te sirve este horario?'),
            pEntrada(conNombre($s, 'Nos surgió un imprevisto y pasamos la llamada al') . ' ' . fuerte(diaYHora($inicio)) . '. Perdón por el cambio.')
        ) . pFirma('Nos vemos,'),
        adjuntoIcs($s, $r, false)
    );
}

function alClienteCancelada(array $s, array $r, bool $laCancelamosNosotros): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        'Reunión cancelada: ' . diaYHora($inicio),
        $laCancelamosNosotros ? 'Tuvimos que cancelar la llamada. Elegí otro horario.' : 'Cancelaste la llamada. Podés elegir otro horario.',
        'cancelada',
        pColumnas(
            pFecha('Era el', $inicio, acento('cancelada'), 'cancelada'),
            pTarjeta(
                'La demo sigue en pie',
                pTexto($laCancelamosNosotros ? 'Elegí otro día y otra hora y te la mostramos igual.' : 'Cuando quieras, elegí otro día y otra hora.')
                . pBotones(pBoton('Elegir otro horario', enlace('reunion', 'c', $s['id'])))
            )
            . pTarjeta('¿La tenías en tu calendario?', pTexto('Abrí el archivo adjunto y se borra sola. En Google Calendar, borrala a mano.'), true),
            pEntrada($laCancelamosNosotros
                ? conNombre($s, 'Nos surgió un imprevisto y tuvimos que cancelar la llamada.') . ' Perdón.'
                : conNombre($s, 'Listo, cancelaste la llamada.') . ' Gracias por avisarnos.')
        ) . pFirma('Hasta pronto,'),
        adjuntoIcs($s, $r, false, true)
    );
}

function alClienteRecordatorio(array $s, array $r, bool $faltaUnaHora): array
{
    $titulo = $faltaUnaHora ? 'una-hora' : 'manana';
    $inicio = (int) $r['inicio'];
    return correo(
        $faltaUnaHora ? 'Tu demo con Nyxum empieza en una hora' : 'Mañana es tu demo con Nyxum',
        'Te esperamos' . porMeet() . ' el ' . cuando($inicio) . '.',
        $titulo,
        pAvance(3) . pColumnas(
            pFecha('Tu demo', $inicio, acento($titulo), 'entrar-ya'),
            ($faltaUnaHora
                ? pTarjeta('Antes de entrar', pTexto('Entrá un minuto antes para probar el micrófono y la cámara. Desde el celular también anda.'))
                    . pTarjeta('¿No llegás?', pTexto('Respondé este mail y buscamos otro momento.'), true)
                : pTarjeta('Para aprovecharla mejor', pTexto('Tené a mano un ejemplo de la tarea que hoy hacés a mano: una planilla, un mail o una captura.'))
                    . pSurgioAlgo($s, $r)),
            pEntrada($faltaUnaHora
                ? conNombre($s, 'Te esperamos a las') . ' ' . fuerte(hora($inicio)) . ' para mostrarte la demo.'
                : conNombre($s, 'Te esperamos mañana a las') . ' ' . fuerte(hora($inicio)) . ' para mostrarte la demo de tu automatización.')
        ) . pFirma('Nos vemos,')
    );
}

// ---------- Mails para nosotros ----------

/** Quién es y qué pidió: siempre en el mismo orden, en todos los avisos. */
function pCliente(array $s): string
{
    return pFicha([
        ['Cliente', h(linea($s['nombre']))],
        ['Empresa', $s['empresa'] !== '' ? h(linea($s['empresa'])) : '<span style="color:' . C_TENUE . ';">No la puso</span>'],
        ['Mail', '<a href="mailto:' . h($s['email']) . '" style="color:' . C_LILA . ';">' . h($s['email']) . '</a>'],
        ['Lo que pidió', nl2br(h($s['mensaje']))],
    ]);
}

/** Escribirle desde el mail, con el asunto puesto. */
function pResponderle(array $s): string
{
    return pBoton('Escribirle', 'mailto:' . $s['email'] . '?subject=' . rawurlencode('Tu mensaje a Nyxum'), false);
}

function pGestionar(array $s): string
{
    return pTarjeta(
        'Si necesitan cambiarla',
        pTexto('Ustedes pueden cambiarla o cancelarla hasta que empieza. Al cliente le avisamos por mail.')
        . pBotones(pBoton('Cambiar o cancelar', enlace('reunion', 'n', $s['id']), false), pResponderle($s)),
        true
    );
}

/** Las otras demos que vienen, para ver de un vistazo cómo queda la agenda. Si no hay, no va nada. */
function pOtrasDemos(array $r): string
{
    $filas = '';
    foreach ($r['otras'] ?? otrasDemos($r['id']) as $i => $otra) {
        $filas .= '<div style="' . ($i ? 'border-top:1px solid ' . C_BORDE . ';padding-top:12px;' : '') . 'margin:0 0 12px;font-family:' . F_TEXTO . ';font-size:16px;line-height:1.45;color:' . C_SUAVE . ';">'
            . fuerte(diaYHora((int) $otra['inicio'])) . '<br>' . h(nombreCompleto($otra)) . '</div>';
    }
    return $filas === '' ? '' : pTarjeta('También tienen agendado', $filas);
}

/** "Tienen 3 días para prepararla." */
function paraPreparar(int $inicio): string
{
    $dias = intdiv($inicio - time(), 86400);
    return $dias >= 2 ? " Tienen $dias días para prepararla." : '';
}

function aNosotrosNuevo(array $s): array
{
    return correo(
        'Nuevo mensaje de ' . nombreCompleto($s),
        'Escribió desde la web. Confirmá la revisión para mandarle la agenda.',
        'nuevo',
        pColumnas(
            pCliente($s),
            pTarjeta(
                '¿Ya lo revisaron?',
                pTexto('Confirmalo y le llega un mail para que elija el día y la hora de la demo.')
                . pBotones(pBoton('Confirmar revisión', enlace('revision', 'r', $s['id'])))
            )
            . pTarjeta('¿Les falta un dato?', pTexto('Con Responder también le llega directo al cliente.') . pBotones(pResponderle($s)), true),
            pEntrada(h(sujeto($s)) . ' completó el formulario de la web. Ya le llegó el mail de "Recibimos tu mensaje".')
        )
    );
}

function aNosotrosAgendada(array $s, array $r): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        'Demo agendada: ' . nombreCompleto($s) . ', ' . diaYHora($inicio),
        sujeto($s) . ' agendó la demo para el ' . cuando($inicio) . '.',
        'nosotros-agendada',
        pColumnas(
            pFecha('La demo', $inicio, acento('nosotros-agendada'), 'entrar') . pCalendario($s, $r, true, 'Guardala en tu calendario'),
            pCliente($s) . pOtrasDemos($r) . pGestionar($s),
            pEntrada(h(sujeto($s)) . ' agendó' . (config()['meet'] !== '' ? ' un Meet' : ' la llamada') . ' para el ' . fuerte(diaYHora($inicio)) . '.' . paraPreparar($inicio))
        ),
        adjuntoIcs($s, $r, true)
    );
}

function aNosotrosCambiada(array $s, array $r, bool $laMovimosNosotros): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        'Demo movida: ' . nombreCompleto($s) . ', ' . diaYHora($inicio),
        'La demo con ' . nombreCompleto($s) . ' pasó al ' . cuando($inicio) . '.',
        'nosotros-cambiada',
        pColumnas(
            pFecha('Nuevo horario', $inicio, acento('nosotros-cambiada'), 'entrar', $r['antes'] ?? null) . pCalendario($s, $r, true, 'Actualizá tu calendario'),
            pCliente($s) . pOtrasDemos($r) . pGestionar($s),
            pEntrada(($laMovimosNosotros
                ? 'Desde Nyxum pasaron la demo con ' . h(sujeto($s)) . ' al '
                : h(sujeto($s)) . ' pasó la demo al ') . fuerte(diaYHora($inicio)) . '.' . ($laMovimosNosotros ? ' Ya le avisamos por mail.' : ''))
        ),
        adjuntoIcs($s, $r, true)
    );
}

function aNosotrosCancelada(array $s, array $r, bool $laCancelamosNosotros): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        'Demo cancelada: ' . nombreCompleto($s) . ', ' . diaYHora($inicio),
        ($laCancelamosNosotros ? 'Cancelaron la demo con ' : 'Canceló la demo: ') . nombreCompleto($s) . '.',
        'nosotros-cancelada',
        pColumnas(
            pFecha('Era el', $inicio, acento('nosotros-cancelada'), 'cancelada')
            . pTarjeta('¿La tenías en tu calendario?', pTexto('Abrí el archivo adjunto y se borra sola. En Google Calendar, borrala a mano.'), true),
            pCliente($s)
            . pTarjeta('Qué puede hacer ahora', pTexto('Tiene un botón para elegir otro horario. Si lo hace, les avisamos.') . pBotones(pResponderle($s)), true),
            pEntrada($laCancelamosNosotros
                ? 'Cancelaron desde Nyxum la demo con ' . h(nombreCompleto($s)) . '. Ya le avisamos por mail.'
                : h(sujeto($s)) . ' canceló la demo.')
        ),
        adjuntoIcs($s, $r, true, true)
    );
}

function aNosotrosRecordatorio(array $s, array $r, bool $faltaUnaHora): array
{
    $titulo = $faltaUnaHora ? 'nosotros-una-hora' : 'nosotros-manana';
    $inicio = (int) $r['inicio'];
    return correo(
        ($faltaUnaHora ? 'En una hora: demo con ' : 'Mañana: demo con ') . nombreCompleto($s),
        'Demo con ' . nombreCompleto($s) . ' el ' . cuando($inicio) . '.',
        $titulo,
        pColumnas(
            pFecha('La demo', $inicio, acento($titulo), 'entrar-ya') . pGestionar($s),
            pCliente($s),
            pEntrada('La demo con ' . h(sujeto($s)) . ' es ' . ($faltaUnaHora ? 'hoy' : 'mañana') . ' a las ' . fuerte(hora($inicio)) . '.')
        )
    );
}

// ---------- Envío ----------

/**
 * Manda un mail. Por Brevo si hay clave; si no hay o Brevo falla, con el correo del hosting.
 * $responderA: a quién va el "Responder" (en los avisos a nosotros, el cliente).
 */
function mandar(string $para, string $nombre, array $correo, ?string $responderA = null): bool
{
    $c = config();
    if ($c['correos_a_carpeta'] !== '') return guardarEnCarpeta($c['correos_a_carpeta'], $para, $correo, $responderA);
    if ($c['brevo_clave'] !== '' && porBrevo($c['brevo_clave'], $para, $nombre, $correo, $responderA)) return true;
    return porElHosting($para, $correo, $responderA);
}

function porBrevo(string $clave, string $para, string $nombre, array $correo, ?string $responderA): bool
{
    $datos = [
        'sender' => ['name' => NOMBRE_REMITENTE, 'email' => REMITENTE],
        'to' => [array_filter(['email' => $para, 'name' => linea($nombre)])],
        'replyTo' => ['email' => $responderA ?? DESTINO],
        'subject' => $correo['asunto'],
        'htmlContent' => $correo['html'],
        'textContent' => $correo['texto'],
    ];
    if ($correo['adjunto']) {
        $datos['attachment'] = [['name' => $correo['adjunto']['nombre'], 'content' => base64_encode($correo['adjunto']['contenido'])]];
    }
    // Brevo le agrega "Darse de baja" a todos los mails. Si alguien lo toca en nuestra casilla, dejarían de
    // llegar los avisos de clientes sin que nos enteremos: antes de cada uno se vuelve a habilitar.
    // Solo con nuestra dirección: si un cliente se da de baja, se respeta.
    if ($para === DESTINO) pedirABrevo('DELETE', '/smtp/blockedContacts/' . rawurlencode(DESTINO), $clave);
    [$codigo, $respuesta] = pedirABrevo('POST', '/smtp/email', $clave, $datos);
    if ($codigo >= 200 && $codigo < 300) return true;
    error_log('Nyxum: Brevo respondió ' . $codigo . ' ' . substr($respuesta, 0, 300));
    return false;
}

/** Un pedido a la API de Brevo. Devuelve [código, respuesta]; código 0 si no se pudo conectar. */
function pedirABrevo(string $metodo, string $ruta, string $clave, ?array $datos = null): array
{
    $url = config()['brevo_api'] . $ruta;
    $cuerpo = $datos === null ? '' : json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $cabeceras = ['accept: application/json', 'content-type: application/json', 'api-key: ' . $clave];

    if (function_exists('curl_init')) {
        $pedido = curl_init($url);
        curl_setopt_array($pedido, [
            CURLOPT_CUSTOMREQUEST => $metodo,
            CURLOPT_HTTPHEADER => $cabeceras,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_TIMEOUT => 15,
        ] + ($datos === null ? [] : [CURLOPT_POSTFIELDS => $cuerpo]));
        $respuesta = curl_exec($pedido);
        return [(int) curl_getinfo($pedido, CURLINFO_RESPONSE_CODE), (string) $respuesta];
    }
    $respuesta = @file_get_contents($url, false, stream_context_create(['http' => [
        'method' => $metodo, 'header' => implode("\r\n", $cabeceras), 'content' => $cuerpo, 'timeout' => 15, 'ignore_errors' => true,
    ]]));
    return [(int) (preg_match('#^HTTP/\S+ (\d{3})#', $http_response_header[0] ?? '', $m) ? $m[1] : 0), (string) $respuesta];
}

/**
 * La clave de Brevo vence en la fecha que se eligió al crearla y también si pasa 90 días sin uso.
 * Una vez por semana (desde el cron) se hace una consulta: así cuenta como usada aunque no haya
 * pedidos nuevos, y si dejó de servir nos llega un aviso con el correo del hosting.
 * Devuelve el código de Brevo, o null si no tocaba revisar.
 */
function cuidarClaveDeBrevo(?int $ahora = null): ?int
{
    $c = config();
    $ahora ??= time();
    if ($c['brevo_clave'] === '') return null;
    $marca = carpetaPrivada() . '/clave-revisada.txt';
    if ((int) @file_get_contents($marca) > $ahora - 7 * 86400) return null;

    [$codigo] = pedirABrevo('GET', '/smtp/statistics/aggregatedReport?days=1', $c['brevo_clave']);
    if ($codigo === 0) return 0; // sin conexión: se prueba en la próxima corrida
    @file_put_contents($marca, (string) $ahora, LOCK_EX);
    if ($codigo === 401) {
        $aviso = correo(
            'La clave de Brevo dejó de funcionar',
            'Hay que crear una nueva para que los mails a los clientes no caigan en Spam.',
            'clave',
            pEntrada('Los mails de la web siguen saliendo, pero con el correo del hosting, y a algunos clientes les pueden caer en Spam.')
            . pParrafo('Para arreglarlo, creen una clave nueva en Brevo (SMTP y API, Claves API, con permiso "Todos" en Emails transaccionales) y péguenla en <strong style="color:' . C_TEXTO . ';">nyxum-privado/config.php</strong>, en el hosting.')
            . pNota('Este aviso se repite una vez por semana hasta que se cambie.')
        );
        $c['correos_a_carpeta'] !== '' ? guardarEnCarpeta($c['correos_a_carpeta'], DESTINO, $aviso, null) : porElHosting(DESTINO, $aviso, null);
    }
    return $codigo;
}

function porElHosting(string $para, array $correo, ?string $responderA): bool
{
    $limite = 'nyxum-' . bin2hex(random_bytes(8));
    $partes = "--$limite\r\nContent-Type: multipart/alternative; boundary=\"$limite-alt\"\r\n\r\n"
        . "--$limite-alt\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($correo['texto']))
        . "--$limite-alt\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($correo['html']))
        . "--$limite-alt--\r\n";
    if ($correo['adjunto']) {
        $partes .= "--$limite\r\nContent-Type: text/calendar; charset=UTF-8; name=\"{$correo['adjunto']['nombre']}\"\r\n"
            . "Content-Disposition: attachment; filename=\"{$correo['adjunto']['nombre']}\"\r\nContent-Transfer-Encoding: base64\r\n\r\n"
            . chunk_split(base64_encode($correo['adjunto']['contenido']));
    }
    $partes .= "--$limite--\r\n";
    return mail(
        $para,
        '=?UTF-8?B?' . base64_encode($correo['asunto']) . '?=',
        $partes,
        [
            'From' => '=?UTF-8?B?' . base64_encode(NOMBRE_REMITENTE) . '?= <' . REMITENTE . '>',
            'Reply-To' => $responderA ?? DESTINO,
            'MIME-Version' => '1.0',
            'Content-Type' => "multipart/mixed; boundary=\"$limite\"",
        ],
        '-f' . REMITENTE
    );
}

/** Solo para probar en la compu: cada mail queda como un .json (datos) y un .html (para mirarlo). */
function guardarEnCarpeta(string $carpeta, string $para, array $correo, ?string $responderA): bool
{
    if (!is_dir($carpeta)) mkdir($carpeta, 0700, true);
    static $n = 0;
    $base = sprintf('%s/%d-%03d-%04d', rtrim($carpeta, '/'), time(), ++$n, random_int(0, 9999));
    file_put_contents("$base.html", $correo['html']);
    file_put_contents("$base.json", json_encode([
        'para' => $para,
        'responder_a' => $responderA ?? DESTINO,
        'asunto' => $correo['asunto'],
        'texto' => $correo['texto'],
        'adjunto' => $correo['adjunto'],
    ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
    return true;
}
