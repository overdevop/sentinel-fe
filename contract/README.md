# Contrato de API

Copia del contrato publicado en [sentinel-be/docs](https://github.com/overdevop/sentinel-be/tree/main/docs). `COMMIT` indica la versión exacta. **No edites estos archivos**: los cambios se acuerdan primero en sentinel-be.

| Comando | Qué hace |
|---|---|
| `npm run contract:sync -- <commit>` | Descarga esa versión y genera los tipos |
| `npm run contract:generate` | Genera los tipos desde la copia local |
| `npm run contract:check` | Comprueba que los tipos correspondan a la copia |

Las fixtures son datos ficticios para pruebas. No sustituyen la validación contra la API real y no deben importarse en el código de la aplicación.
