import { test, expect } from '../utilidades/fixtures';

test.describe('Pedidos y pagos', () => {
  test('CP-11 Flujo completo: pedir, pagar con Yape, cocinar y entregar', async ({ app }) => {
    const antes = await app.stock('Lomo fino');
    await app.perfil('Cliente');
    await app.agregar('Lomo saltado', 2);
    await app.boton('Ver mi pedido').click();
    await expect(app.dialogo).toContainText('S/ 68.00');
    await app.enDialogo('Seguir eligiendo').click();
    await app.irAPagar('Valeria', '4');
    await app.pagarConYape('55512345');
    await expect(app.dialogo).toBeHidden();
    expect(await app.stock('Lomo fino')).toBe(antes - 360);
    expect(await app.pedidoDe('Valeria')).toMatchObject({ total_centimos: 6800, lugar: 'Mesa 4', pago: 'verificar', numero_operacion: '55512345' });

    await app.perfil('Cocinero');
    await expect(app.comanda('Valeria'), 'cocina no ve pedidos sin pago confirmado').toHaveCount(0);

    await app.perfil('Administrador');
    await app.page.locator('.it').filter({ hasText: 'Valeria' }).getByRole('button', { name: 'Pago confirmado' }).click();
    await app.perfil('Cocinero');
    for (const paso of ['Empezar a preparar', 'Marcar como listo', 'Entregar'])
      await app.comanda('Valeria').getByRole('button', { name: paso }).click();
    await expect(app.comanda('Valeria')).toHaveCount(0);
    expect(await app.pedidoDe('Valeria')).toMatchObject({ estado: 'entregado', pago: 'pagado' });
  });

  test('CP-12 No se puede pedir más de lo que alcanza', async ({ app }) => {
    await app.registrarInsumo({ nombre: 'Rocoto', inicial: '2.5' });
    await app.crearPlatillo({ nombre: 'Rocoto relleno', precio: '20', insumo: 'Rocoto', gramos: '1000' });
    await app.perfil('Cliente');
    await app.agregar('Rocoto relleno', 2);
    await expect(app.platillo('Rocoto relleno').getByRole('button', { name: 'Agregar uno' })).toBeDisabled();
    await expect(app.platillo('Rocoto relleno')).toContainText('No alcanza para más');
  });

  for (const [n, op, msg] of [
    ['repetido', '48220316', 'ya se usó en otro pedido'],
    ['de 5 dígitos', '12345', 'entre 6 y 15 dígitos'],
    ['con letras', '12AB5678', 'entre 6 y 15 dígitos'],
  ])
    test(`CP-13 Rechazar número de operación ${n}`, async ({ app }) => {
      await app.perfil('Cliente');
      await app.agregar('Chicha morada');
      await app.irAPagar('Valeria');
      await app.pagarConYape(op);
      await expect(app.error).toContainText(msg);
      expect((await app.pedidoDe('Valeria')).pago).toBe('esperando');
    });

  test('CP-14 Tarjeta rechazada no crea pedido ni descuenta', async ({ app }) => {
    const antes = await app.stock('Maíz morado');
    await app.perfil('Cliente');
    await app.agregar('Chicha morada');
    await app.irAPagar('Valeria');
    await app.enDialogo('Tarjeta').click();
    await app.enDialogo('Simular rechazo').click();
    await expect(app.error).toContainText('rechazó el pago');
    expect(await app.pedidoDe('Valeria')).toBeUndefined();
    expect(await app.stock('Maíz morado')).toBe(antes);
  });

  test('CP-15 El nombre del cliente es obligatorio', async ({ app }) => {
    await app.perfil('Cliente');
    await app.agregar('Chicha morada');
    await app.irAPagar('   ');
    await expect(app.error).toContainText('Escribe tu nombre');
  });

  test('CP-16 Anular en cola devuelve los insumos', async ({ app }) => {
    const antes = await app.stock('Maíz morado');
    await app.pedirConTarjeta('Chicha morada', 'Valeria');
    expect(await app.stock('Maíz morado')).toBe(antes - 80);
    await app.perfil('Administrador');
    await app.seccion('Pedidos y pagos');
    await app.fila('Valeria').getByRole('button', { name: 'Anular' }).click();
    await app.campo('Motivo').fill('Cliente se retiró');
    await app.enDialogo('Anular pedido').click();
    await expect(app.fila('Valeria')).toContainText('Anulado');
    expect(await app.stock('Maíz morado')).toBe(antes);
  });

  test('CP-17 Anular en preparación no devuelve los insumos', async ({ app }) => {
    const antes = await app.stock('Papa amarilla');
    await app.seccion('Pedidos y pagos');
    await app.fila('Jorge').getByRole('button', { name: 'Anular' }).click();
    await app.campo('Motivo').fill('Cliente se retiró');
    await app.enDialogo('Anular pedido').click();
    await expect(app.fila('Jorge')).toContainText('Anulado');
    expect(await app.stock('Papa amarilla')).toBe(antes);
  });

  test('CP-18 La reserva de Yape vence a los 10 minutos', async ({ app }) => {
    await app.page.clock.install();
    const antes = await app.stock('Maíz morado');
    await app.perfil('Cliente');
    await app.agregar('Chicha morada');
    await app.irAPagar('Valeria');
    await app.enDialogo('Yape').click();
    await app.enDialogo('Separar y pagar con Yape').click();
    await expect(app.dialogo).toContainText('Paga tu pedido');
    await app.page.clock.fastForward('09:00');
    expect(await app.stock('Maíz morado')).toBe(antes - 80);
    await app.page.clock.fastForward('02:00');
    expect(await app.stock('Maíz morado')).toBe(antes);
  });

  test('CP-19 El HTML escrito por el cliente se muestra como texto', async ({ app }) => {
    await app.pedirConTarjeta('Chicha morada', '<img src=x onerror=alert(1)>');
    await app.perfil('Cocinero');
    await expect(app.comanda('<img src=x onerror=alert(1)>')).toBeVisible();
    await expect(app.page.locator('main img')).toHaveCount(0);
  });
});
