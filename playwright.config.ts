import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/resultados.json' }]],
  use: {
    actionTimeout: 10_000,
    baseURL: 'http://127.0.0.1:4173',
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    screenshot: 'on',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] }, testIgnore: /movil|servidor/ },
    { name: 'movil', use: { ...devices['Pixel 7'] }, testMatch: /movil/ },
    { name: 'servidor', use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:4174' }, testMatch: /servidor/, timeout: 60_000 },
  ],
  webServer: [
    { command: 'node servidor.mjs', url: 'http://127.0.0.1:4173', reuseExistingServer: !process.env.CI },
    { command: 'node servidor-local.mjs', url: 'http://127.0.0.1:4174', reuseExistingServer: !process.env.CI },
  ],
});
