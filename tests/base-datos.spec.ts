import { test, expect } from '../utilidades/fixtures';

test.describe('Consultas SQL e integridad', () => {
  test('CP-24 Las 10 validaciones cumplen después de operar', async ({ app }) => {
    await app.pedirConTarjeta('Causa de pollo', 'Valeria');
    const val: [string, string, number?][] = await app.page.evaluate(() => (window as any).__t.CONS);
    const reglas = val.filter(c => c[2]);
    expect(reglas).toHaveLength(10);
    for (const [nombre, sql] of reglas) expect.soft(await app.sql(sql), nombre).toEqual([]);
  });

  test('CP-25 La consola no modifica los datos reales', async ({ app }) => {
    const antes = await app.stock('Arroz');
    await app.seccion('Consultas SQL');
    await app.editorSql.fill('UPDATE insumos SET stock_inicial = 0; SELECT COUNT(*) AS n FROM insumos;');
    await app.boton('Ejecutar').click();
    await expect(app.page.getByRole('cell', { name: '22', exact: true })).toBeVisible();
    expect(await app.stock('Arroz')).toBe(antes);
  });

  test('CP-26 Un error de sintaxis se informa', async ({ app }) => {
    await app.seccion('Consultas SQL');
    await app.editorSql.fill('SELEC 1');
    await app.boton('Ejecutar').click();
    await expect(app.page.getByText('syntax error')).toBeVisible();
  });
});
