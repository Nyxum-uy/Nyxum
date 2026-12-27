<?php
// Los mails de Nyxum: la plantilla con el diseño de marca, cada mail del recorrido y el envío
// (por Brevo; si Brevo no está configurado o falla, con el correo del hosting).
//
// La plantilla usa tablas y estilos en línea: es lo único que entienden igual Gmail, Outlook,
// Apple Mail y los celulares. El degradado va en una imagen (correo/cabecera.jpg) porque Gmail
// no muestra degradados de CSS. Bricolage e Inter se ven en Apple Mail; en Gmail, una letra parecida.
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

function pTitulo(string $texto): string
{
    return '<h1 style="margin:0 0 16px;font-family:' . F_TITULO . ';font-size:34px;line-height:1.05;font-weight:800;letter-spacing:-1px;color:' . C_TEXTO . ';" class="titulo">' . $texto . '</h1>';
}

function pParrafo(string $html): string
{
    return '<p style="margin:0 0 16px;font-family:' . F_TEXTO . ';font-size:16px;line-height:1.6;color:' . C_SUAVE . ';">' . $html . '</p>';
}

/** Ficha con filas de dato: [['Día', 'martes 5 de enero'], ...]. Los valores ya vienen escapados. */
function pFicha(array $filas, string $acento = C_LILA): string
{
    $html = '';
    foreach ($filas as $i => [$etiqueta, $valor]) {
        $separador = $i ? 'border-top:1px solid ' . C_BORDE . ';' : '';
        $html .= '<tr><td style="padding:14px 20px;' . $separador . '">'
            . '<div style="font-family:' . F_TEXTO . ';font-size:13px;line-height:1.4;color:' . $acento . ';margin:0 0 2px;">' . h($etiqueta) . '</div>'
            . '<div style="font-family:' . F_TEXTO . ';font-size:16px;line-height:1.5;color:' . C_TEXTO . ';word-break:break-word;">' . $valor . '</div>'
            . '</td></tr>';
    }
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;background:' . C_SUPERFICIE_ALTA . ';border:1px solid ' . C_BORDE . ';border-radius:16px;border-collapse:separate;">' . $html . '</table>';
}

/** Botón que se ve igual en todos los programas de correo. */
function pBoton(string $texto, string $url, bool $principal = true): string
{
    $fondo = $principal ? C_CORAL : C_SUPERFICIE_ALTA;
    $color = $principal ? C_NEGRO : C_TEXTO;
    $borde = $principal ? C_CORAL : '#4A4A50';
    return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 8px 12px 0;display:inline-table;"><tr>'
        . '<td style="border-radius:999px;background:' . $fondo . ';border:1px solid ' . $borde . ';">'
        . '<a href="' . h($url) . '" style="display:inline-block;padding:14px 26px;font-family:' . F_TEXTO . ';font-size:16px;line-height:1.2;font-weight:600;color:' . $color . ';text-decoration:none;border-radius:999px;">' . h($texto) . '</a>'
        . '</td></tr></table>';
}

function pBotones(string ...$botones): string
{
    return '<div style="margin:4px 0 20px;">' . implode('', $botones) . '</div>';
}

/** Dónde está el pedido: recibido → revisado → demo. Solo en los mails al cliente. */
function pAvance(int $paso): string
{
    $celdas = '';
    foreach (['Recibido', 'Revisado', 'Demo agendada'] as $i => $etiqueta) {
        $hecho = $i < $paso;
        $barra = $hecho ? C_MENTA : C_BORDE;
        $color = $hecho ? C_TEXTO : C_TENUE;
        $celdas .= '<td width="33%" style="padding:0 ' . ($i < 2 ? '6px' : '0') . ' 0 0;vertical-align:top;">'
            . '<div style="height:4px;line-height:4px;font-size:0;background:' . $barra . ';border-radius:4px;">&nbsp;</div>'
            . '<div style="padding-top:8px;font-family:' . F_TEXTO . ';font-size:12px;line-height:1.3;color:' . $color . ';">' . $etiqueta . '</div></td>';
    }
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 28px;"><tr>' . $celdas . '</tr></table>';
}

