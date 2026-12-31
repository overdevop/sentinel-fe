import type { Page } from '@playwright/test';
import { backend } from '../support/backend';
import { expect, heading, login, test } from '../support/fixtures';

const NORTH = 'Organización Demo Norte';
const SOUTH = 'Organización Demo Sur';
const NONE = 'No perteneces a ninguna organización';
const KEY = 'sentinel.organization';

const selector = (page: Page) => page.getByRole('combobox', { name: 'Organización' });

test('muestra solo las organizaciones propias y cambia sin restos de la anterior', async ({
  open,
}) => {
  const page = await open();
  await login(page, 'ambas');
  await expect(selector(page).getByRole('option')).toHaveText([NORTH, SOUTH]);
  await expect(page.getByRole('main')).toContainText(NORTH);

  // Solo con el teclado.
  await selector(page).focus();
  await selector(page).selectOption({ label: SOUTH });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toContainText(SOUTH);
  await expect(page.getByRole('main')).not.toContainText(NORTH);

  await page.reload();
  await expect(page.getByRole('main')).toContainText(SOUTH);
});

test('descarta una selección guardada que no es válida', async ({ open }) => {
  const page = await open();
  await login(page, 'ambas');
  await expect(heading(page, 'Inicio')).toBeVisible();

  const invalid = '01jex0rgzzzzzzzzzzzzzzzzzz';
  await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [
    KEY,
    invalid,
  ] as const);
  await page.reload();

  await expect(page.getByRole('main')).toContainText(NORTH);
  expect(await page.evaluate((key) => sessionStorage.getItem(key), KEY)).not.toBe(invalid);
});

test('explica la situación a quien no tiene una membresía activa', async ({ open }) => {
  const page = await open();
  await login(page, 'membresia.inactiva');
  await expect(heading(page, NONE)).toBeVisible();
});

test('desactivar una membresía retira el acceso con la sesión abierta', async ({ open }) => {
  // En una pantalla de teléfono, para comprobar también que el contenido no la desborda.
  const page = await open({ viewport: { width: 390, height: 844 } });
  await login(page, 'desarrollo.norte');
  await expect(heading(page, 'Inicio')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  backend.setMembership('desarrollo.norte', 'Inactive');
  await page.reload();
  await expect(heading(page, NONE)).toBeVisible();
  backend.setMembership('desarrollo.norte', 'Active');
});

test('desactivar una organización retira el acceso con la sesión abierta', async ({ open }) => {
  const page = await open();
  await login(page, 'desarrollo.sur');
  await expect(heading(page, 'Inicio')).toBeVisible();

  backend.setOrganization('desarrollo.sur', 'Inactive');
  try {
    await page.reload();
    await expect(heading(page, NONE)).toBeVisible();
  } finally {
    backend.setOrganization('desarrollo.sur', 'Active');
  }
});
