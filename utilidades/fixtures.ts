import { test as base, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { App } from '../paginas/App';

/** Cada prueba recibe la app con los datos de ejemplo recién cargados y aislados. */
export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const errores: string[] = [];
    page.on('pageerror', e => errores.push(e.message));
    // Sin dependencias externas: ni fuentes ni CDN
    await page.route('https://fonts.g*/**', r => r.abort());
    await page.route('**/sql-asm.js', async r =>
      r.fulfill({ contentType: 'text/javascript', body: await readFile('node_modules/sql.js/dist/sql-asm.js') }));
    const app = new App(page);
    await app.abrirConEjemplo();
    await use(app);
    expect(errores, 'errores de JavaScript en la página').toEqual([]);
  },
});
export { expect };
