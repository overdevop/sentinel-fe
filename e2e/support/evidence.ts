import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { BrowserContext } from '@playwright/test';

const HIDDEN = '[oculto]';
const HEADERS = /("name":"(?:cookie|set-cookie|x-xsrf-token)","value":")(?:[^"\\]|\\.)*/gi;
const COOKIES = /("name":"(?:sentinel_session|XSRF-TOKEN)","value":")(?:[^"\\]|\\.)*/g;

/**
 * Guarda la traza de un navegador sin contraseñas, tokens ni cookies, que Playwright graba en claro.
 *
 * La original solo existe en una carpeta temporal: si la limpieza falla, no queda entre los resultados.
 */
export async function saveCleanTrace(
  context: BrowserContext,
  destination: string,
  known: readonly string[],
): Promise<void> {
  const temporary = mkdtempSync(join(tmpdir(), 'sentinel-traza-'));

  try {
    const cookies = (await context.cookies()).map(({ value }) => value);
    const secrets = [
      ...known,
      ...cookies.flatMap((value) => [value, decodeURIComponent(value)]),
    ].filter((value) => value !== '');
    const original = join(temporary, 'original.zip');
    const directory = join(temporary, 'contenido');
    await context.tracing.stop({ path: original });
    execFileSync('unzip', ['-q', original, '-d', directory]);

    for (const name of readdirSync(directory, { recursive: true, encoding: 'utf8' })) {
      const path = join(directory, name);
      if (!statSync(path).isFile()) continue;
      // latin1 conserva intactos los archivos binarios.
      const content = readFileSync(path, 'latin1');
      let text = content.replace(HEADERS, `$1${HIDDEN}`).replace(COOKIES, `$1${HIDDEN}`);
      for (const secret of secrets) text = text.replaceAll(secret, HIDDEN);
      if (text !== content) writeFileSync(path, text, 'latin1');
    }

    execFileSync('zip', ['-q', '-r', resolve(destination), '.'], { cwd: directory });
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}
