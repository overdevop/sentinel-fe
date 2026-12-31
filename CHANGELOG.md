# Registro de cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Las versiones siguen el [Versionamiento Semántico](https://semver.org/lang/es/).

## [Sin publicar]

Primera versión en preparación: `v0.1.0`.

### Añadido

- Aplicación base en Angular, con navegación adaptable a escritorio y teléfono, y uso con teclado.
- Inicio y cierre de sesión contra la API, con aviso cuando la sesión vence o el servicio no está disponible.
- Página para definir la contraseña desde un enlace de activación o de recuperación.
- Selección de la organización activa, sin conservar datos de la anterior.
- Cliente de la API con tipos generados desde el contrato de `sentinel-be`.
- Estados comunes de las consultas: carga, vacío, error, permiso denegado y datos desactualizados, parciales o nunca sincronizados.
- Entorno local con Docker, en el mismo origen que la API.