function pNota(string $html): string
{
    return '<p style="margin:8px 0 0;font-family:' . F_TEXTO . ';font-size:13px;line-height:1.55;color:' . C_TENUE . ';">' . $html . '</p>';
}

/** Arma el mail completo alrededor del contenido. $previa es la línea que se ve en la bandeja. */
function plantilla(string $previa, string $contenido): string
{
    $s = sitio();
    $relleno = str_repeat('&#8203;&nbsp;', 40); // que la bandeja no muestre el resto después de la previa
    return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">'
        . '<meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">'
        . '<title>Nyxum</title><style>'
        . "@font-face{font-family:'Bricolage Grotesque';font-weight:800;src:url($s/correo/bricolage-800.woff2) format('woff2');}"
        . "@font-face{font-family:'Inter';font-weight:400;src:url($s/correo/inter-400.woff2) format('woff2');}"
        . "@font-face{font-family:'Inter';font-weight:600;src:url($s/correo/inter-600.woff2) format('woff2');}"
        . 'body{margin:0;padding:0;background:' . C_NEGRO . ';}a{color:' . C_LILA . ';}'
        . '@media (max-width:620px){.cuerpo{padding:28px 22px 8px !important;}.titulo{font-size:28px !important;}.marco{padding:12px 8px !important;}}'
        . '</style></head>'
        . '<body style="margin:0;padding:0;background:' . C_NEGRO . ';">'
        . '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:' . C_NEGRO . ';">' . h($previa) . $relleno . '</div>'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' . C_NEGRO . ';"><tr><td align="center" class="marco" style="padding:32px 16px;">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:' . C_SUPERFICIE . ';border:1px solid ' . C_BORDE . ';border-radius:24px;border-collapse:separate;">'
        . '<tr><td style="padding:0;border-radius:24px 24px 0 0;background:' . C_NEGRO . ';">'
        . '<a href="' . $s . '/" style="text-decoration:none;"><img src="' . $s . '/correo/cabecera.jpg" width="600" alt="Nyxum*: lo repetitivo, resuelto." style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:24px 24px 0 0;font-family:' . F_TITULO . ';font-size:28px;font-weight:800;color:' . C_TEXTO . ';"></a>'
        . '</td></tr>'
        . '<tr><td class="cuerpo" style="padding:40px 44px 16px;">' . $contenido . '</td></tr>'
        . '<tr><td style="padding:8px 44px 36px;" class="cuerpo">'
        . '<div style="border-top:1px solid ' . C_BORDE . ';padding-top:24px;">'
        . '<div style="font-family:' . F_TITULO . ';font-size:20px;line-height:1.2;font-weight:800;letter-spacing:-0.5px;color:' . C_TEXTO . ';">Lo repetitivo, resuelto.</div>'
        . '<div style="padding-top:8px;font-family:' . F_TEXTO . ';font-size:13px;line-height:1.7;color:' . C_TENUE . ';">'
        . '<a href="mailto:' . DESTINO . '" style="color:' . C_TENUE . ';text-decoration:underline;">' . DESTINO . '</a><br>'
        . '<a href="https://www.instagram.com/nyxum_uy/" style="color:' . C_TENUE . ';text-decoration:underline;">@nyxum_uy</a> en Instagram<br>'
        . 'Nyxum, Montevideo, Uruguay</div></div>'
        . '</td></tr></table>'
        . '</td></tr></table></body></html>';
}

