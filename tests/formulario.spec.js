import { test, expect } from '@playwright/test';

const formulario = (page) => page.locator('form[name="contacto"]');

/** Simula la respuesta de Netlify al POST del formulario (el preview local no recibe formularios). */
async function simularNetlify(page, status) {
  const envios = [];
  await page.route('**/', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    envios.push(route.request().postData());
    await route.fulfill({ status, body: '' });
  });
  return envios;
}

async function completar(page, { mail = 'nombre@empresa.com' } = {}) {
  const form = formulario(page);
  await form.getByLabel('Nombre').fill('Ana');
  await form.getByLabel('Mail').fill(mail);
  await form.getByLabel('¿Qué tarea te gustaría dejar de hacer?').fill('Pasar las ventas a una planilla.');
}

test('tiene lo que Netlify Forms necesita y la trampa para bots está oculta', async ({ page }) => {
  await page.goto('/contacto/');
  const form = formulario(page);
  await expect(form).toHaveAttribute('data-netlify', 'true');
  await expect(form).toHaveAttribute('netlify-honeypot', 'bot-field');
  await expect(form.locator('input[name="form-name"]')).toHaveValue('contacto');
  await expect(form.locator('input[name="bot-field"]')).not.toBeInViewport();
  // Ley 18.331: antes de enviar, se ve para qué usamos los datos y quién manda los mails
  await expect(form.locator('.formulario__privacidad')).toBeVisible();
  await expect(form.locator('.formulario__privacidad')).toContainText('solo para responderte');
  await expect(form.locator('.formulario__privacidad')).toContainText('Brevo');
});

test('con los campos vacíos muestra un error en cada campo obligatorio', async ({ page }, info) => {
  const envios = await simularNetlify(page, 200);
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
  const envios = await simularNetlify(page, 200);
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

test('si el envío sale bien, muestra "Mensaje enviado."', async ({ page }, info) => {
  const envios = await simularNetlify(page, 200);
  await page.goto('/contacto/');
  await completar(page);
  await formulario(page).getByRole('button', { name: 'Enviar mensaje' }).click();

  const exito = page.locator('[data-exito]');
  await expect(exito).toBeVisible();
  await expect(exito).toContainText('Mensaje enviado.');
  await expect(exito).toBeFocused();
  await expect(formulario(page)).toBeHidden();
  await page.waitForTimeout(1500); // que termine la entrada del asterisco
  await exito.screenshot({ path: `capturas/${info.project.name}-formulario-enviado.png` });

  expect(envios).toHaveLength(1);
  const datos = new URLSearchParams(envios[0]);
  expect(datos.get('form-name')).toBe('contacto');
  // Netlify usa "email" como "Responder a" del aviso y "subject" como asunto
  expect(datos.get('email')).toBe('nombre@empresa.com');
  expect(datos.get('subject')).toBe('Nuevo mensaje desde la web de Nyxum');
});

test('si el envío falla, avisa y deja el mail como alternativa', async ({ page }) => {
  await simularNetlify(page, 500);
  await page.goto('/contacto/');
  await completar(page);
  await formulario(page).getByRole('button', { name: 'Enviar mensaje' }).click();

  const estado = page.locator('[data-estado]');
  await expect(estado).toBeVisible();
  await expect(estado).toContainText('No pudimos enviar el mensaje.');
  await expect(estado.getByRole('link', { name: 'somosnyxum.uy@gmail.com' })).toBeVisible();
  await expect(formulario(page).getByRole('button', { name: 'Enviar mensaje' })).toBeEnabled();
});

test('mientras se envía, el botón avisa y el asterisco gira', async ({ page }) => {
  // El "servidor" tarda un poco en responder, para ver el estado intermedio
  await page.route('**/', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await new Promise((listo) => setTimeout(listo, 800));
    await route.fulfill({ status: 200, body: '' });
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

test('los ejemplos escriben la primera frase y la sacan, sin tocar lo que escribió la persona', async ({ page }) => {
  await page.goto('/contacto/');
  const form = formulario(page);
  const mensaje = form.locator('#mensaje');
  const planillas = form.getByRole('button', { name: 'Pasar datos a planillas' });
  const mails = form.getByRole('button', { name: 'Contestar mails' });

  await planillas.click();
  await expect(planillas).toHaveAttribute('aria-pressed', 'true');
  await expect(mensaje).toHaveValue('Pasamos datos a mano a una planilla.');
  await mensaje.press('End');
  await mensaje.pressSequentially(' Nos lleva la tarde.');
  await mails.click();
  await expect(mensaje).toHaveValue('Pasamos datos a mano a una planilla. Nos lleva la tarde. Contestamos siempre los mismos mails.');
  await planillas.click();
  await expect(planillas).toHaveAttribute('aria-pressed', 'false');
  await expect(mensaje).toHaveValue('Nos lleva la tarde. Contestamos siempre los mismos mails.');

  // Si el campo estaba marcado como vacío, el ejemplo saca el error
  await mensaje.fill('');
  await form.getByRole('button', { name: 'Enviar mensaje' }).click();
  await expect(mensaje).toHaveAttribute('aria-invalid', 'true');
  await planillas.click();
  await expect(mensaje).toHaveAttribute('aria-invalid', 'false');
});
