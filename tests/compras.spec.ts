import { test, expect } from '../utilidades/fixtures';
import type { App } from '../paginas/App';

async function enviarYRecibir(app: App, recibido: string) {
  await app.perfil('Proveedor');
  await app.lista('Proveedor').selectOption('Pesquera del Puerto');
  await app.boton('Confirmar envío').click();
  await app.enDialogo('Confirmar envío').click();
  await expect(app.dialogo).toBeHidden();
  const trasEnvio = await app.stock('Pescado blanco');
  await app.perfil('Administrador');
  await app.seccion('Compras');
  await app.boton('Recibir').click();
  await app.campo('Recibido de Pescado blanco en kg').fill(recibido);
  await app.enDialogo('Ingresar al almacén').click();
  return trasEnvio;
}

test.describe('Compras a proveedores', () => {
  test('CP-20 El stock sube al recibir, no al enviar', async ({ app }) => {
    const antes = await app.stock('Pescado blanco');
    const trasEnvio = await enviarYRecibir(app, '4.8');
    expect(trasEnvio).toBe(antes);
    await expect(app.dialogo).toBeHidden();
    expect(await app.stock('Pescado blanco')).toBe(antes + 4800);
  });

  test('CP-21 No aceptar una recepción mayor a lo enviado (DEF-01)', async ({ app }) => {
    const antes = await enviarYRecibir(app, '8');
    await expect(app.error).toContainText('No puedes recibir más de lo enviado de Pescado blanco: 5 kg');
    expect(await app.stock('Pescado blanco')).toBe(antes);
    // La misma ventana permite corregir, incluido el límite exacto
    await app.campo('Recibido de Pescado blanco en kg').fill('5');
    await app.enDialogo('Ingresar al almacén').click();
    await expect(app.dialogo).toBeHidden();
    expect(await app.stock('Pescado blanco')).toBe(antes + 5000);
    expect(await app.sql('SELECT * FROM compra_detalle WHERE cantidad_recibida > cantidad')).toEqual([]);
  });
});