/** Versión en texto plano: la leen algunos programas y ayuda a no caer en Spam. */
function textoPlano(string $html): string
{
    $html = preg_replace(['#<head>.*?</head>#s', '#<div style="display:none.*?</div>#s', '#<div style="height:4px[^>]*>.*?</div>#s'], '', $html);
    $html = preg_replace('#<a [^>]*><img[^>]*></a>#s', 'Nyxum*', $html);
    $html = preg_replace('#<a [^>]*href="([^"]+)"[^>]*>(.*?)</a>#s', '$2 ($1)', $html);
    $html = preg_replace('#<(br|/p|/h1|/tr|/div)[^>]*>#i', "\n", $html);
    $texto = html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $texto = str_replace(["\u{200B}", "\u{A0}"], ['', ' '], $texto);
    return trim((string) preg_replace("/\n\s*\n\s*\n+/", "\n\n", preg_replace('/[ \t]+/', ' ', $texto)));
}

function correo(string $asunto, string $previa, string $contenido, ?array $adjunto = null): array
{
    $html = plantilla($previa, $contenido);
    return ['asunto' => $asunto, 'html' => $html, 'texto' => textoPlano($html), 'adjunto' => $adjunto];
}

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

function botonesCalendario(array $s, array $r, string $token, bool $paraNosotros): string
{
    $apple = sitio() . '/agenda.php?' . http_build_query(['accion' => 'ics', 't' => $token]);
    return pBotones(
        pBoton('Google Calendar', enlaceGoogle($s, (int) $r['inicio'], $paraNosotros), false),
        pBoton('Outlook', enlaceOutlook($s, (int) $r['inicio'], $paraNosotros), false),
        pBoton('Apple y otros', $apple, false),
    );
}

function adjuntoIcs(array $s, array $r, bool $paraNosotros, bool $cancelada = false): array
{
    return ['nombre' => $cancelada ? 'demo-nyxum-cancelada.ics' : 'demo-nyxum.ics', 'contenido' => ics($s, $r, $paraNosotros, $cancelada)];
}

function filaMeet(): array
{
    $meet = config()['meet'];
    return $meet !== '' ? [['Dónde', '<a href="' . h($meet) . '" style="color:' . C_LILA . ';">Google Meet</a>']] : [];
}

// ---------- Mails para el cliente ----------

function alClienteRecibido(array $s): array
{
    $hola = saludo($s['nombre']);
    return correo(
        'Recibimos tu mensaje',
        'Stefa y Fran ya lo están revisando. Te escribimos para que elijas el día de tu demo.',
        pAvance(1)
        . pTitulo('Recibimos tu mensaje' . ($hola !== '' ? ', ' . h($hola) : '') . '.')
        . pParrafo('Gracias por escribirnos. Stefa y Fran, de Nyxum, ya están revisando lo que nos contaste.')
        . pParrafo('Cuando terminemos te llega otro mail para que elijas el día y la hora de una llamada. Ahí te mostramos la demo con tu problema resuelto, sin costo.')
        . pNota('Si querés sumar algo, respondé este mail y nos llega directo.')
    );
}

function alClienteRevisado(array $s): array
{
    return correo(
        'Revisamos tu mensaje: elegí el día de tu demo',
        'Ya revisamos cómo automatizar tu tarea. Elegí día y hora para la llamada.',
        pAvance(2)
        . pTitulo(conNombre($s, 'Ya revisamos tu pedido.'))
        . pParrafo('Estudiamos la tarea que nos contaste y ya tenemos una idea de cómo automatizarla. Ahora queremos mostrártela.')
        . pParrafo('Elegí el día y la hora que te queden cómodos para una llamada de 30 minutos por Google Meet. Los horarios arrancan dentro de 48 horas, el tiempo que usamos para preparar tu demo.')
        . pBotones(pBoton('Elegir día y hora', enlace('reunion', 'c', $s['id'])))
        . pNota('Lunes a domingo, de 9 a 18 (hora de Uruguay). Si ningún horario te sirve, respondé este mail y lo coordinamos.')
    );
}

