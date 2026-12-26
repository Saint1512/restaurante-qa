import { test, expect } from '../utilidades/fixtures';

test.describe('Insumos', () => {
  test('CP-01 Registrar un insumo con coma decimal', async ({ app }) => {
    await app.registrarInsumo({ nombre: 'Rocoto', inicial: '2,5', costo: '5,50' });
    await expect(app.fila('Rocoto')).toContainText('2.5 kg');
    expect(await app.sql("SELECT stock_inicial, costo_centimos FROM insumos WHERE nombre='Rocoto'")).toEqual([{ stock_inicial: 2500, costo_centimos: 550 }]);
  });

  for (const [n, valor] of [['negativo', '-3'], ['texto', 'abc'], ['vacío', '']])
    test(`CP-02 Rechazar contenido ${n}`, async ({ app }) => {
      await app.registrarInsumo({ nombre: 'Rocoto', inicial: valor });
      await expect(app.error).toContainText('El contenido actual debe ser un número');
      expect(await app.sql("SELECT 1 FROM insumos WHERE nombre='Rocoto'")).toEqual([]);
    });

  test('CP-03 Rechazar nombre repetido sin distinguir mayúsculas', async ({ app }) => {
    await app.registrarInsumo({ nombre: 'ARROZ', inicial: '1' });
    await expect(app.error).toContainText('Ya existe un insumo con ese nombre');
  });

  test('CP-04 No eliminar un insumo usado en una receta', async ({ app }) => {
    await app.seccion('Insumos');
    await app.fila('Lomo fino').getByRole('button', { name: 'Editar' }).click();
    await app.enDialogo('Eliminar insumo').click();
    await expect(app.error).toContainText('Lomo saltado');
  });
});
