#!/usr/bin/env bash
# Instala SENTINEL en un entorno desechable y ejecuta las pruebas E2E con Chromium. Uso: npm run e2e
#
# No toca el entorno de desarrollo: usa otros proyectos de Docker, otro puerto y otras imágenes, y los elimina
# al terminar. Variables opcionales:
#   SENTINEL_BE_SOURCE  repositorio o carpeta del backend. Se clona: los cambios sin confirmar no se incluyen
#   SENTINEL_BE_REF     rama o commit del backend. De forma predeterminada, main o el commit de la carpeta
#   E2E_PORT            puerto local. De forma predeterminada, 18080
# Los argumentos se pasan a Playwright.
set -euo pipefail
cd "$(dirname "$0")/.."

source="${SENTINEL_BE_SOURCE:-https://github.com/overdevop/sentinel-be.git}"
port="${E2E_PORT:-18080}"
frontend="$PWD"
work="$frontend/e2e/.entorno"
backend="$work/sentinel-be"
# Resultados sin revisar. Solo publish.mjs los pasa a la carpeta publicable; si no llega a hacerlo, esa carpeta no existe.
raw="$work/brutos"
results="$frontend/e2e/resultados"
# Contraseñas y tokens que crean las pruebas. publish.mjs los busca en los resultados.
secrets="$work/secretos"

backend_compose() { (cd "$backend" && COMPOSE_PROJECT_NAME=sentinel-e2e docker compose "$@"); }
frontend_compose() {
  COMPOSE_PROJECT_NAME=sentinel-fe-e2e SENTINEL_WEB_NETWORK=sentinel-e2e_web APP_UID="$(id -u)" \
    docker compose -f compose.yaml -f e2e/compose.yaml "$@"
}
# Solo elimina los proyectos y las carpetas de estas pruebas.
clean() {
  frontend_compose down --volumes --remove-orphans >/dev/null 2>&1 || true
  if [ -f "$backend/compose.yaml" ]; then backend_compose down --volumes --remove-orphans >/dev/null 2>&1 || true; fi
  rm -rf "$work"
}
step() { echo; echo "== $1"; }
output() { if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "$1" >>"$GITHUB_OUTPUT"; fi; }

# Se ejecuta siempre al terminar, también por un fallo o una interrupción. En CI todo lo que se muestra es público, así
# que los registros solo se muestran después de revisarlos.
log=''
finish() {
  local status=$?
  trap - EXIT
  set +e
  if [ -f "$backend/.env" ] && [ "$status" != 0 ]; then
    backend_compose logs --no-color --tail 300 api worker proxy >"$raw/servicios.log" 2>&1
  fi
  # Existe desde que las migraciones tienen su propia cuenta (sentinel-be#97).
  E2E_MIGRATIONS_PASSWORD="$(backend_compose exec -T db cat /run/sentinel-migrations/password 2>/dev/null)"
  export E2E_MIGRATIONS_PASSWORD E2E_BACKEND_ENV="$backend/.env" E2E_SECRETS_FILE="$secrets"
  if node e2e/publish.mjs "$raw" "$results"; then
    output 'evidencias=verificadas'
    if [ -n "$log" ]; then cat "$results/$log"; fi
    echo 'Resultados revisados: e2e/resultados'
  else
    status=1
  fi
  clean
  exit "$status"
}

clean
rm -rf "$results"
mkdir -p "$raw"
(umask 077 && : >"$secrets")
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

step 'Versiones'
git clone --quiet "$source" "$backend"
if [ -n "${SENTINEL_BE_REF:-}" ]; then git -C "$backend" checkout --quiet "$SENTINEL_BE_REF"; fi
E2E_BACKEND_COMMIT="$(git -C "$backend" rev-parse HEAD)"
E2E_FRONTEND_COMMIT="$(git rev-parse HEAD)"
if [ -n "$(git status --porcelain)" ]; then E2E_FRONTEND_COMMIT="$E2E_FRONTEND_COMMIT con cambios sin confirmar"; fi
printf 'sentinel-fe  %s\nsentinel-be  %s\n' "$E2E_FRONTEND_COMMIT" "$E2E_BACKEND_COMMIT" | tee "$raw/versiones.txt"
output "frontend=$E2E_FRONTEND_COMMIT"
output "backend=$E2E_BACKEND_COMMIT"

step 'Backend'
# La copia es desechable: se ajustan su puerto y su imagen para no coincidir con los de desarrollo.
perl -pi -e "s/(localhost|127\\.0\\.0\\.1):8080/\$1:$port/g" "$backend/.env.example"
printf '\nAPP_PORT=%s\n' "$port" >>"$backend/.env.example"
perl -pi -e 's/sentinel-api:development/sentinel-api:e2e/' "$backend/compose.yaml"
log=backend.log
(cd "$backend" && COMPOSE_PROJECT_NAME=sentinel-e2e bin/setup) >"$raw/$log" 2>&1

step 'Frontend'
log=frontend.log
frontend_compose up --build --detach --wait >"$raw/$log" 2>&1 || {
  frontend_compose logs --no-color --tail 100 >>"$raw/$log" 2>&1
  exit 1
}

step 'Pruebas'
log=''
# Contraseña aleatoria de las cuentas ficticias. No se muestra ni se guarda.
E2E_PASSWORD="$(backend_compose exec -T api php artisan db:seed --no-ansi 2>/dev/null | sed -n 's/.*ejecución: *//p' | tr -d '[:space:]')"
if [ -z "$E2E_PASSWORD" ]; then
  echo 'No se pudieron crear las cuentas ficticias.' >&2
  exit 1
fi
export E2E_PASSWORD E2E_BACKEND_COMMIT E2E_FRONTEND_COMMIT E2E_BACKEND_DIR="$backend" E2E_URL="http://localhost:$port" E2E_RAW_DIR="$raw" E2E_SECRETS_FILE="$secrets"
echo 'El detalle se muestra al terminar, después de revisarlo.'
log=pruebas.log
npx playwright test --config e2e/playwright.config.ts "$@" >"$raw/$log" 2>&1
