# Registro de decisiones de arquitectura

Un ADR (*Architecture Decision Record*) explica una decisión relevante, su contexto y sus consecuencias.

## Cuándo escribir uno

- Al elegir o cambiar una tecnología, dependencia principal o versión base.
- Al definir seguridad, aislamiento entre organizaciones o tratamiento de datos.
- Al cambiar límites de módulos, contratos de API o la forma de integrar un proveedor.
- Cuando la decisión sea costosa de revertir.

## Cómo hacerlo

1. Copia [0000-plantilla.md](0000-plantilla.md) como `NNNN-titulo-breve.md`, con el siguiente número disponible.
2. Abre un PR con el estado **Propuesto**.
3. Tras la aprobación, cambia el estado a **Aceptado** antes de fusionar.
4. No reescribas un ADR aceptado. Crea otro que lo reemplace y enlaza ambos.

Las decisiones que afectan a los dos repositorios se registran en [sentinel-be](https://github.com/overdevop/sentinel-be/tree/main/docs/adr) y se enlazan desde [sentinel-fe](https://github.com/overdevop/sentinel-fe/tree/main/docs/adr).

## Índice

Las decisiones son los archivos numerados de esta carpeta. El estado de cada una figura al comienzo del documento.
