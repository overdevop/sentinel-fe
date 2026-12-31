# Pruebas E2E

Recorren SENTINEL con Chromium, Angular, Laravel, MariaDB, Redis y nginx reales. Nada se simula.

```bash
npx playwright install chromium   # solo la primera vez
npm run e2e
```

Necesitas Docker, Git, `zip` y `unzip`. Cada ejecución instala el backend desde `main` de `sentinel-be`, con datos ficticios, y elimina todo al terminar. **No toca tu entorno de desarrollo:** usa otros proyectos de Docker, otras imágenes y el puerto 18080.

| Para | Ejecuta |
|---|---|
| Probar con otra rama o commit del backend | `SENTINEL_BE_REF=<rama> npm run e2e` |
| Probar con tu copia del backend | `SENTINEL_BE_SOURCE=../sentinel-be npm run e2e` |
| Ejecutar solo algunas pruebas | `npm run e2e -- -g "sesión"` |
| Usar otro puerto | `E2E_PORT=18081 npm run e2e` |

La copia del backend se clona: confirma antes tus cambios.

## Resultados

Quedan en `e2e/resultados`, que Git ignora:

- `versiones.txt`: commits exactos de ambos repositorios. También figuran en el informe.
- `informe`: informe HTML. Ábrelo con `npx playwright show-report e2e/resultados/informe`.
- `evidencias`: captura y traza de cada prueba fallida.
- `servicios.log`: registros del backend, si algo falló.

Las trazas graban cookies y contraseñas, así que se retiran antes de guardarlas. Al final se revisa todo: si aparece alguna, los resultados se eliminan y la ejecución falla.

## Añadir una prueba

- Crea `tests/<tema>.e2e.ts` y usa `open()` y `login()` de `support/fixtures.ts`. También comprueban que no haya errores de JavaScript ni solicitudes a otro origen.
- No uses `fill()` con una contraseña o un token: el texto quedaría en el informe.
- Los datos salen del seeder de `sentinel-be`. Si una prueba cambia uno, lo restaura.
- No uses datos ni credenciales reales.

## Integración continua

El check **E2E** se ejecuta en cada pull request de ambos repositorios, con `main` del otro. El código de un pull request no es confiable: el workflow solo tiene permiso de lectura y no recibe secretos.
