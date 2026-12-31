import {
  test as base,
  expect,
  type BrowserContext,
  type BrowserContextOptions,
  type Locator,
  type Page,
} from '@playwright/test';
import { PASSWORD, backend, secrets } from './backend';
import { saveCleanTrace } from './evidence';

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
      // Angular captura sus errores y los escribe en la consola. Las respuestas HTTP con error son parte de las pruebas.
      page.on('console', (message) => {
        const isResponse = message.text().startsWith('Failed to load resource');
        if (message.type() === 'error' && !isResponse) errors.push(message.text());
      });
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.protocol.startsWith('http')) origins.add(url.origin);
      });

      return page;
    });

    const problems = [
      ...errors.map((message) => `Error de JavaScript: ${message}`),
      ...[...origins]
        .filter((origin) => origin !== process.env['E2E_URL'])
        .map((origin) => `Solicitud a otro origen: ${origin}`),
    ];
    const failed = info.status !== info.expectedStatus || problems.length > 0;
    for (const [index, context] of contexts.entries()) {
      if (failed) {
        const name = info.outputPath(`traza-${index + 1}`);
        // La captura automática no incluye los fallos que se detectan aquí.
        for (const [number, page] of context.pages().entries()) {
          const path = `${name}-pagina-${number + 1}.png`;
          await page.screenshot({ path });
          info.attachments.push({ name: 'screenshot', path, contentType: 'image/png' });
        }
        const path = `${name}.zip`;
        await saveCleanTrace(context, path, [...secrets]);
        info.attachments.push({ name: 'trace', path, contentType: 'application/zip' });
      }
      await context.close();
    }

    expect(problems).toEqual([]);
  },
});

export const heading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });

/** Escribe una contraseña. fill() la dejaría en el título del paso, y ese título aparece en el informe. */
export async function fillSecret(field: Locator, secret: string): Promise<void> {
  await field.evaluate((input: HTMLInputElement, value) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, secret);
}

/** Abre un enlace con un token, como al pegarlo en la barra de direcciones. goto() lo dejaría en el informe. */
export async function openSecretLink(page: Page, link: string): Promise<void> {
  await page.evaluate((url) => {
    location.href = url;
  }, link);
}

/** Completa el formulario de inicio de sesión con una cuenta de los datos ficticios. */
export async function login(page: Page, account: string, password = PASSWORD): Promise<void> {
  if (page.url() === 'about:blank') await page.goto('/');
  await expect(heading(page, 'Iniciar sesión')).toBeVisible();
  await page.getByLabel('Correo electrónico').fill(`${account}@example.com`);
  await fillSecret(page.getByLabel('Contraseña'), password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
}

export { expect } from '@playwright/test';
