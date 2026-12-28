# 0001. Stack y versiones del frontend

- **Estado:** Aceptado
- **Fecha:** 2026-12-28
- **Issue:** #1

## Contexto

El frontend usará Angular con TypeScript estricto. Hay que fijar versiones compatibles, una versión LTS de Node y las herramientas de tests, lint, estilos y generación de tipos.

Tres datos condicionan la elección:

- Angular 22 exige TypeScript 6.0 y no admite la 7, que es la última publicada.
- Node 24 pasó a mantenimiento en octubre de 2026. La LTS activa es Node 26, compatible con Angular 22.
- `openapi-typescript` solo declara compatibilidad con TypeScript 5 y npm rechaza su instalación.

## Decisión

| Componente | Versión | Uso |
|---|---|---|
| Node.js | 26.15.1 (LTS activa) | Hasta 2029-04-30 |
| npm | 11.21.3 | Gestor de paquetes |
| Angular | 22.3.4 (CLI y build 22.3.2) | Activo hasta 2027-06; LTS hasta 2028-06 |
| Angular CDK | 22.3.5 | Accesibilidad y comportamiento de componentes |
| TypeScript | 6.0.3 | Modo estricto |
| RxJS | 7.8.2 | Flujos HTTP |
| Vitest | 5.1.2, con jsdom 31.3.0 | Tests unitarios |
| Playwright | 1.66.1, con axe-core 4.14.1 | E2E y accesibilidad |
| ESLint | 10.17.0, con angular-eslint 22.9.0 | Lint |
| Prettier | 3.10.3 | Formato |
| @hey-api/openapi-ts | 0.99.0 | Tipos a partir del contrato OpenAPI |

Imágenes: `node:26.15.1-alpine3.24` para construir y `nginx:1.30.9` para servir los archivos estáticos.

### Criterios de desarrollo

- Componentes standalone, rutas con carga diferida y detección de cambios sin `zone.js`.
- Signals para el estado de la interfaz y RxJS para HTTP.
- SCSS con variables CSS para los tokens visuales, y Angular CDK para el comportamiento accesible. No se añade una librería visual completa.
- Del contrato OpenAPI se generan **solo tipos**. El cliente HTTP usa `HttpClient`, para conservar los interceptores de Angular. El código generado se excluye del lint.
- `package-lock.json` se versiona, la instalación en CI usa `npm ci` y la versión de Node se declara en `.nvmrc` y `engines`.
- Un cambio de versión mayor de esta tabla requiere un ADR nuevo.

### Dependencias transitivas

`@hey-api/openapi-ts` incluye versiones de `js-yaml`, `cross-spawn` y `semver` con vulnerabilidades conocidas. Se corrigen con `overrides`:

```json
{
  "overrides": {
    "js-yaml": "^4.3.2",
    "cross-spawn": "^7.1.1",
    "semver": "^7.8.6"
  }
}
```

Es una herramienta de desarrollo y no forma parte de la aplicación publicada. Los `overrides` se retirarán cuando el paquete actualice sus dependencias.

## Alternativas consideradas

- **Angular 21:** está en fase LTS, por lo que obligaría a actualizar antes.
- **Node 24:** compatible, pero ya en mantenimiento.
- **TypeScript 7:** fuera del rango admitido por Angular 22.
- **openapi-typescript:** obligaría a ignorar un conflicto de dependencias.
- **ng-openapi-gen y openapi-generator:** generan un cliente completo, más de lo necesario.
- **Angular Material o Tailwind CSS:** aceleran el inicio, pero condicionan la identidad visual o añaden otra capa. El CDK cubre la parte más delicada, que es la accesibilidad.

## Consecuencias

- La base tiene soporte hasta mediados de 2028.
- TypeScript se actualizará junto con Angular, no por separado.
- `@hey-api/openapi-ts` aún no llega a la versión 1.0. Se fija de forma exacta y su uso se limita a generar tipos, para que reemplazarla sea sencillo.
- Construir componentes propios requiere más trabajo inicial de diseño y accesibilidad.

## Verificación

Se instaló el conjunto en un proyecto desechable, fuera del repositorio, con Node 26.15.1:

| Comprobación | Resultado |
|---|---|
| Instalación sin conflictos | Correcta |
| Build de producción | Correcto |
| Tests con Vitest | 2 superados |
| Lint del proyecto generado por Angular CLI | Sin errores |
| Tipos generados desde el contrato propuesto | Compilan en modo estricto |
| `npm audit` con `overrides` | 0 vulnerabilidades |
| Instalación de `openapi-typescript` | Rechazada por conflicto |

**No se comprobó** la ejecución de Playwright en navegadores ni la construcción de las imágenes.

La aceptación cubre las ramas elegidas. Las versiones exactas de esos componentes quedan sujetas a su ejecución real en los issues de CI (#3), Docker (#4) y pruebas E2E, y no se consideran validadas hasta entonces.

## Referencias

- [Compatibilidad de versiones de Angular](https://angular.dev/reference/versions)
- [Soporte y publicaciones de Angular](https://angular.dev/reference/releases)
- [Calendario de versiones de Node.js](https://github.com/nodejs/Release)
- Metadatos de los paquetes en [npm](https://www.npmjs.com/), consultados el 2026-12-28
