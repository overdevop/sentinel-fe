import { backend } from '../support/backend';
import { expect, heading, login, test } from '../support/fixtures';

test('informa que el servicio no está disponible y recupera la sesión al volver', async ({
  open,
}) => {
  const page = await open();
  await login(page, 'ambas');
  await expect(heading(page, 'Inicio')).toBeVisible();

  backend.stopRedis();
  try {
    await page.reload();
    await expect(heading(page, 'SENTINEL no está disponible')).toBeVisible();
  } finally {
    backend.startRedis();
  }

  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(heading(page, 'Inicio')).toBeVisible();
});
