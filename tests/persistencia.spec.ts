import { test, expect } from '../utilidades/fixtures';

test('CP-30 Los datos se conservan al recargar y llegan a otra pestaña', async ({ app, context }) => {
  await app.pedirConTarjeta('Chicha morada', 'Valeria');
  await app.page.reload();
  await app.perfil('Cocinero');
  await expect(app.comanda('Valeria')).toBeVisible();

  const otra = await context.newPage();
  await otra.goto('/#cocina-pedidos');
  await expect(otra.getByRole('article').filter({ hasText: 'Valeria' })).toBeVisible();
  await app.comanda('Valeria').getByRole('button', { name: 'Empezar a preparar' }).click();
  await expect(otra.getByRole('article').filter({ hasText: 'Valeria' }).getByRole('button', { name: 'Marcar como listo' })).toBeVisible();
});
