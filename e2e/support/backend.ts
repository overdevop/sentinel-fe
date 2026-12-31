import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync } from 'node:fs';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name}. Ejecuta las pruebas con: npm run e2e`);
  return value;
}

export const PASSWORD = required('E2E_PASSWORD');
const directory = required('E2E_BACKEND_DIR');
const secretsFile = required('E2E_SECRETS_FILE');

/** Secretos conocidos. Se ocultan en las trazas, y publish.mjs comprueba que no estén en ningún resultado. */
export const secrets = new Set([PASSWORD]);

/** Registra un secreto antes de usarlo en una prueba. */
function protect(secret: string): string {
  appendFileSync(secretsFile, `${secret}\n`);
  secrets.add(secret);
  return secret;
}

export const newPassword = () => protect(randomBytes(18).toString('base64url'));

function compose(...args: string[]): string {
  return composeWithInput('', ...args);
}

function composeWithInput(input: string, ...args: string[]): string {
  return execFileSync('docker', ['compose', ...args], {
    input,
    cwd: directory,
    // Nunca el proyecto de desarrollo.
    env: { ...process.env, COMPOSE_PROJECT_NAME: 'sentinel-e2e' },
    encoding: 'utf8',
    stdio: 'pipe',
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

/** Extrae el enlace de una salida que no se debe mostrar. */
function readLink(output: string): string {
  const [link, token] = /http\S+\/activar#token=([\w-]+)/.exec(output) ?? [];
  if (!link || !token) throw new Error('El backend no emitió el enlace.');
  protect(token);
  return link;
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
  /** Crea una cuenta sin contraseña y devuelve su enlace. La ruta para hacerlo se añade en sentinel-be#59. */
  inviteUser: (account: string) =>
    readLink(
      compose(
        ...['exec', '-T', 'api', 'php', 'artisan', 'tinker', '--execute'],
        `use App\\Modules\\Identity\\{Actions\\IssueActivationLink, Contracts\\AuditActor, Models\\User, Models\\Status};
        $user = new User; $user->name = 'Demo Invitación'; $user->email = '${account}@example.com'; $user->status = Status::Active; $user->save();
        echo app(IssueActivationLink::class)($user->id, AuditActor::console())->url;`,
      ),
    ),
  createPlatformAdministrator: (account: string, password: string) =>
    void composeWithInput(
      password,
      ...['exec', '-T', 'api', 'php', 'artisan', 'sentinel:create-platform-admin'],
      ...['--name=Demo Plataforma', `--email=${account}@example.com`, '--password-file=-'],
      '--no-interaction',
    ),
  /** Ejecuta el comando de recuperación y confirma, como lo haría una persona en la consola. */
  recoverPlatformAdministrator: (account: string) =>
    readLink(
      composeWithInput(
        'yes\n',
        ...['exec', '-T', 'api', 'php', 'artisan', 'sentinel:recover-platform-admin'],
        `--email=${account}@example.com`,
      ),
    ),
  stopRedis: () => void compose('stop', 'redis'),
  startRedis: () => void compose('up', '--detach', '--wait', 'redis'),
  /** Los intentos de una prueba no deben agotar el límite de la siguiente. */
  resetRateLimits: () => void compose('exec', '-T', 'api', 'php', 'artisan', 'cache:clear'),
};
