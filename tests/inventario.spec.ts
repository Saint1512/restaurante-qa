import { test, expect } from '../utilidades/fixtures';

test.describe('Inventario diario', () => {
  test('CP-05 El conteo ajusta el stock y deja movimiento', async ({ app }) => {
    await app.perfil('Cocinero');
    await app.seccion('Inventario diario');
    await expect(app.page.getByText('Falta el conteo de hoy.')).toBeVisible();
    await app.page.getByLabel('Contado de Arroz', { exact: true }).fill('15.5');
    await app.boton('Guardar conteo').click();
    await expect(app.page.getByText('El conteo de hoy ya está registrado')).toBeVisible();
    expect(await app.stock('Arroz')).toBe(15500);
    expect(await app.sql("SELECT cantidad FROM v_kardex k JOIN insumos i ON i.id=k.insumo_id WHERE i.nombre='Arroz' AND movimiento='Ajuste por conteo'")).toHaveLength(1);
  });

  test('CP-06 Lo que queda en blanco no cambia', async ({ app }) => {
    const antes = await app.stock('Lomo fino');
    await app.seccion('Inventario diario');
    await app.page.getByLabel('Contado de Arroz', { exact: true }).fill('10');
    await app.boton('Guardar conteo').click();
    await expect.poll(() => app.stock('Arroz')).toBe(10000);
    expect(await app.stock('Lomo fino')).toBe(antes);
  });

  test('CP-07 La merma no puede superar el stock', async ({ app }) => {
    const antes = await app.stock('Arroz');
    await app.seccion('Inventario diario');
    await app.boton('Registrar merma').click();
    await app.lista('Insumo').selectOption({ label: 'Arroz' });
    await app.campo('Cantidad (kg, L o und)').fill('99');
    await app.campo('Motivo').fill('Vencido');
    await app.enDialogo('Descontar del stock').click();
    await expect(app.error).toContainText('No puedes descontar más de lo que hay');
    await app.campo('Cantidad (kg, L o und)').fill('0.5');
    await app.enDialogo('Descontar del stock').click();
    await expect(app.dialogo).toBeHidden();
    expect(await app.stock('Arroz')).toBe(antes - 500);
  });
});
