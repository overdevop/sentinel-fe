# SENTINEL — Frontend

**DevOps Intelligence & Observability** · un proyecto open source de [overdevop](https://github.com/overdevop)

Dashboard web de SENTINEL, una plataforma independiente para monitorear repositorios, pull requests, code reviews, pipelines, despliegues y actividad de ingeniería.

> [!NOTE]
> **Estado: desarrollo inicial.** Ya puedes iniciar sesión y elegir la organización activa con datos ficticios. Todavía no hay versiones publicadas ni integración con Bitbucket. Los cambios están en el [registro de cambios](CHANGELOG.md).

## Alcance previsto

El frontend permitirá:

- Consultar el estado de repositorios y pull requests.
- Seguir los code reviews y detectar los que están pendientes.
- Visualizar pipelines y despliegues.
- Explorar métricas de actividad de ingeniería.

Los datos provendrán de la [API de SENTINEL](https://github.com/overdevop/sentinel-be), que se integrará primero con **Bitbucket** y quedará preparada para una futura integración con **Cortex IA**.

El alcance puede cambiar durante el diseño.

## Stack

| Componente | Tecnología |
|---|---|
| Entorno | Node.js 26 LTS |
| Framework | Angular 22 |
| Lenguaje | TypeScript 6 |
| Pruebas unitarias | Vitest |

Las versiones exactas y sus motivos están en el [ADR 0001](docs/adr/0001-stack-frontend.md).

## Primer arranque

Necesitas Git, Docker con Compose y el puerto 8080 libre. El frontend no funciona solo: la API, la sesión y el proxy están en [sentinel-be](https://github.com/overdevop/sentinel-be).

1. Descarga ambos repositorios en la misma carpeta y levanta la API:

   ```bash
   git clone https://github.com/overdevop/sentinel-be.git
   git clone https://github.com/overdevop/sentinel-fe.git
   cd sentinel-be
   bin/setup
   ```

2. Crea las cuentas ficticias. El comando muestra su contraseña una sola vez:

   ```bash
   docker compose exec api php artisan db:seed
   ```

3. Levanta el frontend. La primera vez instala las dependencias y puede tardar unos minutos:

   ```bash
   cd ../sentinel-fe
   docker compose up -d --wait
   ```

4. Abre `http://localhost:8080` e inicia sesión con `ambas@example.com` y esa contraseña.

Para detenerlo sin perder datos, ejecuta `docker compose stop` en cada repositorio.

## Relación con el backend

```text
Navegador ── http://localhost:8080 ── proxy (sentinel-be)
                                       ├── /api, /auth, /sanctum ── API de Laravel
                                       └── el resto ─────────────── este frontend
```

- **Mismo origen:** la sesión es una cookie que solo funciona si el frontend y la API comparten dirección ([ADR 0002](https://github.com/overdevop/sentinel-be/blob/main/docs/adr/0002-sesion-web-mismo-origen.md)). Por eso se entra por el proxy, y no por el puerto de Angular.
- **Contrato:** los tipos de la API se generan desde una [copia del contrato](contract/README.md) de `sentinel-be`, con su commit exacto.
- **Red:** el contenedor del frontend no publica puertos ni alcanza la API, MariaDB o Redis. Solo comparte una red con el proxy.

## Desarrollo

### Con Docker

La aplicación se actualiza al guardar un archivo.

```bash
docker compose up -d --wait        # iniciar
docker compose logs -f frontend    # ver los errores de compilación
docker compose restart frontend    # aplicar cambios de package-lock.json
docker compose stop                # detener
```

### Sin Docker

Sirve para ejecutar las comprobaciones. Necesitas Node.js 26.15.1 o posterior dentro de la versión 26, y npm 11.21.3 o posterior dentro de la 11.

```bash
npm ci
npm start
```

| Comando | Qué hace |
|---|---|
| `npm start` | Inicia el servidor de desarrollo en `http://localhost:4200`. Sin la API, solo muestra que SENTINEL no está disponible |
| `npm run check` | Ejecuta formato, lint, contrato, tipos, pruebas y build |
| `npm run lint` | Comprueba el código y las plantillas |
| `npm run typecheck` | Comprueba los tipos |
| `npm run format` | Corrige el formato |
| `npm run contract:check` | Comprueba que los tipos correspondan al contrato |
| `npm test` | Ejecuta las pruebas unitarias |
| `npm run e2e` | Ejecuta las [pruebas E2E](e2e/README.md) contra la API real, en un entorno desechable |
| `npm run build` | Genera la versión de producción |

### Configuración

La configuración por entorno está en `src/environments`. Esos archivos se publican con la aplicación, así que no deben contener secretos.

Puedes definir estas variables al usar Docker:

| Variable | Para qué sirve | Valor inicial |
|---|---|---|
| `APP_UID` | UID de tu usuario en Linux, para que los archivos creados sean tuyos | `1000` |
| `SENTINEL_WEB_NETWORK` | Red que comparte con el proxy de `sentinel-be` | `sentinel_web` |

Para cambiar el UID, guárdalo en `.env`, que Git ignora, y recrea el entorno. Los volúmenes del frontend solo contienen dependencias y caché:

```bash
echo "APP_UID=$(id -u)" >> .env
docker compose down --volumes
docker compose up -d --build --wait
```

### Código

El acceso a la API pasa siempre por `ApiClient` (`src/app/core/api`), con tipos generados desde el [contrato](contract/README.md). El lint impide usar `HttpClient` en el resto de la aplicación.

```text
src/app/
├── core/       servicios y configuración globales
├── features/   pantallas, con carga diferida
└── shared/     componentes que usan varias pantallas
```

Toda pantalla que consulta datos los muestra con `DataView` (`src/app/shared/state`). Distingue carga, vacío, error, permiso denegado y datos desactualizados, parciales o nunca sincronizados, y anuncia los cambios a los lectores de pantalla:

```ts
protected readonly users = rxResource({
  stream: () => this.api.get<ListUsersData, ListUsersResponses>('/users'),
});
```

```html
<app-data-view
  [data]="users"
  [empty]="users.hasValue() && users.value().data.length === 0"
  emptyTitle="No hay usuarios"
>
  <ng-template><!-- Solo se crea cuando hay datos. --></ng-template>
</app-data-view>
```

Si los datos vienen de un proveedor, pasa también su `meta.freshness` en `[freshness]`.

## Problemas frecuentes

| Situación | Qué hacer |
|---|---|
| `network sentinel_web declared as external, but could not be found` | Levanta antes `sentinel-be` con `bin/setup` |
| La página responde 503 | El frontend no está en ejecución o todavía compila: `docker compose up -d --wait` |
| "SENTINEL no está disponible" | La API no responde. En `sentinel-be`, ejecuta `docker compose ps` y `docker compose logs api` |
| El puerto 8080 está ocupado | En el `.env` de `sentinel-be`, cambia `APP_PORT`, `APP_URL` y `SANCTUM_STATEFUL_DOMAINS`, y repite `bin/setup` |
| No puedes iniciar sesión con las cuentas ficticias | Su contraseña cambia cada vez que ejecutas `db:seed`: usa la última |
| En Linux, permisos denegados o archivos creados con otro usuario | Define tu UID y recrea el entorno, como se explica en [Configuración](#configuración) |

## Integración continua

Cada pull request hacia `main` ejecuta el check **Calidad**: instalación desde el lockfile, formato, lint, contrato, tipos, pruebas y build de producción. Es obligatorio en la protección de `main`.

El check **E2E** instala SENTINEL completo y recorre la aplicación en un navegador. También se ejecuta en los pull requests de `sentinel-be`.

## Repositorios

| Repositorio | Descripción |
|---|---|
| [sentinel-be](https://github.com/overdevop/sentinel-be) | API backend |
| [sentinel-fe](https://github.com/overdevop/sentinel-fe) | Dashboard frontend |

## Documentación

El producto, la arquitectura, el roadmap y el contrato de API se mantienen en [sentinel-be/docs](https://github.com/overdevop/sentinel-be/tree/main/docs). El avance se publica en el [tablero del proyecto](https://github.com/users/overdevop/projects/8).

## Contribuir

Las propuestas y los reportes son bienvenidos. Consulta [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir un issue o un pull request.

## Seguridad

No reportes vulnerabilidades en issues públicos. Sigue las indicaciones de [SECURITY.md](SECURITY.md).

## Licencia

Distribuido bajo la [licencia MIT](LICENSE). Copyright (c) 2026 overdevop.
