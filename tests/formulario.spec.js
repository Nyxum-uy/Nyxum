import { test, expect } from '@playwright/test';

const formulario = (page) => page.locator('form[name="contacto"]');

/**
 * Simula la respuesta de public/api/contacto.php (el preview local no corre PHP; el PHP de
 * verdad, con los mails, se prueba en correo-php.spec.js).
 */
async function simularServidor(page, status) {
  const envios = [];
  await page.route('**/api/contacto.php', async (route) => {
    envios.push(route.request());
    await route.fulfill({ status, json: status === 200 ? { ok: true } : { ok: false, error: 'envio' } });
  });
  return envios;
}

async function completar(page, { mail = 'nombre@empresa.com' } = {}) {
  const form = formulario(page);
  await form.getByLabel('Nombre').fill('Ana');
  await form.getByLabel('Mail').fill(mail);
  await form.getByLabel('¿Qué tarea te gustaría dejar de hacer?').fill('Pasar las ventas a una planilla.');
}

test('va al PHP del servidor (también sin JavaScript) y la trampa para bots está oculta', async ({ page }) => {
  await page.goto('/contacto/');
  const form = formulario(page);
  await expect(form).toHaveAttribute('action', '/api/contacto.php');
  await expect(form).toHaveAttribute('method', 'POST');
  await expect(form.locator('input[name="bot-field"]')).not.toBeInViewport();
  // Ley 18.331: antes de enviar, se ve para qué usamos los datos y quién manda los mails
  await expect(form.locator('.formulario__privacidad')).toBeVisible();
  await expect(form.locator('.formulario__privacidad')).toContainText('solo para responderte');
  await expect(form.locator('.formulario__privacidad')).toContainText('Brevo');
});

test('con los campos vacíos muestra un error en cada campo obligatorio', async ({ page }, info) => {
  const envios = await simularServidor(page, 200);
  await page.goto('/contacto/');
  const form = formulario(page);
  await form.getByRole('button', { name: 'Enviar mensaje' }).click();

  await expect(page.getByText('Escribí tu nombre.')).toBeVisible();
  await expect(page.getByText('Escribí tu mail.')).toBeVisible();
  await expect(page.getByText('Contanos qué tarea te gustaría dejar de hacer.')).toBeVisible();
  await expect(form.getByLabel('Nombre')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByLabel('Nombre')).toBeFocused();
  await form.screenshot({ path: `capturas/${info.project.name}-formulario-errores.png` });

  // La empresa es opcional: no muestra error
  await expect(form.getByLabel('Empresa')).not.toHaveAttribute('aria-invalid', 'true');
  expect(envios, 'no debería enviarse nada').toHaveLength(0);
});

test('con un mail inválido no envía y explica cómo escribirlo', async ({ page }) => {
  const envios = await simularServidor(page, 200);
  await page.goto('/contacto/');
  await completar(page, { mail: 'ana@empresa' });
  await formulario(page).getByRole('button', { name: 'Enviar mensaje' }).click();

  await expect(page.getByText('Escribí un mail válido, por ejemplo nombre@empresa.com.')).toBeVisible();
  await expect(formulario(page).getByLabel('Mail')).toBeFocused();
  expect(envios).toHaveLength(0);

  // Al corregirlo, el error desaparece mientras escribe
  await formulario(page).getByLabel('Mail').fill('ana@empresa.com');
  await expect(page.getByText('Escribí un mail válido, por ejemplo nombre@empresa.com.')).toBeHidden();
});

test('si el envío sale bien, muestra "Mensaje enviado." y avisa del mail de confirmación', async ({ page }, info) => {
  const envios = await simularServidor(page, 200);
  await page.goto('/contacto/');
  await completar(page);
  await formulario(page).getByRole('button', { name: 'Enviar mensaje' }).click();

  const exito = page.locator('[data-exito]');
  await expect(exito).toBeVisible();
  await expect(exito).toContainText('Mensaje enviado.');
  await expect(exito).toContainText('Te mandamos un mail de confirmación.');
  await expect(exito).toBeFocused();
  await expect(formulario(page)).toBeHidden();
  await page.waitForTimeout(1500); // que termine la entrada del asterisco
  await exito.screenshot({ path: `capturas/${info.project.name}-formulario-enviado.png` });

  expect(envios).toHaveLength(1);
  expect(envios[0].method()).toBe('POST');
  // Pide la respuesta en JSON (sin JavaScript, el PHP contesta con una página)
  expect(await envios[0].headerValue('accept')).toContain('application/json');
  const datos = new URLSearchParams(envios[0].postData());
  expect(datos.get('nombre')).toBe('Ana');
  expect(datos.get('email')).toBe('nombre@empresa.com');
  expect(datos.get('mensaje')).toBe('Pasar las ventas a una planilla.');
  expect(datos.get('bot-field')).toBe('');
});

test('si el envío falla, avisa y deja el mail como alternativa', async ({ page }) => {
  await simularServidor(page, 502);
  await page.goto('/contacto/');
  await completar(page);
  await formulario(page).getByRole('button', { name: 'Enviar mensaje' }).click();

  const estado = page.locator('[data-estado]');
  await expect(estado).toBeVisible();
  await expect(estado).toContainText('No pudimos enviar el mensaje.');
  await expect(estado.getByRole('link', { name: 'somosnyxum.uy@gmail.com' })).toBeVisible();
  await expect(formulario(page).getByRole('button', { name: 'Enviar mensaje' })).toBeEnabled();
});

test('si el servidor contesta algo que no es del formulario (por ejemplo, sin PHP), avisa el error', async ({ page }) => {
  // En GitHub Pages, o si el PHP no está, el servidor devuelve una página y no { ok: true }
  await page.route('**/api/contacto.php', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><p>hola</p>' }));
  await page.goto('/contacto/');
  await completar(page);
  await formulario(page).getByRole('button', { name: 'Enviar mensaje' }).click();
  await expect(page.locator('[data-estado]')).toBeVisible();
  await expect(page.locator('[data-exito]')).toBeHidden();
});

test('mientras se envía, el botón avisa y el asterisco gira', async ({ page }) => {
  // El "servidor" tarda un poco en responder, para ver el estado intermedio
  await page.route('**/api/contacto.php', async (route) => {
    await new Promise((listo) => setTimeout(listo, 800));
    await route.fulfill({ status: 200, json: { ok: true } });
  });
  await page.goto('/contacto/');
  await completar(page);
  const boton = formulario(page).locator('[type="submit"]');
  await boton.click();

  await expect(boton).toHaveAttribute('aria-busy', 'true');
  await expect(boton).toBeDisabled();
  await expect(boton).toContainText('Enviando…');
  await expect(boton.locator('.formulario__giro')).toBeVisible();
  await expect(page.locator('[data-exito]')).toBeVisible();
});