function alClienteAgendada(array $s, array $r, string $titulo = 'Tu demo quedó agendada.', string $asunto = 'Tu demo con Nyxum quedó agendada'): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        $asunto . ': ' . diaEnPalabras($inicio) . ' a las ' . hora($inicio),
        'Te esperamos el ' . cuando($inicio) . '.',
        pAvance(3)
        . pTitulo(conNombre($s, $titulo))
        . pParrafo('Te esperamos en la llamada. Te vamos a mostrar la demo funcionando con tu caso y vas a poder preguntarnos todo.')
        . pFicha(array_merge([['Cuándo', h(cuando($inicio))]], filaMeet()))
        . (config()['meet'] !== '' ? pBotones(pBoton('Entrar a la reunión', config()['meet'])) : '')
        . pParrafo('<strong style="color:' . C_TEXTO . ';">Agregala a tu calendario</strong>')
        . botonesCalendario($s, $r, firmar('c', $s['id']), false)
        . pNota('Te mandamos un recordatorio el día anterior y una hora antes. ¿Te surgió algo? <a href="' . h(enlace('reunion', 'c', $s['id'])) . '" style="color:' . C_LILA . ';">Cambiá el horario o cancelá</a>.'),
        adjuntoIcs($s, $r, false)
    );
}

function alClienteCambiada(array $s, array $r, bool $loCambiamosNosotros): array
{
    return $loCambiamosNosotros
        ? alClienteAgendadaConAviso($s, $r, pParrafo('Nos surgió un imprevisto y pasamos la llamada a otro horario. Perdón por el cambio. Si no te sirve, elegí otro con el link de abajo.'))
        : alClienteAgendada($s, $r, 'Cambiaste el horario de tu demo.', 'Nuevo horario para tu demo');
}

/** Igual que "agendada", pero con un párrafo extra arriba (cuando el cambio lo hicimos nosotros). */
function alClienteAgendadaConAviso(array $s, array $r, string $aviso): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        'Nuevo horario para tu demo: ' . diaEnPalabras($inicio) . ' a las ' . hora($inicio),
        'Pasamos tu demo al ' . cuando($inicio) . '.',
        pAvance(3)
        . pTitulo(conNombre($s, 'Tuvimos que mover tu demo.'))
        . $aviso
        . pFicha(array_merge([['Nuevo horario', h(cuando($inicio))]], filaMeet()))
        . (config()['meet'] !== '' ? pBotones(pBoton('Entrar a la reunión', config()['meet'])) : '')
        . pParrafo('<strong style="color:' . C_TEXTO . ';">Actualizá tu calendario</strong>')
        . botonesCalendario($s, $r, firmar('c', $s['id']), false)
        . pNota('<a href="' . h(enlace('reunion', 'c', $s['id'])) . '" style="color:' . C_LILA . ';">Elegir otro horario o cancelar</a>.'),
        adjuntoIcs($s, $r, false)
    );
}

function alClienteCancelada(array $s, array $r, bool $laCancelamosNosotros): array
{
    $inicio = (int) $r['inicio'];
    $texto = $laCancelamosNosotros
        ? pParrafo('Nos surgió un imprevisto y tuvimos que cancelar la llamada. Perdón. Elegí otro día y hora con el botón y te mostramos la demo igual.')
        : pParrafo('Listo, cancelaste la llamada. Cuando quieras, elegí otro día y hora: la demo sigue en pie.');
    return correo(
        'Reunión cancelada: ' . diaEnPalabras($inicio) . ' a las ' . hora($inicio),
        $laCancelamosNosotros ? 'Tuvimos que cancelar la llamada. Elegí otro horario.' : 'Cancelaste la llamada. Podés elegir otro horario.',
        pTitulo(conNombre($s, 'La reunión quedó cancelada.'))
        . $texto
        . pFicha([['Era el', '<span style="text-decoration:line-through;">' . h(cuando($inicio)) . '</span>']])
        . pBotones(pBoton('Elegir otro horario', enlace('reunion', 'c', $s['id'])))
        . pNota('Si la habías agregado a tu calendario, el archivo adjunto la saca.'),
        adjuntoIcs($s, $r, false, true)
    );
}

