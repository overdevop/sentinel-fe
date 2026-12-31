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
results="$frontend/e2e/resultados"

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

clean
rm -rf "$results"
mkdir -p "$work" "$results"
trap clean EXIT

step 'Versiones'
git clone --quiet "$source" "$backend"
if [ -n "${SENTINEL_BE_REF:-}" ]; then git -C "$backend" checkout --quiet "$SENTINEL_BE_REF"; fi
E2E_BACKEND_COMMIT="$(git -C "$backend" rev-parse HEAD)"
E2E_FRONTEND_COMMIT="$(git rev-parse HEAD)"
if [ -n "$(git status --porcelain)" ]; then E2E_FRONTEND_COMMIT="$E2E_FRONTEND_COMMIT con cambios sin confirmar"; fi
printf 'sentinel-fe  %s\nsentinel-be  %s\n' "$E2E_FRONTEND_COMMIT" "$E2E_BACKEND_COMMIT" | tee "$results/versiones.txt"

step 'Backend'
# La copia es desechable: se ajustan su puerto y su imagen para no coincidir con los de desarrollo.
perl -pi -e "s/(localhost|127\\.0\\.0\\.1):8080/\$1:$port/g" "$backend/.env.example"
printf '\nAPP_PORT=%s\n' "$port" >>"$backend/.env.example"
perl -pi -e 's/sentinel-api:development/sentinel-api:e2e/' "$backend/compose.yaml"
if ! (cd "$backend" && COMPOSE_PROJECT_NAME=sentinel-e2e bin/setup) >"$results/backend.log" 2>&1; then
  tail -n 40 "$results/backend.log" >&2
  exit 1
fi

step 'Frontend'
if ! frontend_compose up --build --detach --wait >"$results/frontend.log" 2>&1; then
  frontend_compose logs --no-color --tail 40 >&2
  exit 1
fi

step 'Pruebas'
# Contraseña aleatoria de las cuentas ficticias. No se muestra ni se guarda.
E2E_PASSWORD="$(backend_compose exec -T api php artisan db:seed --no-ansi | sed -n 's/.*ejecución: *//p' | tr -d '[:space:]')"
export E2E_PASSWORD E2E_BACKEND_COMMIT E2E_FRONTEND_COMMIT E2E_BACKEND_DIR="$backend" E2E_URL="http://localhost:$port"
status=0
npx playwright test --config e2e/playwright.config.ts "$@" || status=$?
if [ "$status" != 0 ]; then
  backend_compose logs --no-color --tail 300 api worker proxy >"$results/servicios.log" 2>&1 || true
fi

# Unas evidencias que no se pudieron revisar tampoco se conservan.
if ! node e2e/check-evidence.mjs; then
  rm -rf "$results"
  exit 1
fi
exit "$status"
