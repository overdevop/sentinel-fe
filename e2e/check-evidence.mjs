// Última comprobación antes de conservar las evidencias: si contienen la contraseña o una cookie, se eliminan.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const directory = join(import.meta.dirname, 'resultados');
const password = process.env.E2E_PASSWORD;
if (!password) throw new Error('Falta E2E_PASSWORD.');

const cookie = /(?:sentinel_session|XSRF-TOKEN)(?:=|","value":")(?!\[oculto\])[A-Za-z0-9%._-]{20}/;
const hasSecret = (content) => content.includes(password) || cookie.test(content);
const unzip = (path) =>
  execFileSync('unzip', ['-p', path], { maxBuffer: 2 ** 30 }).toString('latin1');

const found = readdirSync(directory, { recursive: true, encoding: 'utf8' }).filter((name) => {
  const path = join(directory, name);
  if (!statSync(path).isFile()) return false;
  if (name.endsWith('.zip')) return hasSecret(unzip(path));
  const content = readFileSync(path, 'latin1');
  // El informe incluye sus datos en un zip codificado en base64.
  const embedded = /data:application\/zip;base64,([A-Za-z0-9+/=]+)/.exec(content)?.[1];

  return hasSecret(content) || (!!embedded && hasSecret(readZip(Buffer.from(embedded, 'base64'))));
});

/** unzip no lee desde la entrada estándar: se usa un archivo temporal dentro de los resultados. */
function readZip(buffer) {
  const path = join(directory, 'informe.tmp');
  writeFileSync(path, buffer);
  try {
    return unzip(path);
  } finally {
    rmSync(path);
  }
}

if (found.length > 0) {
  rmSync(directory, { recursive: true });
  console.error(
    `Evidencias eliminadas: contenían una contraseña o una cookie en ${found.join(', ')}.`,
  );
  process.exit(1);
}
console.log('Las evidencias no contienen contraseñas ni cookies.');