function alClienteRecordatorio(array $s, array $r, bool $faltaUnaHora): array
{
    $inicio = (int) $r['inicio'];
    $cuanto = $faltaUnaHora ? 'en una hora' : 'mañana';
    return correo(
        $faltaUnaHora ? 'Tu demo con Nyxum empieza en una hora' : 'Mañana es tu demo con Nyxum',
        'Te esperamos el ' . cuando($inicio) . '.',
        pAvance(3)
        . pTitulo(conNombre($s, 'Nos vemos ' . $cuanto . '.'))
        . pParrafo($faltaUnaHora
            ? 'Te esperamos en la llamada para mostrarte la demo. Entrá con el botón cuando sea la hora.'
            : 'Te recordamos la llamada para mostrarte la demo de tu automatización.')
        . pFicha(array_merge([['Cuándo', h(cuando($inicio))]], filaMeet()))
        . (config()['meet'] !== '' ? pBotones(pBoton('Entrar a la reunión', config()['meet'])) : '')
        . pNota('¿Te surgió algo? <a href="' . h(enlace('reunion', 'c', $s['id'])) . '" style="color:' . C_LILA . ';">Cambiá el horario o cancelá</a>.')
    );
}

// ---------- Mails para nosotros ----------

function aNosotrosNuevo(array $s): array
{
    $filas = [
        ['Nombre', h(linea($s['nombre']))],
        ['Empresa', $s['empresa'] !== '' ? h(linea($s['empresa'])) : '<span style="color:' . C_TENUE . ';">No la puso</span>'],
        ['Mail', '<a href="mailto:' . h($s['email']) . '" style="color:' . C_LILA . ';">' . h($s['email']) . '</a>'],
        ['¿Qué tarea te gustaría dejar de hacer?', nl2br(h($s['mensaje']))],
    ];
    return correo(
        'Nuevo mensaje de ' . nombreCompleto($s),
        'Escribió desde la web. Confirmá la revisión para mandarle la agenda.',
        pTitulo('Nuevo mensaje desde la web.')
        . pParrafo(h(sujeto($s)) . ' completó el formulario. A esta persona ya le llegó el mail de "Recibimos tu mensaje".')
        . pFicha($filas)
        . pParrafo('Cuando lo hayan revisado, confirmalo: le llega un mail para que elija el día de la demo.')
        . pBotones(pBoton('Confirmar revisión', enlace('revision', 'r', $s['id'])))
        . pNota('Con Responder le escribís directo a esta persona.')
    );
}

function aNosotrosAgendada(array $s, array $r, string $que = 'agendó'): array
{
    $inicio = (int) $r['inicio'];
    $nuevo = $que === 'agendó';
    return correo(
        ($nuevo ? 'Demo agendada' : 'Demo movida') . ': ' . nombreCompleto($s) . ', ' . diaEnPalabras($inicio) . ' a las ' . hora($inicio),
        sujeto($s) . " $que la demo para el " . cuando($inicio) . '.',
        pTitulo($nuevo ? 'Agendaron una demo.' : 'Cambió el horario de una demo.')
        . pParrafo(h(sujeto($s)) . ' ' . h($que) . ' la llamada' . ($nuevo ? '' : ' a otro horario') . '.')
        . pFicha(array_merge([
            [$nuevo ? 'Cuándo' : 'Nuevo horario', h(cuando($inicio))],
            ['Quién', h(nombreCompleto($s))],
            ['Mail', '<a href="mailto:' . h($s['email']) . '" style="color:' . C_LILA . ';">' . h($s['email']) . '</a>'],
        ], filaMeet(), [['Lo que nos contó', nl2br(h($s['mensaje']))]]))
        . pParrafo('<strong style="color:' . C_TEXTO . ';">Agregala a tu calendario</strong>')
        . botonesCalendario($s, $r, firmar('n', $s['id']), true)
        . pBotones(pBoton('Ver, cambiar o cancelar', enlace('reunion', 'n', $s['id'])))
        . pNota('Les llega un recordatorio a ustedes y a esta persona el día anterior y una hora antes.'),
        adjuntoIcs($s, $r, true)
    );
}

