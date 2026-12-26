import { test, expect } from '../utilidades/fixtures';

test('CP-27 Ninguna pantalla se desborda en el celular', async ({ app }) => {
  const ancho = () => app.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  for (const s of ['Insumos', 'Inventario diario', 'Platillos', 'Pedidos y pagos', 'Compras', 'Consultas a proveedores', 'Usuarios', 'Permisos', 'Vales', 'Consultas SQL', 'Ajustes']) {
    await app.seccion(s);
    expect.soft(await ancho(), s).toBe(0);
  }
  for (const p of ['Cliente', 'Cocinero', 'Proveedor', 'Mensajes'] as const) {
    await app.perfil(p);
    expect.soft(await ancho(), p).toBe(0);
  }
});
