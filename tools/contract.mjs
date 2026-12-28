// Copia el contrato de sentinel-be y genera sus tipos. Uso en contract/README.md.
import { createClient } from '@hey-api/openapi-ts';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const REPOSITORY = 'overdevop/sentinel-be';
const CONTRACT = 'contract';
const OUTPUT = 'src/app/core/api/generated';

async function sync(commit) {
  if (!/^[0-9a-f]{40}$/.test(commit ?? '')) {
    throw new Error('Indica el commit completo de sentinel-be (40 caracteres).');
  }

  const download = async (path) => {
    const url = `https://raw.githubusercontent.com/${REPOSITORY}/${commit}/docs/${path}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} al descargar ${url}`);
    return response.text();
  };

  const openapi = await download('openapi.yaml');
  const names = [...new Set(openapi.match(/fixtures\/[a-z0-9-]+\.json/g))].sort();
  const files = await Promise.all(names.map(async (name) => [name, await download(name)]));

  // Se escribe solo cuando todas las descargas terminaron bien.
  await rm(CONTRACT + '/fixtures', { recursive: true, force: true });
  for (const [name, content] of [['openapi.yaml', openapi], ...files, ['COMMIT', commit + '\n']]) {
    await mkdir(dirname(join(CONTRACT, name)), { recursive: true });
    await writeFile(join(CONTRACT, name), content);
  }
}

async function generate(output) {
  // El archivo usa sintaxis JSON, que es YAML válido. Los ejemplos se omiten: no son tipos.
  const openapi = JSON.parse(
    await readFile(join(CONTRACT, 'openapi.yaml'), 'utf8'),
    (key, value) => (key === 'examples' ? undefined : value),
  );
  await createClient({
    input: openapi,
    output: { path: output, clean: true, entryFile: false },
    plugins: ['@hey-api/typescript'],
    logs: { level: 'error' },
  });
}

async function check() {
  const directory = await mkdtemp(join(tmpdir(), 'sentinel-contract-'));
  try {
    await generate(directory);
    const read = (path) => readFile(join(path, 'types.gen.ts'), 'utf8');
    if ((await read(directory)) !== (await read(OUTPUT))) {
      throw new Error('Los tipos no corresponden al contrato. Ejecuta: npm run contract:generate');
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const [command, argument] = process.argv.slice(2);

try {
  if (command === 'sync') {
    await sync(argument);
    await generate(OUTPUT);
  } else if (command === 'generate') {
    await generate(OUTPUT);
  } else if (command === 'check') {
    await check();
  } else {
    throw new Error('Comandos: sync <commit>, generate, check');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
