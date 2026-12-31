import {
  test as base,
  expect,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';
import { PASSWORD, backend } from './backend';
import { cleanTrace } from './evidence';

interface Fixtures {
  /** Abre un navegador independiente, con sus propias cookies. */
  open: (options?: BrowserContextOptions) => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  open: async ({ browser }, use, info) => {
    const contexts: BrowserContext[] = [];
    const errors: string[] = [];
    const origins = new Set<string>();
    backend.resetRateLimits();

    await use(async (options) => {
      const context = await browser.newContext(options);
      contexts.push(context);
      await context.tracing.start({ screenshots: true, snapshots: true });
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.protocol.startsWith('http')) origins.add(url.origin);
      });

      return page;
    });

    const failed = info.status !== info.expectedStatus;
    for (const [index, context] of contexts.entries()) {
      if (failed) {
        const path = info.outputPath(`traza-${index + 1}.zip`);
        const cookies = (await context.cookies()).map(({ value }) => value);
        await context.tracing.stop({ path });
        cleanTrace(path, [
          PASSWORD,
          ...cookies.flatMap((value) => [value, decodeURIComponent(value)]),
        ]);
        info.attachments.push({ name: 'trace', path, contentType: 'application/zip' });
      }
      await context.close();
    }

    expect(errors, 'errores de JavaScript').toEqual([]);
    expect([...origins], 'todas las solicitudes van al mismo origen').toEqual([
      process.env['E2E_URL'],
    ]);
  },
});

export const heading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });

/** Completa el formulario de inicio de sesión con una cuenta de los datos ficticios. */
export async function login(page: Page, account: string, password = PASSWORD): Promise<void> {
  if (page.url() === 'about:blank') await page.goto('/');
  await expect(heading(page, 'Iniciar sesión')).toBeVisible();
  await page.getByLabel('Correo electrónico').fill(`${account}@example.com`);
  // fill() dejaría la contraseña en el título del paso, y ese título aparece en el informe.
  await page.getByLabel('Contraseña').evaluate((input: HTMLInputElement, value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
}

export { expect } from '@playwright/test';
