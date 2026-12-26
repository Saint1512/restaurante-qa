import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/resultados.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    screenshot: 'on',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] }, testIgnore: /movil/ },
    { name: 'movil', use: { ...devices['Pixel 7'] }, testMatch: /movil/ },
  ],
  webServer: { command: 'node servidor.mjs', url: 'http://127.0.0.1:4173', reuseExistingServer: !process.env.CI },
});