function aNosotrosCancelada(array $s, array $r, bool $laCancelamosNosotros): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        'Demo cancelada: ' . nombreCompleto($s) . ', ' . diaEnPalabras($inicio) . ' a las ' . hora($inicio),
        ($laCancelamosNosotros ? 'Cancelaron la demo con ' : 'Canceló la demo: ') . nombreCompleto($s) . '.',
        pTitulo('Se canceló una demo.')
        . pParrafo($laCancelamosNosotros
            ? 'Cancelaron desde Nyxum la llamada con ' . h(nombreCompleto($s)) . '. A esta persona le llegó el aviso con un botón para elegir otro horario.'
            : h(sujeto($s)) . ' canceló la llamada. Puede elegir otro horario cuando quiera; si lo hace, les avisamos.')
        . pFicha([
            ['Era el', '<span style="text-decoration:line-through;">' . h(cuando($inicio)) . '</span>'],
            ['Mail', '<a href="mailto:' . h($s['email']) . '" style="color:' . C_LILA . ';">' . h($s['email']) . '</a>'],
        ])
        . pNota('El archivo adjunto la saca de tu calendario.'),
        adjuntoIcs($s, $r, true, true)
    );
}

function aNosotrosRecordatorio(array $s, array $r, bool $faltaUnaHora): array
{
    $inicio = (int) $r['inicio'];
    return correo(
        ($faltaUnaHora ? 'En una hora: demo con ' : 'Mañana: demo con ') . nombreCompleto($s),
        'Demo con ' . nombreCompleto($s) . ' el ' . cuando($inicio) . '.',
        pTitulo($faltaUnaHora ? 'En una hora tienen una demo.' : 'Mañana tienen una demo.')
        . pFicha(array_merge([
            ['Cuándo', h(cuando($inicio))],
            ['Quién', h(nombreCompleto($s))],
            ['Mail', '<a href="mailto:' . h($s['email']) . '" style="color:' . C_LILA . ';">' . h($s['email']) . '</a>'],
        ], filaMeet(), [['Lo que nos contó', nl2br(h($s['mensaje']))]]))
        . (config()['meet'] !== '' ? pBotones(pBoton('Entrar a la reunión', config()['meet'])) : '')
        . pBotones(pBoton('Ver, cambiar o cancelar', enlace('reunion', 'n', $s['id']), false))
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
    $cuerpo = json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $cabeceras = ['accept: application/json', 'content-type: application/json', 'api-key: ' . $clave];

    if (function_exists('curl_init')) {
        $pedido = curl_init('https://api.brevo.com/v3/smtp/email');
        curl_setopt_array($pedido, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $cuerpo,
            CURLOPT_HTTPHEADER => $cabeceras,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
        ]);
        $respuesta = curl_exec($pedido);
        $codigo = (int) curl_getinfo($pedido, CURLINFO_RESPONSE_CODE);
        curl_close($pedido);
    } else {
        $respuesta = @file_get_contents('https://api.brevo.com/v3/smtp/email', false, stream_context_create(['http' => [
            'method' => 'POST', 'header' => implode("\r\n", $cabeceras), 'content' => $cuerpo, 'timeout' => 15, 'ignore_errors' => true,
        ]]));
        $codigo = (int) (preg_match('#^HTTP/\S+ (\d{3})#', $http_response_header[0] ?? '', $m) ? $m[1] : 0);
    }
    if ($codigo >= 200 && $codigo < 300) return true;
    error_log('Nyxum: Brevo respondió ' . $codigo . ' ' . substr((string) $respuesta, 0, 300));
    return false;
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
