import { test as base, expect, type Route } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { App } from '../paginas/App';

/** Cada prueba recibe la app con los datos de ejemplo recién cargados y aislados. */
/** Entrega el motor SQL instalado con npm en lugar del CDN; la página comprueba su huella igual. */
export const motorSql = async (r: Route) => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: await readFile('node_modules/sql.js/dist/sql-asm.js') });

export const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const errores: string[] = [];
    page.on('pageerror', e => errores.push(e.message));
    // Sin dependencias externas: ni fuentes ni CDN
    await page.route('https://fonts.g*/**', r => r.abort());
    await page.route('**/sql-asm.js', motorSql);
    const app = new App(page);
    await app.abrirConEjemplo();
    await use(app);
    expect(errores, 'errores de JavaScript en la página').toEqual([]);
  },
});
export { expect };
