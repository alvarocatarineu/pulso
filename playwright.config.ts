import { defineConfig, devices } from '@playwright/test';

// Alto útil en una pantalla de 1366 × 768, según el apartado 4.6 del PRD.
const viewport = { width: 1366, height: 628 };

// Prueba la versión final (la de «build»), con el Chrome y el Edge instalados en el ordenador.
export default defineConfig({
  testDir: 'pruebas/navegador',
  forbidOnly: true,
  // Las pruebas de varios minutos solo se hacen al pedirlas.
  grepInvert: process.env.PULSO_LARGAS ? undefined : /@larga/,
  // Abren ventanas de verdad: a la vez, una taparía a la otra y el navegador la daría por oculta.
  workers: process.env.PULSO_LARGAS ? 1 : undefined,
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'es-ES',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chrome',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        viewport,
      },
    },
    {
      name: 'edge',
      use: {
        ...devices['Desktop Edge'],
        channel: 'msedge',
        viewport,
      },
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
});
