import { test, expect } from '../utilidades/fixtures';

test.describe('Valores límite de redondeo', () => {
  test('CP-22 No aceptar un precio que se redondea a S/ 0.00 (DEF-02)', async ({ app }) => {
    const guardado = () => app.sql("SELECT precio_centimos FROM platillos WHERE nombre = 'Plato barato'");
    await app.crearPlatillo({ nombre: 'Plato barato', precio: '0.001', insumo: 'Arroz', gramos: '100' });
    await expect(app.error).toContainText('El precio mínimo es S/ 0.01');
    expect(await guardado()).toEqual([]);
    await app.campo('Precio de venta (S/)').fill('0.01');
    await app.enDialogo('Guardar platillo').click();
    await expect(app.dialogo).toBeHidden();
    expect(await guardado()).toEqual([{ precio_centimos: 1 }]);
  });

  test('CP-23 No registrar una merma que se redondea a 0 g (DEF-03)', async ({ app }) => {
    await app.seccion('Inventario diario');
    await app.boton('Registrar merma').click();
    await app.lista('Insumo').selectOption({ label: 'Arroz' });
    await app.campo('Cantidad (kg, L o und)').fill('0.0001');
    await app.campo('Motivo').fill('Prueba');
    await app.enDialogo('Descontar del stock').click();
    await expect(app.error).toContainText('el mínimo es 0.001 kg');
    expect(await app.sql('SELECT cantidad FROM mermas')).toEqual([]);
    await app.campo('Cantidad (kg, L o und)').fill('0.001');
    await app.enDialogo('Descontar del stock').click();
    await expect(app.dialogo).toBeHidden();
    expect(await app.sql('SELECT cantidad FROM mermas')).toEqual([{ cantidad: -1 }]);
  });

  test('CP-28 No solicitar una compra que se redondea a 0 g', async ({ app }) => {
    await app.seccion('Compras');
    await app.boton('Nueva solicitud').click();
    await app.lista('Proveedor').selectOption('Mercado Central');
    await app.dialogo.getByLabel(/^Limón/).fill('0.0001');
    await app.enDialogo('Enviar solicitud').click();
    await expect(app.error).toContainText('el mínimo es 0.001 kg');
    expect(await app.sql("SELECT 1 FROM compra_detalle d JOIN insumos i ON i.id = d.insumo_id WHERE i.nombre = 'Limón'")).toEqual([]);
  });

  test('CP-29 No aceptar fracciones de unidad en una merma', async ({ app }) => {
    await app.seccion('Inventario diario');
    await app.boton('Registrar merma').click();
    await app.lista('Insumo').selectOption({ label: 'Huevos' });
    await app.campo('Cantidad (kg, L o und)').fill('1.5');
    await app.campo('Motivo').fill('Rotos');
    await app.enDialogo('Descontar del stock').click();
    await expect(app.error).toContainText('números enteros');
    expect(await app.sql('SELECT cantidad FROM mermas')).toEqual([]);
  });
});
