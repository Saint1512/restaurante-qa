import { test, expect } from '../utilidades/fixtures';
import type { App } from '../paginas/App';

async function proponer(app: App, nombre: string, falta?: { nombre: string; categoria: string; gramos: string }) {
  await app.seccion('Recetas');
  await app.boton('Proponer receta').click();
  await app.campo('Nombre').fill(nombre);
  await app.campo('Precio sugerido (S/)').fill('25');
  await app.campo('Insumo 1').selectOption({ label: 'Arroz' });
  await app.campo('Cantidad 1').fill('150');
  if (falta) {
    await app.enDialogo('Agregar insumo que falta').click();
    await app.campo('Producto').fill(falta.nombre);
    await app.dialogo.locator('#m-fc0').selectOption(falta.categoria);
    await app.campo('Por porción').fill(falta.gramos);
  }
  await app.enDialogo('Enviar para aprobar').click();
}

test.describe('Recetas propuestas por cocineros', () => {
  test('CP-53 Una propuesta no llega a la carta hasta que se aprueba', async ({ app }) => {
    await app.entrarEjemplo('Cocinero');
    await proponer(app, 'Arroz de prueba');
    await expect(app.propuesta('Arroz de prueba')).toContainText('Por aprobar');
    await app.entrarEjemplo('Cliente');
    await expect(app.platillo('Lomo saltado')).toBeVisible();
    await expect(app.platillo('Arroz de prueba')).toHaveCount(0);

    await app.entrarEjemplo('Superusuario');
    await app.seccion('Platillos');
    await app.propuesta('Arroz de prueba').getByRole('button', { name: 'Aprobar' }).click();
    await expect(app.platillo('Arroz de prueba')).toContainText('Precio S/ 25.00');
    await app.entrarEjemplo('Cliente');
    await expect(app.platillo('Arroz de prueba')).toBeVisible();
    expect(await app.sql("SELECT estado, autor_id, decidido_por FROM platillos WHERE nombre='Arroz de prueba'")).toEqual([{ estado: 'aprobada', autor_id: 'ejcoci', decidido_por: 'ejsuper' }]);
  });

  test('CP-54 Denegar exige motivo; el cocinero corrige y reenvía', async ({ app }) => {
    await app.seccion('Platillos');
    await app.propuesta('Tacu tacu con lomo').getByRole('button', { name: 'Denegar' }).click();
    await app.enDialogo('Denegar receta').click();
    await expect(app.error).toContainText('Escribe el motivo');
    await app.campo('Motivo').fill('Baja el gramaje de lomo');
    await app.enDialogo('Denegar receta').click();
    await app.entrarEjemplo('Cocinero');
    await app.seccion('Recetas');
    await expect(app.propuesta('Tacu tacu con lomo')).toContainText('Motivo: Baja el gramaje de lomo');
    await app.propuesta('Tacu tacu con lomo').getByRole('button', { name: 'Corregir y reenviar' }).click();
    await app.campo('Cantidad 2').fill('120');
    await app.enDialogo('Enviar para aprobar').click();
    await expect(app.propuesta('Tacu tacu con lomo')).toContainText('Por aprobar');
    await expect(app.propuesta('Tacu tacu con lomo')).toContainText('Lomo fino 120 g');
  });

  test('CP-55 El cocinero no puede aprobar ni editar la carta', async ({ app }) => {
    await app.entrarEjemplo('Cocinero');
    await app.seccion('Recetas');
    await expect(app.boton('Aprobar')).toHaveCount(0);
    await app.page.evaluate(() => document.querySelector('main')!.insertAdjacentHTML('beforeend', '<button data-a="aprobarR" data-x="ejr1">x1</button><button data-a="platillo" data-x="lomos">x2</button>'));
    await app.boton('x1').click();
    await expect(app.page.getByText('No tienes permiso para esa acción.')).toBeVisible();
    await app.boton('x2').click();
    await app.campo('Precio sugerido (S/)').fill('1');
    await app.enDialogo('Enviar para aprobar').click();
    await expect(app.error).toContainText('Solo puedes cambiar tus propuestas');
    expect(await app.sql("SELECT nombre, estado, precio_centimos FROM platillos WHERE id IN ('ejr1','lomos') ORDER BY id")).toEqual([
      { nombre: 'Tacu tacu con lomo', estado: 'pendiente', precio_centimos: 3200 }, { nombre: 'Lomo saltado', estado: 'aprobada', precio_centimos: 3400 }]);
  });
});

