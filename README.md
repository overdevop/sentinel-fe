# SENTINEL — Frontend

**DevOps Intelligence & Observability** · un proyecto open source de [overdevop](https://github.com/overdevop)

Dashboard web de SENTINEL, una plataforma independiente para monitorear repositorios, pull requests, code reviews, pipelines, despliegues y actividad de ingeniería.

> [!NOTE]
> **Estado: preparación.** Este repositorio contiene solo la documentación y la configuración inicial. Todavía no hay código funcional ni versiones publicadas.

## Alcance previsto

El frontend permitirá:

- Consultar el estado de repositorios y pull requests.
- Seguir los code reviews y detectar los que están pendientes.
- Visualizar pipelines y despliegues.
- Explorar métricas de actividad de ingeniería.

Los datos provendrán de la [API de SENTINEL](https://github.com/overdevop/sentinel-be), que se integrará primero con **Bitbucket** y quedará preparada para una futura integración con **Cortex IA**.

El alcance puede cambiar durante el diseño.

## Stack previsto

| Componente | Tecnología |
|---|---|
| Framework | Angular |
| Lenguaje | TypeScript |

Las versiones se definirán al iniciar el desarrollo.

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
