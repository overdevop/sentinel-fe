# Guía de contribución

Gracias por tu interés en SENTINEL. El proyecto está en preparación, por lo que esta guía se ampliará cuando comience el desarrollo.

## Antes de empezar

- Busca si ya existe un issue sobre el mismo tema.
- Para cambios grandes, abre primero un issue y acuerda el enfoque.
- Si el cambio corresponde al otro componente, usa [sentinel-be](https://github.com/overdevop/sentinel-be).
- Las vulnerabilidades se reportan según [SECURITY.md](SECURITY.md), nunca en un issue público.

## Flujo de trabajo

La rama `main` está protegida: todos los cambios entran mediante pull request.

1. Haz un fork, o crea una rama si tienes acceso de escritura.
2. Nombra la rama según el tipo de cambio: `feat/...`, `fix/...`, `docs/...` o `chore/...`.
3. Realiza cambios pequeños y enfocados en un solo objetivo.
4. Abre un pull request hacia `main` y completa la plantilla.

## Commits

Usamos [Conventional Commits](https://www.conventionalcommits.org/es/):

```text
feat: agrega filtro por repositorio
fix: corrige el cálculo de duración
docs: aclara la guía de contribución
```

## Datos sensibles

Este repositorio es público. No incluyas en commits, issues, pull requests ni capturas:

- Credenciales, tokens, claves o archivos `.env`.
- Información interna de empresas o clientes.
- Datos personales o URLs de sistemas privados.

Usa siempre datos ficticios. Si publicas una credencial por error, revócala de inmediato: borrar el commit no es suficiente.

## Licencia

Al contribuir, aceptas que tu aporte se distribuya bajo la [licencia MIT](LICENSE).