test.describe('Insumos que faltan y proveedores por categoría', () => {
  test('CP-56 Del insumo que falta a la receta aprobada', async ({ app }) => {
    await app.entrarEjemplo('Cocinero');
    await proponer(app, 'Arroz con pulpo', { nombre: 'Pulpo', categoria: 'Pescados y mariscos', gramos: '180' });
    await expect(app.page.getByText('Consulta enviada a 1 proveedor')).toBeVisible();
    await expect(app.propuesta('Arroz con pulpo')).toContainText('Esperando insumos');

    await app.entrarEjemplo('Proveedor');
    await app.seccion('Consultas de stock');
    const consulta = app.page.locator('section.it').filter({ hasText: 'Pulpo' });
    await consulta.getByRole('button', { name: 'Responder' }).click();
    await app.enDialogo('Enviar respuesta').click();
    await expect(app.error).toContainText('Indica si tienes Pulpo');
    await app.lista('¿Lo tienes').selectOption('si');
    await app.campo('Precio por kg (S/)').fill('45');
    await app.enDialogo('Enviar respuesta').click();
    await expect(consulta).toContainText('Respondida');

    await app.entrarEjemplo('Superusuario');
    await app.seccion('Platillos');
    await expect(app.propuesta('Arroz con pulpo').getByRole('button', { name: 'Aprobar' })).toBeDisabled();
    await app.seccion('Consultas a proveedores');
    await app.page.locator('section.it').filter({ hasText: 'Pulpo' }).getByRole('button', { name: 'Registrar insumo' }).click();
    await expect(app.campo('Nombre')).toHaveValue('Pulpo');
    await expect(app.campo('Costo por kg, L o und (S/)')).toHaveValue('45');
    await app.campo('Stock mínimo (kg, L o und)').fill('1');
    await app.enDialogo('Guardar insumo').click();
    await expect(app.dialogo).toBeHidden();
    await app.seccion('Platillos');
    await app.propuesta('Arroz con pulpo').getByRole('button', { name: 'Aprobar' }).click();
    await expect(app.platillo('Arroz con pulpo')).toContainText('Alcanza para 0');
    expect(await app.sql("SELECT i.nombre, i.categoria, r.cantidad FROM recetas r JOIN insumos i ON i.id=r.insumo_id JOIN platillos p ON p.id=r.platillo_id WHERE p.nombre='Arroz con pulpo' AND i.nombre='Pulpo'")).toEqual([{ nombre: 'Pulpo', categoria: 'Pescados y mariscos', cantidad: 180 }]);
  });

  test('CP-57 La consulta solo llega a la categoría correcta', async ({ app }) => {
    await app.entrarEjemplo('Cocinero');
    await app.seccion('Consultas a proveedores');
    await app.boton('Consultar stock').click();
    await app.campo('Producto').fill('Vino tinto');
    await app.dialogo.locator('#m-fc0').selectOption('Bebidas');
    await app.campo('Cantidad').fill('2');
    await app.dialogo.locator('#m-fb0').selectOption('ml');
    await app.enDialogo('Enviar a proveedores').click();
    await expect(app.page.locator('main').getByText('No hay proveedores activos en esta categoría.')).toBeVisible();
    await app.entrarEjemplo('Proveedor');
    await app.seccion('Consultas de stock');
    await expect(app.page.getByText('Camarones')).toBeVisible();
    await expect(app.page.getByText('Vino tinto')).toHaveCount(0);
  });

  test('CP-58 Rechazar en la consulta un insumo que ya existe', async ({ app }) => {
    await app.entrarEjemplo('Cocinero');
    await proponer(app, 'Doble arroz', { nombre: 'papa AMARILLA', categoria: 'Verduras y frutas', gramos: '50' });
    await expect(app.error).toContainText('ya está en la lista de insumos');
    expect(await app.sql("SELECT 1 FROM platillos WHERE nombre='Doble arroz'")).toEqual([]);
  });

  test('CP-59 Alertas de reposición según las categorías del proveedor', async ({ app }) => {
    await app.entrarEjemplo('Proveedor');
    await app.seccion('Alertas');
    await expect(app.page.locator('main')).toContainText('Faltan al menos 1.2 kg');
    await expect(app.page.getByText('Leche condensada')).toHaveCount(0);
    await app.boton('Editar categorías').click();
    await app.dialogo.getByLabel('Pescados y mariscos').uncheck();
    await app.enDialogo('Guardar categorías').click();
    await expect(app.error).toContainText('Elige al menos una categoría');
    await app.dialogo.getByLabel('Pescados y mariscos').check();
    await app.dialogo.getByLabel('Lácteos y huevos').check();
    await app.enDialogo('Guardar categorías').click();
    await expect(app.page.getByText('Leche condensada')).toBeVisible();
    await expect(app.boton('Alertas').locator('.nb')).toHaveText('2');
  });

  test('CP-60 Registrarse como proveedor exige una categoría', async ({ app }) => {
    await app.salir();
    await app.abrirRegistro('Proveedor');
    await app.campo('RUC (11 dígitos)').fill('20000000028');
    await app.campo('Razón social').fill('Bebidas de Prueba S.A.C.');
    await app.campo('Nombre comercial').fill('Bebidas de Prueba');
    await app.campo('Persona de contacto').fill('Inés');
    await app.campo('Correo').fill('ines@example.com');
    await app.enDialogo('Enviar código').click();
    await expect(app.error).toContainText('Elige al menos una categoría');
  });
});

