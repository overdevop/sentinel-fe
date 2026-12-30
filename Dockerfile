# Entorno local. La imagen de producción se definirá aparte.
FROM node:26.15.1-trixie-slim

# El usuario coincide con el del equipo, para que los archivos creados no sean de root.
ARG APP_UID=1000
RUN useradd --uid "${APP_UID}" --non-unique --create-home app \
    && install -d -o app /app /app/node_modules /app/.angular
USER app
WORKDIR /app
ENV NG_CLI_ANALYTICS=false

# --allowed-hosts evita que otra página use el servidor de desarrollo mediante DNS rebinding.
CMD ["sh", "-c", "npm ci --no-audit --no-fund && exec npm start -- --host 0.0.0.0 --allowed-hosts localhost,127.0.0.1"]
