# Guía de contribución

Gracias por tu interés en SENTINEL. Esta guía se aplica por igual a [sentinel-be](https://github.com/overdevop/sentinel-be) y [sentinel-fe](https://github.com/overdevop/sentinel-fe).

## Antes de empezar

- Busca si ya existe un issue sobre el mismo tema.
- Para cambios grandes, abre primero un issue y acuerda el enfoque.
- Si el cambio corresponde al otro componente, usa [sentinel-be](https://github.com/overdevop/sentinel-be).
- Las vulnerabilidades se reportan según [SECURITY.md](SECURITY.md), nunca en un issue público.

## Flujo de trabajo

El avance se sigue en el tablero [SENTINEL — Product Development](https://github.com/users/overdevop/projects/8).

1. Elige un issue en **Ready** y muévelo a **In Progress**.
2. Crea una rama desde `main`, o un fork si no tienes acceso de escritura.
3. Abre un pull request hacia `main` y completa la plantilla.
4. Cuando esté listo para revisión, mueve el issue a **In Review**.
5. Tras fusionar, comprueba los criterios de aceptación y la Definition of Done.
6. Si se cumplen, cierra el issue. El tablero lo moverá a **Done**.

Usa **Blocked** cuando el trabajo no pueda avanzar e indica el motivo en el issue. Los estados In Review y Blocked se actualizan manualmente.

## Ramas

Formato: `<tipo>/<número-de-issue>-<descripción-breve>`

```text
feat/7-login-sesion
```

- Usa los mismos tipos que en los commits, en minúsculas, sin tildes ni espacios.
- Cada rama resuelve un issue, o un grupo pequeño de issues estrechamente relacionados.
- No se crea una rama única para todo un sprint.

## Commits

Usamos [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/): `<tipo>(<ámbito opcional>): <descripción>`

| Tipo | Uso |
|---|---|
| `feat` | Nueva funcionalidad |
| `fix` | Corrección de un error |
| `docs` | Documentación |
| `refactor` | Cambio interno sin alterar el comportamiento |
| `perf` | Mejora de rendimiento |
| `test` | Pruebas |
| `build` | Dependencias o sistema de build |
| `ci` | Integración continua |
| `chore` | Mantenimiento |

Un cambio incompatible lleva `!` después del tipo y un pie `BREAKING CHANGE:` que explica cómo migrar.

```text
feat(auth): permite cerrar sesión

Refs #7
```

## Pull requests

- Cada tarea, o grupo pequeño de tareas relacionadas, tiene su propio PR.
- El título sigue Conventional Commits, porque será el mensaje del commit en `main`.
- Vincula el issue con `Refs #123`. Para el otro repositorio, usa `Refs overdevop/sentinel-be#123`.
- No uses `Closes`, `Fixes` ni `Resolves`: cerrarían el issue al fusionar, aunque quedaran criterios pendientes. Por el mismo motivo, no vincules el PR desde el panel **Development** del issue.
- Usa un PR en borrador mientras el trabajo no esté listo para revisión.
- Todo PR requiere una revisión de código registrada. Si el autor es el único mantenedor, deja constancia de su revisión en un comentario.
- La decisión de fusionar la toma siempre una persona. Los asistentes y revisores automáticos pueden comentar, pero no aprueban ni fusionan.
- Las validaciones de CI serán obligatorias en cuanto estén disponibles. No se desactivan protecciones para fusionar.

## Estrategia de merge

- **Squash and merge** es el único método habilitado: un commit por PR y un historial lineal en `main`.
- El commit resultante conserva el título del PR y la referencia al issue.
- GitHub elimina la rama al fusionar. Si queda trabajo pendiente, continúalo en una rama nueva.
- No se reescribe el historial de `main`.

## Contrato primero

Backend y frontend trabajan en paralelo a partir de un contrato de API acordado.

- El contrato OpenAPI se acuerda antes de implementar una ruta y se mantiene en `sentinel-be`.
- El frontend puede avanzar con fixtures sintéticas que cumplan el contrato.
- Un cambio en el contrato se acuerda antes de aplicarlo en cualquiera de los repositorios.
- **Las pruebas con mocks no sustituyen la integración.** Una funcionalidad se considera terminada tras validarla contra la API real.

## Definition of Done

Un issue está terminado cuando cumple todo lo que le corresponda:

- [ ] Código implementado.
- [ ] Criterios de aceptación cumplidos.
- [ ] Pruebas automatizadas ejecutadas satisfactoriamente.
- [ ] Análisis estático y lint satisfactorios.
- [ ] Documentación actualizada.
- [ ] Contratos de API actualizados, cuando corresponda.
- [ ] Sin credenciales ni información sensible.
- [ ] Pull request vinculado al issue.
- [ ] Code review realizado.
- [ ] Integración correctamente validada.

En investigaciones y documentación, los puntos sobre código, pruebas y análisis solo se aplican si el cambio incluye código. Una épica se cierra cuando todos sus sub-issues están completos.

## Versionamiento

Usamos [Versionamiento Semántico 2.0.0](https://semver.org/lang/es/), con tags `vMAYOR.MENOR.PARCHE`.

- **MAYOR:** cambios incompatibles.
- **MENOR:** funcionalidad compatible.
- **PARCHE:** correcciones compatibles.

Hasta `v1.0.0` el producto está en desarrollo y una versión menor puede incluir cambios incompatibles, siempre documentados. Cada milestone, de `v0.1.0` a `v1.0.0`, corresponde a una versión, que puede completarse en varias entregas. Por ejemplo, `v0.1.0` reúne los sprints 0A y 0B. Los dos repositorios comparten la versión mayor y menor; los parches son independientes. La versión de la API (`/api/v1`) se gestiona por separado.

## Decisiones de arquitectura

Las decisiones relevantes se registran como ADR. Consulta [docs/adr](docs/adr/README.md).

## Datos sensibles

Este repositorio es público. No incluyas en commits, issues, pull requests ni capturas:

- Credenciales, tokens, claves o archivos `.env`.
- Información interna de empresas o clientes.
- Datos personales o URLs de sistemas privados.

Usa siempre datos ficticios. Si publicas una credencial por error, revócala de inmediato: borrar el commit no es suficiente.

## Licencia

Al contribuir, aceptas que tu aporte se distribuya bajo la [licencia MIT](LICENSE).
