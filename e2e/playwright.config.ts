import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.e2e.ts',
  outputDir: 'resultados/evidencias',
  // Todas comparten una instalación, y algunas detienen un servicio.
  workers: 1,
  // Un fallo intermitente es un defecto: no se oculta repitiendo la prueba.
  retries: 0,
  forbidOnly: !!process.env['CI'],
  timeout: 30_000,
  expect: { timeout: 6_000 },
  metadata: {
    'sentinel-fe': process.env['E2E_FRONTEND_COMMIT'],
    'sentinel-be': process.env['E2E_BACKEND_COMMIT'],
  },
  reporter: [['list'], ['html', { outputFolder: 'resultados/informe', open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env['E2E_URL'],
    locale: 'es-CL',
    actionTimeout: 6_000,
    // support/fixtures.ts graba las trazas y retira de ellas cookies y contraseñas.
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium' }],
});
