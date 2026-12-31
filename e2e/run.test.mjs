// Comprueba que run.sh solo conserva y muestra resultados revisados. No usa Docker: lo sustituye, igual que a Playwright.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const DB_PASSWORD = 'secreto-ficticio-de-la-base';
const PASSWORD = 'secreto-ficticio-de-las-cuentas';
const COOKIE = 'sentinel_session=eyJpdiI6ImZpY3RpY2lvIiwidmFsdWUi';
const TOKEN = 'token-ficticio-de-un-enlace-0123456789abcde';
const root = mkdtempSync(join(tmpdir(), 'sentinel-e2e-'));
const git = (cwd, ...args) =>
  execFileSync(
    'git',
    ['-c', 'user.name=prueba', '-c', 'user.email=prueba@example.com', '-C', cwd, ...args],
    { stdio: 'pipe' },
  );
const script = (path, body) => {
  writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(path, 0o755);
};

before(() => {
  const backend = join(root, 'backend');
  mkdirSync(join(backend, 'bin'), { recursive: true });
  writeFileSync(join(backend, '.env.example'), '');
  writeFileSync(join(backend, 'compose.yaml'), '');
  script(
    join(backend, 'bin', 'setup'),
    `[ -n "$SIN_ENV" ] || echo DB_PASSWORD=${DB_PASSWORD} >.env\neval "$AL_INSTALAR"`,
  );
  git(root, 'init', '--quiet', backend);
  git(backend, 'add', '.');
  git(backend, 'commit', '--quiet', '-m', 'prueba');

  const bin = join(root, 'bin');
  mkdirSync(bin);
  script(
    join(bin, 'docker'),
    `case "$*" in *db:seed*) echo "Contraseña de esta ejecución: ${PASSWORD}";; *logs*) echo "$REGISTROS";; esac`,
  );
  // Playwright deja sus resultados en la carpeta bruta.
  script(
    join(bin, 'npx'),
    'mkdir -p "$E2E_RAW_DIR/evidencias/x"; cd "$E2E_RAW_DIR/evidencias/x"; eval "$AL_PROBAR"',
  );
});
after(() => rmSync(root, { recursive: true, force: true }));

/** Ejecuta run.sh en una copia y devuelve lo que sería público. */
async function run(environment, { interruptAfter } = {}) {
  const directory = mkdtempSync(join(root, 'copia-'));
  cpSync(join(import.meta.dirname), join(directory, 'e2e'), {
    recursive: true,
    filter: (path) => !/\.entorno|resultados/.test(path),
  });
  git(root, 'init', '--quiet', directory);
  git(directory, 'add', '.');
  git(directory, 'commit', '--quiet', '-m', 'prueba');
  // Los resultados de una ejecución anterior no deben confundirse con los nuevos.
  mkdirSync(join(directory, 'e2e', 'resultados'));
  writeFileSync(join(directory, 'e2e', 'resultados', 'anterior.log'), 'anterior');
  const output = join(directory, 'salida');
  writeFileSync(output, '');

  const child = spawn('bash', ['e2e/run.sh'], {
    cwd: directory,
    env: {
      ...process.env,
      PATH: `${join(root, 'bin')}:${process.env.PATH}`,
      SENTINEL_BE_SOURCE: join(root, 'backend'),
      GITHUB_OUTPUT: output,
      ...environment,
    },
  });
  let shown = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (shown += data));
  if (interruptAfter) {
    while (!shown.includes(interruptAfter)) await new Promise((next) => setTimeout(next, 20));
    child.kill('SIGTERM');
  }
  const status = await new Promise((next) => child.on('close', next));

  const results = join(directory, 'e2e', 'resultados');
  assert.equal(existsSync(join(directory, 'e2e', '.entorno')), false, 'quedan resultados brutos');
  return {
    status,
    shown,
    verified: readFileSync(output, 'utf8').includes('evidencias=verificadas'),
    files: existsSync(results) ? readdirSync(results, { recursive: true }) : null,
  };
}

/** No se conserva, no se muestra y no se autoriza la subida. */
function assertNothingPublished({ status, shown, verified, files }) {
  assert.notEqual(status, 0);
  assert.equal(verified, false);
  assert.equal(files, null);
  for (const secret of [DB_PASSWORD, PASSWORD, COOKIE, 'sin-revisar']) {
    assert.equal(shown.includes(secret), false, `se muestra ${secret}`);
  }
}

test('una ejecución correcta conserva sus resultados', async () => {
  const result = await run({ AL_PROBAR: 'echo 13 passed' });
  assert.equal(result.status, 0, result.shown);
  assert.equal(result.verified, true);
  assert.ok(result.files.includes('pruebas.log') && !result.files.includes('anterior.log'));
  assert.match(result.shown, /13 passed/);
});

