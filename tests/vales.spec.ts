import { test, expect } from '../utilidades/fixtures';
import type { App } from '../paginas/App';

async function pagarConVale(app: App, platillo: string, vale: string | RegExp) {
  await app.agregar(platillo);
  await app.irAPagar('Ana');
  const opcion = await app.lista('Vale de descuento').locator('option').filter({ hasText: vale }).getAttribute('value');
  await app.lista('Vale de descuento').selectOption(opcion!);
}

test.describe('Vales de descuento', () => {
  test.beforeEach(({ app }) => app.entrarEjemplo('Cliente'));

  test('CP-48 Aplicar 10 % y registrar total, descuento y dueño', async ({ app }) => {
    await pagarConVale(app, 'Lomo saltado', 'BIENVENIDA10');
    await expect(app.dialogo).toContainText('Descuento −S/ 3.40');
    await expect(app.dialogo.locator('.tot')).toHaveText('S/ 30.60');
    await app.enDialogo('Tarjeta').click();
    await app.enDialogo('Simular pago aprobado').click();
    await expect(app.dialogo).toBeHidden();
    expect(await app.pedidoDe('Ana')).toMatchObject({ total_centimos: 3060, descuento_centimos: 340, cliente_id: 'ejcli' });
    await expect(app.page.locator('main').getByText('BIENVENIDA10'), 'ya usado, no se ofrece otra vez').toHaveCount(0);
  });

  test('CP-49 Bajo la compra mínima el vale no se puede elegir', async ({ app }) => {
    await app.agregar('Lomo saltado');
    await app.agregar('Chicha morada');
    await app.platillo('Lomo saltado').getByRole('button', { name: 'Quitar uno' }).click();
    await app.irAPagar('Ana');
    const op = app.lista('Vale de descuento').locator('option').filter({ hasText: 'BIENVENIDA10' });
    await expect(op).toHaveAttribute('disabled', '');
    await expect(op).toContainText('compra mínima S/ 30.00');
  });

  test('CP-50 Anular el pedido devuelve el vale', async ({ app }) => {
    await pagarConVale(app, 'Lomo saltado', 'ANA5');
    await app.enDialogo('Efectivo').click();
    await app.enDialogo('Enviar pedido').click();
    await expect(app.dialogo).toBeHidden();
    await expect(app.page.locator('main').getByText('ANA5')).toHaveCount(0);
    await app.entrarEjemplo('Superusuario');
    await app.seccion('Pedidos y pagos');
    await app.fila('Ana').getByRole('button', { name: 'Anular' }).click();
    await app.campo('Motivo').fill('Prueba');
    await app.enDialogo('Anular pedido').click();
    await expect(app.fila('Ana')).toContainText('Anulado');
    await app.entrarEjemplo('Cliente');
    await expect(app.page.locator('main').getByText('ANA5')).toBeVisible();
  });

  test('CP-51 Un vale personal no lo ve otro cliente', async ({ app }) => {
    await expect(app.page.locator('main').getByText('ANA5')).toBeVisible();
    await app.salir();
    await app.registrar('Cliente', 'Valeria', 'valeria@example.com');
    await expect(app.page.locator('main').getByText('BIENVENIDA10')).toBeVisible();
    await expect(app.page.locator('main').getByText('ANA5')).toHaveCount(0);
  });
});

test.describe('Creación de vales', () => {
  for (const [n, d, msg] of [
    ['porcentaje de 91', { tipo: '%', valor: '91', minimo: '10' }, 'entre 1 y 90'],
    ['monto mayor o igual a la compra mínima', { tipo: 'monto', valor: '10', minimo: '10' }, 'mayor que el descuento'],
    ['fecha pasada', { tipo: '%', valor: '10', minimo: '10', vence: '2020-01-01' }, 'fecha de hoy en adelante'],
    ['código repetido', { codigo: 'ana5', tipo: '%', valor: '10', minimo: '10' }, 'Ya existe un vale'],
  ] as const)
    test(`CP-52 Rechazar vale con ${n}`, async ({ app }) => {
      const v = { codigo: 'PRUEBA', vence: '', ...d };
      await app.seccion('Vales');
      await app.boton('Crear vale').click();
      await app.campo('Código (letras y números)').fill(v.codigo);
      await app.lista('Tipo').selectOption(v.tipo);
      await app.campo('Descuento (% o S/)').fill(v.valor);
      await app.campo('Compra mínima (S/)').fill(v.minimo);
      if (v.vence) await app.campo('Último día válido').fill(v.vence);
      await app.enDialogo('Crear vale').click();
      await expect(app.error).toContainText(msg);
    });
});
