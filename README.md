# SENTINEL — Frontend

**DevOps Intelligence & Observability** · un proyecto open source de [overdevop](https://github.com/overdevop)

Dashboard web de SENTINEL, una plataforma independiente para monitorear repositorios, pull requests, code reviews, pipelines, despliegues y actividad de ingeniería.

> [!NOTE]
> **Estado: desarrollo inicial.** Existe la base del proyecto, pero todavía no hay funciones disponibles ni versiones publicadas.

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

## Desarrollo

### Con Docker, junto a la API

La sesión necesita que el frontend y la API compartan origen. Levanta primero [sentinel-be](https://github.com/overdevop/sentinel-be) con `bin/setup` y después, en este repositorio:

```bash
docker compose up -d --wait
```

La aplicación queda en `http://localhost:8080`, a través del proxy de `sentinel-be`, y se actualiza al guardar un archivo. El contenedor no publica puertos ni alcanza MariaDB o Redis.

| Situación | Qué hacer |
|---|---|
| Cambió `package-lock.json` | `docker compose restart frontend` |
| Ver los errores de compilación | `docker compose logs -f frontend` |
| Tu usuario de Linux no tiene el UID 1000 | `APP_UID=$(id -u) docker compose build` |
| Falta la red `sentinel_web` | Levanta antes `sentinel-be` |

### Sin Docker

Necesitas Node.js 26.15.1 o posterior dentro de la versión 26, y npm 11.21.3 o posterior dentro de la 11.

```bash
npm ci
npm start
```

| Comando | Qué hace |
|---|---|
| `npm start` | Inicia el servidor de desarrollo en `http://localhost:4200`, sin API |
| `npm run check` | Ejecuta formato, lint, contrato, tipos, pruebas y build |
| `npm run lint` | Comprueba el código y las plantillas |
| `npm run typecheck` | Comprueba los tipos |
| `npm run format` | Corrige el formato |
| `npm test` | Ejecuta las pruebas unitarias |
| `npm run e2e` | Ejecuta las [pruebas E2E](e2e/README.md) contra la API real, en un entorno desechable |
| `npm run build` | Genera la versión de producción |

La configuración por entorno está en `src/environments`. Esos archivos se publican con la aplicación, así que no deben contener secretos.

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
