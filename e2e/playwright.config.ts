import { defineConfig, devices } from '@playwright/test';

/** Resultados sin revisar: e2e/run.sh los publica solo si no contienen secretos. */
const raw = process.env['E2E_RAW_DIR'];
if (!raw) throw new Error('Ejecuta las pruebas con: npm run e2e');

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.e2e.ts',
  outputDir: `${raw}/evidencias`,
  // Todas comparten una instalación, y algunas detienen un servicio.
  workers: 1,
  // Un fallo intermitente es un defecto: no se oculta repitiendo la prueba.
  retries: 0,
  forbidOnly: !!process.env['CI'],
  timeout: 30_000,
  expect: { timeout: 6_000 },
  // En CI añadiría el diff del pull request al informe, que ya se puede consultar en GitHub.
  captureGitInfo: { commit: false, diff: false },
  metadata: {
    'sentinel-fe': process.env['E2E_FRONTEND_COMMIT'],
    'sentinel-be': process.env['E2E_BACKEND_COMMIT'],
  },
  reporter: [['list'], ['html', { outputFolder: `${raw}/informe`, open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env['E2E_URL'],
    locale: 'es-CL',
    actionTimeout: 6_000,
    // support/fixtures.ts guarda las capturas y las trazas, sin cookies ni contraseñas.
    trace: 'off',
    screenshot: 'off',
  },
  projects: [{ name: 'chromium' }],
});
