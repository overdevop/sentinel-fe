import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const HIDDEN = '[oculto]';
const HEADERS = /("name":"(?:cookie|set-cookie|x-xsrf-token)","value":")(?:[^"\\]|\\.)*/gi;
const COOKIES = /("name":"(?:sentinel_session|XSRF-TOKEN)","value":")(?:[^"\\]|\\.)*/g;

/** Retira de una traza de Playwright la contraseña y las cookies, que graba en claro. */
export function cleanTrace(file: string, secrets: readonly string[]): void {
  const directory = mkdtempSync(join(tmpdir(), 'sentinel-traza-'));

  try {
    execFileSync('unzip', ['-q', file, '-d', directory]);
    for (const name of readdirSync(directory, { recursive: true, encoding: 'utf8' })) {
      const path = join(directory, name);
      if (!statSync(path).isFile()) continue;
      // latin1 conserva intactos los archivos binarios.
      const original = readFileSync(path, 'latin1');
      let text = original.replace(HEADERS, `$1${HIDDEN}`).replace(COOKIES, `$1${HIDDEN}`);
      for (const secret of secrets) text = text.replaceAll(secret, HIDDEN);
      if (text !== original) writeFileSync(path, text, 'latin1');
    }
    rmSync(file);
    execFileSync('zip', ['-q', '-r', resolve(file), '.'], { cwd: directory });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
