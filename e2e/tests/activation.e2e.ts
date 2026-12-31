import type { Page } from '@playwright/test';
import { backend, newPassword } from '../support/backend';
import { expect, fillSecret, heading, login, openSecretLink, test } from '../support/fixtures';

const FORM = 'Definir contraseña';
const INVALID = 'El enlace no es válido o venció';
const NONE = 'No perteneces a ninguna organización';
const status = (page: Page) => page.getByRole('status');

/** Completa el formulario solo con el teclado. */
async function definePassword(page: Page, password: string): Promise<void> {
  await expect(heading(page, FORM)).toBeVisible();
  await page.getByLabel('Contraseña nueva').focus();
  await fillSecret(page.getByLabel('Contraseña nueva'), password);
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Repite la contraseña')).toBeFocused();
  await fillSecret(page.getByLabel('Repite la contraseña'), password);
  await page.keyboard.press('Enter');
}

/** Se compara sin mostrar la dirección: si el token siguiera ahí, el mensaje del fallo lo incluiría. */
const addressIsClean = (page: Page) =>
  page.evaluate(() => location.pathname === '/activar' && location.hash === '');

test('activa una cuenta con un enlace que sirve una sola vez', async ({ open }) => {
  const link = backend.inviteUser('invitacion.uno');
  const token = link.split('token=')[1] ?? '';
  const password = newPassword();
  const page = await open();
  const exposed: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes(token)) exposed.push('consola');
  });
  page.on('request', (request) => {
    const sent = [request.url(), ...Object.values(request.headers())];
    if (sent.some((value) => value.includes(token))) exposed.push('dirección o encabezado');
  });

  await openSecretLink(page, link);
  await expect(heading(page, FORM)).toBeVisible();
  expect(await addressIsClean(page)).toBe(true);

  // Un error de la contraseña no gasta el enlace.
  await definePassword(page, 'corta');
  await expect(page.getByLabel('Contraseña nueva')).toHaveAccessibleDescription(
    /debe tener entre 15 y 128 caracteres/,
  );

  await definePassword(page, password);
  await expect(heading(page, 'Iniciar sesión')).toBeVisible();
  await expect(status(page)).toHaveText('Definiste tu contraseña. Inicia sesión para continuar.');
  const stored = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state]),
  );
  expect(stored.includes(token)).toBe(false);

  await login(page, 'invitacion.uno', password);
  await expect(heading(page, NONE)).toBeVisible();

  // Volver atrás no recupera el enlace.
  await page.goBack();
  expect(await page.evaluate((value) => location.href.includes(value), token)).toBe(false);
  expect(exposed).toEqual([]);

  const other = await open();
  await openSecretLink(other, link);
  await definePassword(other, newPassword());
  await expect(heading(other, INVALID)).toBeFocused();
  const used = await other.getByRole('main').innerText();

  // Con la página ya abierta, un enlace inexistente se explica igual y también se retira de la dirección.
  await openSecretLink(other, link.replace(token, 'no-existe'));
  await expect(heading(other, FORM)).toBeVisible();
  expect(await addressIsClean(other)).toBe(true);
  await definePassword(other, newPassword());
  await expect(heading(other, INVALID)).toBeVisible();
  expect(await other.getByRole('main').innerText()).toBe(used);
});

test('recupera al administrador de plataforma y termina sus sesiones', async ({ open }) => {
  const previous = newPassword();
  const password = newPassword();
  backend.createPlatformAdministrator('plataforma', previous);
  const before = await open();
  await login(before, 'plataforma', previous);
  await expect(heading(before, NONE)).toBeVisible();

  const link = backend.recoverPlatformAdministrator('plataforma');
  await before.reload();
  await expect(heading(before, 'Iniciar sesión')).toBeVisible();

  const page = await open();
  await openSecretLink(page, link);
  await definePassword(page, password);
  await expect(heading(page, 'Iniciar sesión')).toBeVisible();

  await login(page, 'plataforma', previous);
  await expect(page.getByRole('alert')).toHaveText('El correo o la contraseña no son correctos.');
  await login(page, 'plataforma', password);
  await expect(page.getByText('Demo Plataforma')).toBeVisible();
});

test('define la contraseña aunque haya otra sesión abierta', async ({ open }) => {
  const password = newPassword();
  const page = await open({ viewport: { width: 390, height: 844 } });
  await login(page, 'ambas');
  await expect(heading(page, 'Inicio')).toBeVisible();

  await openSecretLink(page, backend.inviteUser('invitacion.dos'));
  await definePassword(page, password);
  await expect(heading(page, 'Contraseña definida')).toBeVisible();
  await expect(page.getByRole('main')).toContainText('Demo Ambas');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('button', { name: 'Cerrar esa sesión' }).click();
  await login(page, 'invitacion.dos', password);
  await expect(page.getByText('Demo Invitación')).toBeVisible();
});
