import { test, expect } from '../utilidades/fixtures';

test.describe('Platillos y recetas', () => {
  test('CP-08 Crear platillo y calcular porciones', async ({ app }) => {
    await app.registrarInsumo({ nombre: 'Rocoto', inicial: '2.5' });
    await app.crearPlatillo({ nombre: 'Rocoto relleno', precio: '20', insumo: 'Rocoto', gramos: '1000' });
    await expect(app.platillo('Rocoto relleno')).toContainText('Alcanza para 2');
    expect(await app.sql("SELECT porciones FROM v_porciones WHERE nombre='Rocoto relleno'")).toEqual([{ porciones: 2 }]);
  });

  test('CP-09 La receta necesita al menos un insumo', async ({ app }) => {
    await app.seccion('Platillos');
    await app.boton('Crear platillo').click();
    await app.campo('Nombre').fill('Plato vacío');
    await app.campo('Precio de venta (S/)').fill('10');
    await app.enDialogo('Guardar platillo').click();
    await expect(app.error).toContainText('Agrega al menos un insumo');
  });

  test('CP-10 Un platillo oculto no aparece en la carta', async ({ app }) => {
    await app.seccion('Platillos');
    await app.platillo('Chicha morada').getByRole('button', { name: 'Ocultar' }).click();
    await expect(app.platillo('Chicha morada')).toContainText('Oculto en la carta');
    await app.perfil('Cliente');
    await expect(app.platillo('Lomo saltado')).toBeVisible();
    await expect(app.platillo('Chicha morada')).toHaveCount(0);
  });
});