test.describe('Chat', () => {
  test('CP-61 Conversación entre cocinero y proveedor con aviso de no leído', async ({ app }) => {
    await app.entrarEjemplo('Proveedor');
    const nav = app.page.getByRole('navigation', { name: 'Perfil' }).getByRole('button', { name: 'Mensajes' });
    await expect(nav.locator('.nb')).toHaveText('1');
    await app.abrirChat('Marco');
    await expect(app.page.getByRole('log')).toContainText('envié una consulta por camarones');
    await app.escribir('Sí, <b>10 kg</b>');
    await expect(app.page.getByRole('log')).toContainText('Sí, <b>10 kg</b>');
    await expect(app.page.getByRole('textbox', { name: /^Mensaje para/ })).toHaveValue('');
    await app.perfil('Proveedor');
    await expect(nav.locator('.nb')).toHaveCount(0);
    await app.entrarEjemplo('Cocinero');
    await expect(nav.locator('.nb')).toHaveText('1');
    await app.abrirChat('Raúl');
    await expect(app.page.getByRole('log')).toContainText('Sí, <b>10 kg</b>');
  });

  test('CP-62 Un proveedor no ve a otros proveedores ni a clientes', async ({ app }) => {
    await app.salir();
    await app.abrirRegistro('Proveedor');
    await app.campo('RUC (11 dígitos)').fill('20000000028');
    await app.campo('Razón social').fill('Bebidas de Prueba S.A.C.');
    await app.campo('Nombre comercial').fill('Bebidas de Prueba');
    await app.dialogo.getByLabel('Bebidas').check();
    await app.campo('Persona de contacto').fill('Inés');
    await app.campo('Correo').fill('ines@example.com');
    await app.enDialogo('Enviar código').click();
    await app.completarCodigo();
    await app.perfil('Mensajes');
    await expect(app.page.getByRole('group', { name: 'Contactos' }).locator('b')).toHaveText(['Administración', 'Marco']);
  });

  test('CP-63 Quitar el permiso de chat a una persona la saca de los contactos', async ({ app }) => {
    await app.seccion('Usuarios');
    await app.fila('Raúl').getByRole('button', { name: 'Editar permisos' }).click();
    await app.dialogo.getByLabel(/^Usar el chat/).selectOption('no');
    await app.enDialogo('Guardar permisos').click();
    await expect(app.dialogo).toBeHidden();
    await app.perfil('Mensajes');
    await expect(app.page.getByRole('group', { name: 'Contactos' }).locator('b')).toHaveText(['Marco']);
    await app.entrarEjemplo('Proveedor');
    await expect(app.page.getByRole('button', { name: 'Mensajes' })).toHaveCount(0);
  });

  test('CP-64 Ofrecer reposición abre el chat con el mensaje listo', async ({ app }) => {
    await app.entrarEjemplo('Proveedor');
    await app.seccion('Alertas');
    await app.boton('Ofrecer por chat').click();
    const caja = app.page.getByRole('textbox', { name: 'Mensaje para Administración' });
    await expect(caja).toHaveValue(/puedo reponer Pescado blanco/);
    await app.boton('Enviar').click();
    await expect(app.page.getByRole('log')).toContainText('puedo reponer Pescado blanco');
    expect(await app.sql("SELECT de_id, para_id FROM mensajes WHERE para_id='ejsuper'")).toEqual([{ de_id: 'ejprov', para_id: 'ejsuper' }]);
  });
});
