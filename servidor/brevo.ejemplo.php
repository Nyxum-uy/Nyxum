<?php
// Modelo de la configuración privada del formulario de contacto (public/api/contacto.php).
//
// En Bluehost: copialo como  nyxum-privado/brevo.php  AFUERA de public_html, por ejemplo
//   /home/TU_USUARIO/nyxum-privado/brevo.php      (al lado de public_html, no adentro)
// Así nadie lo puede abrir desde la web. Los pasos completos están en el README.
//
// NUNCA lo subas a GitHub con la clave de verdad: este modelo sí va al repo, brevo.php no
// (está en el .gitignore).

return [
    // La clave de la API de Brevo: en Brevo, "SMTP y API" → "Claves API" → "Generar una nueva clave".
    'brevo_api_key' => 'PEGÁ-ACÁ-LA-CLAVE-DE-BREVO',

    // Desde qué dirección salen los mails. Tiene que ser de nyxum.uy, y el dominio tiene que
    // estar autenticado en Brevo (Gmail no sirve: Brevo no deja mandar desde ahí).
    // [Pendiente: definir la dirección, por ejemplo hola@nyxum.uy]
    'remitente_email' => 'hola@nyxum.uy',
    'remitente_nombre' => 'Nyxum',

    // Adónde llega el aviso de cada consulta, y adónde van las respuestas de los clientes
    'aviso_a' => 'somosnyxum.uy@gmail.com',
    'responder_a' => 'somosnyxum.uy@gmail.com',

    // La dirección del sitio (para el logo y la letra de los mails)
    'sitio' => 'https://nyxum.uy',

    // Topes contra el abuso: consultas por persona por hora, y consultas por día en todo el
    // sitio. Cada consulta usa 2 mails; el plan gratis de Brevo manda 300 por día.
    'limite_por_hora' => 5,
    'limite_por_dia' => 100,
];
