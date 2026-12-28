import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  // Em paralelo, os navegadores esgotam recursos ao carregar os módulos do servidor de desenvolvimento
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'line',
  use: {
    baseURL: 'http://localhost:5199',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite --port 5199 --strictPort',
    url: 'http://localhost:5199',
    // Sem servidor: o .env.local aponta para o projeto real, e as vistorias de teste iriam para o painel
    env: { VITE_FIREBASE_API_KEY: '' },
    reuseExistingServer: !process.env.CI,
  },
});
