import { PASSWORD, backend } from '../support/backend';
import { expect, heading, login, test } from '../support/fixtures';

const INVALID = 'El correo o la contraseña no son correctos.';

test('vuelve a la ruta solicitada después de iniciar sesión', async ({ open }) => {
  const page = await open();
  await page.goto('/una/ruta?x=1');
  await login(page, 'ambas');

  await expect(heading(page, 'Página no encontrada')).toBeVisible();
  await expect(page).toHaveURL('/una/ruta?x=1');
});

test('muestra el mismo error exista o no la cuenta', async ({ open }) => {
  const page = await open();
  const error = page.getByRole('alert');

  for (const [account, password] of [
    ['ambas', 'incorrecta'],
    ['no.existe', 'incorrecta'],
    ['usuario.inactivo', PASSWORD],
  ] as const) {
    await page.goto('/');
    await login(page, account, password);
    await expect(error).toHaveText(INVALID);
    await expect(heading(page, 'Iniciar sesión')).toBeVisible();
  }
});

test('protege la sesión y no guarda datos sensibles en el navegador', async ({ open }) => {
  const page = await open();
  await login(page, 'ambas');
  await expect(heading(page, 'Inicio')).toBeVisible();
  await expect(page.getByText('Demo Ambas')).toBeVisible();

  const cookies = await page.context().cookies();
  const { httpOnly, sameSite } = cookies.find(({ name }) => name === 'sentinel_session') ?? {};
  expect({ httpOnly, sameSite }).toEqual({ httpOnly: true, sameSite: 'Lax' });

  const response = await page.request.get('/api/v1/me', {
    headers: { Accept: 'application/json', Referer: page.url() },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(/password|token|\$argon/i.test(await response.text())).toBe(false);

  expect(
    await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)]),
  ).toEqual([[], ['sentinel.organization']]);
});

test('cierra la sesión en el navegador y en el servidor', async ({ open }) => {
  const page = await open();
  await login(page, 'ambas');
  await expect(heading(page, 'Inicio')).toBeVisible();
  const before = await page.context().cookies();

  // Aunque falte el token CSRF, la aplicación obtiene otro.
  await page.context().clearCookies({ name: 'XSRF-TOKEN' });
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(heading(page, 'Iniciar sesión')).toBeVisible();

  await page.goBack();
  await expect(page.getByText('Demo Ambas')).toBeHidden();

  // Quien hubiera copiado la cookie tampoco puede usarla.
  const other = await open();
  await other.context().addCookies(before);
  await other.goto('/');
  await expect(heading(other, 'Iniciar sesión')).toBeVisible();
});

test('avisa que la sesión venció', async ({ open }) => {
  const page = await open();
  await login(page, 'membresia.inactiva');
  await expect(heading(page, 'No perteneces a ninguna organización')).toBeVisible();
  await page.context().clearCookies({ name: 'sentinel_session' });
  await page.getByRole('button', { name: 'Volver a comprobar' }).click();

  await expect(heading(page, 'Iniciar sesión')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText(/Tu sesión venció/);
});

test('desactivar a una persona retira su acceso, y reactivarla no recupera la sesión', async ({
  open,
}) => {
  const page = await open();
  await login(page, 'liderazgo.norte');
  await expect(heading(page, 'Inicio')).toBeVisible();

  backend.setUser('liderazgo.norte', 'Inactive');
  await page.reload();
  await expect(heading(page, 'Iniciar sesión')).toBeVisible();

  backend.setUser('liderazgo.norte', 'Active');
  await page.reload();
  await expect(heading(page, 'Iniciar sesión')).toBeVisible();

  await login(page, 'liderazgo.norte');
  await expect(heading(page, 'Inicio')).toBeVisible();
});

test('limita los intentos de inicio de sesión', async ({ open }) => {
  const page = await open();

  for (let attempt = 1; attempt <= 5; attempt++) {
    await page.goto('/');
    await login(page, 'nadie', 'incorrecta');
    await expect(page.getByRole('alert')).toHaveText(INVALID);
  }

  await login(page, 'nadie', 'incorrecta');
  await expect(page.getByRole('alert')).toHaveText(/Demasiados intentos/);
});
