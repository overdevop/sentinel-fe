import { execFileSync } from 'node:child_process';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name}. Ejecuta las pruebas con: npm run e2e`);
  return value;
}

export const PASSWORD = required('E2E_PASSWORD');
const directory = required('E2E_BACKEND_DIR');

function compose(...args: string[]): string {
  return execFileSync('docker', ['compose', ...args], {
    cwd: directory,
    // Nunca el proyecto de desarrollo.
    env: { ...process.env, COMPOSE_PROJECT_NAME: 'sentinel-e2e' },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** Cambia un dato en el servidor, como lo haría otra persona mientras la sesión está abierta. */
function run(code: string): void {
  const models = 'use App\\Modules\\Identity\\Models\\{User, Status, Membership};';
  const output = compose(
    ...['exec', '-T', 'api', 'php', 'artisan', 'tinker', '--execute'],
    `${models} ${code} echo 'listo';`,
  );
  if (!output.includes('listo')) throw new Error(`No se pudo cambiar el dato: ${output}`);
}

type Status = 'Active' | 'Inactive';
const find = (account: string) =>
  `$user = User::query()->where('email', '${account}@example.com')->sole();`;

export const backend = {
  setUser: (account: string, status: Status) =>
    run(`${find(account)} $user->status = Status::${status}; $user->save();`),
  setMembership: (account: string, status: Status) =>
    run(
      `${find(account)} $item = Membership::query()->whereBelongsTo($user)->sole(); $item->status = Status::${status}; $item->save();`,
    ),
  setOrganization: (account: string, status: Status) =>
    run(
      `${find(account)} $item = Membership::query()->whereBelongsTo($user)->sole()->organization; $item->status = Status::${status}; $item->save();`,
    ),
  stopRedis: () => void compose('stop', 'redis'),
  startRedis: () => void compose('up', '--detach', '--wait', 'redis'),
  /** Los intentos de una prueba no deben agotar el límite de la siguiente. */
  resetRateLimits: () => void compose('exec', '-T', 'api', 'php', 'artisan', 'cache:clear'),
};
