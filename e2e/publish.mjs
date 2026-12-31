// Única vía para conservar los resultados de una ejecución: node publish.mjs <brutos> <publicables>
//
// Revisa todos los archivos y, solo si ninguno contiene un secreto, los mueve a la carpeta publicable. Ante cualquier
// duda (un secreto, un archivo que no se puede leer, un secreto que falta para comparar) no se conserva nada.
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PATTERNS = [
  /(?:sentinel_session|XSRF-TOKEN)(?:=|","value":")(?!\[oculto\])[A-Za-z0-9%._-]{20}/,
  /"name":"(?:cookie|set-cookie|x-xsrf-token)","value":"(?!\[oculto\]|")/i,
  // Token de un enlace, en la dirección o en el cuerpo de una solicitud.
  /token(?:=|\\*"\s*:\s*\\*")[\w-]{43}/,
];

const [raw, destination] = process.argv.slice(2);
if (!raw || !destination) throw new Error('Uso: node publish.mjs <brutos> <publicables>');

/** Valores que no deben aparecer. Falla si no se conocen: sin ellos no se puede revisar. */
function knownSecrets() {
  const variables = readFileSync(process.env.E2E_BACKEND_ENV ?? '', 'utf8').split('\n');
  const values = new Map(
    variables
      .map((line) => /^(\w*(?:PASSWORD|KEY|SECRET|TOKEN))=(.+)$/.exec(line))
      .filter((match) => match !== null)
      .map(([, name, value]) => [name, value.trim().replace(/^(["'])(.*)\1$/, '$2')]),
  );
  if (!values.get('DB_PASSWORD')) throw new Error('No se conoce la contraseña de la base.');
  if (!process.env.E2E_PASSWORD && existsSync(join(raw, 'pruebas.log'))) {
    throw new Error('No se conoce la contraseña de las cuentas ficticias.');
  }

  // Si el archivo no existe, falla: las pruebas pudieron crear secretos que no se conocen.
  const created = readFileSync(process.env.E2E_SECRETS_FILE ?? '', 'utf8').split('\n');

  return [
    ...values.values(),
    ...created,
    process.env.E2E_PASSWORD,
    process.env.E2E_MIGRATIONS_PASSWORD,
  ]
    .filter((value) => value && value !== 'null')
    .map((value) => value.replace(/^base64:/, ''))
    .flatMap((value) => [value, encodeURIComponent(value)]);
}

/** `parent` es el archivo que los contiene, para indicar dónde está un problema. */
function assertClean(directory, secrets, parent = '') {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    const stat = lstatSync(path);
    const label = join(parent, name);
    if (stat.isDirectory()) assertClean(path, secrets, label);
    // Un enlace podría llevar a un archivo que no se revisó.
    else if (stat.isFile()) assertCleanFile(path, secrets, label);
    else throw new Error(`No es un archivo normal: ${label}`);
  }
}

function assertCleanFile(path, secrets, label) {
  // latin1 permite buscar también en archivos binarios.
  const content = readFileSync(path, 'latin1');
  if (
    secrets.some((secret) => content.includes(secret)) ||
    PATTERNS.some((pattern) => pattern.test(content))
  ) {
    // Sin indicar cuál: este mensaje es público.
    throw new Error(`Contiene un secreto: ${label}`);
  }
  if (content.startsWith('PK') || path.endsWith('.zip')) assertCleanZip(path, secrets, label);
  if (!path.endsWith('.html')) return;

  // El informe incluye sus datos en un zip codificado en base64.
  const embedded = [...content.matchAll(/data:application\/zip;base64,([A-Za-z0-9+/=]+)/g)];
  if (path === join(raw, 'informe', 'index.html') && embedded.length === 0) {
    throw new Error('No se reconocen los datos del informe.');
  }
  for (const [, data] of embedded) {
    withTemporaryDirectory((directory) => {
      const zip = join(directory, 'datos.zip');
      writeFileSync(zip, Buffer.from(data, 'base64'));
      assertCleanZip(zip, secrets, label);
    });
  }
}

function assertCleanZip(path, secrets, label) {
  withTemporaryDirectory((directory) => {
    execFileSync('unzip', ['-q', '-o', path, '-d', directory], { stdio: 'pipe' });
    assertClean(directory, secrets, label);
  });
}

function withTemporaryDirectory(action) {
  const directory = mkdtempSync(join(tmpdir(), 'sentinel-revision-'));
  try {
    action(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

try {
  rmSync(destination, { recursive: true, force: true });
  assertClean(raw, knownSecrets());
  renameSync(raw, destination);
} catch (error) {
  rmSync(raw, { recursive: true, force: true });
  // El error de otra herramienta podría repetir contenido sin revisar.
  const reason =
    error instanceof Error && !('code' in error) && !('status' in error)
      ? error.message
      : 'No se pudieron leer todos los archivos.';
  console.error(`No se conserva ningún resultado. ${reason}`);
  process.exit(1);
}