test('un fallo normal conserva las evidencias revisadas', async () => {
  const result = await run({
    AL_PROBAR:
      'echo "cookie: [oculto]" >red.txt; zip -q traza-1.zip red.txt; echo 1 failed; exit 1',
    REGISTROS: 'GET /api/v1/me 401',
  });
  assert.equal(result.status, 1);
  assert.equal(result.verified, true);
  assert.ok(result.files.includes(join('evidencias', 'x', 'traza-1.zip')));
  assert.ok(result.files.includes('servicios.log'));
  assert.match(result.shown, /1 failed/);
});

test('un fallo al instalar muestra su registro si no contiene secretos', async () => {
  const result = await run({ AL_INSTALAR: 'echo no hay espacio en disco; exit 1' });
  assert.equal(result.status, 1);
  assert.equal(result.verified, true);
  assert.match(result.shown, /no hay espacio en disco/);
});

const compressed = 'zip -q traza-1.zip red.txt; rm red.txt; exit 1';
const unpublished = {
  'un fallo al instalar que muestra un secreto': {
    AL_INSTALAR: `echo sin-revisar ${DB_PASSWORD}; exit 1`,
  },
  'un fallo al instalar antes de conocer los secretos': {
    SIN_ENV: '1',
    AL_INSTALAR: 'echo sin-revisar; exit 1',
  },
  'una traza con una cookie': { AL_PROBAR: `echo "sin-revisar ${COOKIE}" >red.txt; ${compressed}` },
  'una traza con la contraseña': {
    AL_PROBAR: `echo sin-revisar ${PASSWORD} >red.txt; ${compressed}`,
  },
  'una traza con una contraseña creada por una prueba': {
    AL_PROBAR: `echo creado-en-la-prueba >>"$E2E_SECRETS_FILE"; echo sin-revisar creado-en-la-prueba >red.txt; ${compressed}`,
  },
  'una traza con el token de un enlace en su dirección': {
    AL_PROBAR: `echo "sin-revisar /activar#token=${TOKEN}" >red.txt; ${compressed}`,
  },
  'una traza con el token de un enlace en una solicitud': {
    AL_PROBAR: `echo 'sin-revisar {\\"token\\":\\"${TOKEN}\\"}' >red.txt; ${compressed}`,
  },
  'un registro de secretos que ya no existe': {
    AL_PROBAR: 'rm "$E2E_SECRETS_FILE"; echo sin-revisar; exit 1',
  },
  'un zip dentro de otro': {
    AL_PROBAR: `echo ${PASSWORD} >red.txt; zip -q a.zip red.txt; zip -q b.zip a.zip; rm red.txt a.zip; echo sin-revisar; exit 1`,
  },
  'una traza dañada, que no se puede revisar': {
    AL_PROBAR: 'echo sin-revisar >traza-1.zip; echo sin-revisar; exit 1',
  },
  'un enlace a otro archivo': { AL_PROBAR: 'ln -s /etc/hosts enlace; echo sin-revisar; exit 1' },
  'un informe que no se reconoce': {
    AL_PROBAR: 'mkdir ../../informe; echo sin-revisar >../../informe/index.html; exit 1',
  },
  'un informe con la contraseña en sus datos': {
    AL_PROBAR: `echo ${PASSWORD} >red.txt; zip -q datos.zip red.txt; mkdir ../../informe; echo "data:application/zip;base64,$(base64 <datos.zip | tr -d '\\n')" >../../informe/index.html; rm datos.zip red.txt; exit 1`,
  },
  'un secreto en los registros del backend': {
    AL_PROBAR: 'echo sin-revisar; exit 1',
    REGISTROS: `DB_PASSWORD=${DB_PASSWORD}`,
  },
  'un secreto en una ejecución correcta': { AL_PROBAR: `echo sin-revisar ${PASSWORD}` },
};

for (const [name, environment] of Object.entries(unpublished)) {
  test(`no publica nada: ${name}`, async () => assertNothingPublished(await run(environment)));
}

test('no publica nada si la revisión no se puede ejecutar', async () => {
  const bin = mkdtempSync(join(root, 'bin-'));
  script(join(bin, 'node'), 'exit 127');
  const result = await run({
    PATH: `${bin}:${join(root, 'bin')}:${process.env.PATH}`,
    AL_PROBAR: 'echo sin-revisar; exit 1',
  });
  assertNothingPublished(result);
});

test('una interrupción no publica nada sin revisar', async () => {
  const result = await run(
    { AL_PROBAR: `echo sin-revisar ${PASSWORD}; sleep 2` },
    { interruptAfter: 'El detalle se muestra' },
  );
  assertNothingPublished(result);
});

test('el workflow solo sube resultados revisados, y nada más', () => {
  const workflow = readFileSync(
    join(import.meta.dirname, '..', '.github', 'workflows', 'e2e.yml'),
    'utf8',
  );
  const uploads = workflow.split(/\n {6}- /).filter((step) => step.includes('upload-artifact'));
  assert.equal(uploads.length, 1);
  assert.match(
    uploads[0],
    /if: \$\{\{ failure\(\) && steps\.e2e\.outputs\.evidencias == 'verificadas' \}\}/,
  );
  assert.match(uploads[0], /\n {10}path: sentinel-fe\/e2e\/resultados\n/);
});
