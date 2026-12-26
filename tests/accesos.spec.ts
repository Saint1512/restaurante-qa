import { test, expect } from '../utilidades/fixtures';
import type { App } from '../paginas/App';

const perfiles = (app: App) => app.page.getByRole('navigation', { name: 'Perfil' }).getByRole('button');

test.describe('Clientes: registro con código', () => {
  test('CP-31 Crear cuenta con correo y entrar solo a la carta', async ({ app }) => {
    await app.salir();
    await app.registrar('Cliente', 'Valeria', 'Valeria@Example.com');
    await expect(app.boton('Salir')).toBeVisible();
    await expect(app.page.getByRole('heading', { name: '¿Qué se te antoja hoy?' })).toBeVisible();
    await expect(perfiles(app)).toHaveCount(0);
    expect(await app.cuenta('valeria@example.com')).toMatchObject({ rol: 'cliente', estado: 'activo', canal: 'correo' });
  });

  test('CP-32 Crear cuenta con WhatsApp y volver a ingresar', async ({ app }) => {
    await app.salir();
    await app.abrirRegistro('Cliente');
    await app.enDialogo('WhatsApp').click();
    await app.campo('Nombre').fill('Valeria');
    await app.campo('Celular (9 dígitos)').fill('812345678');
    await app.enDialogo('Enviar código').click();
    await expect(app.error).toContainText('9 dígitos y empezar en 9');
    await app.campo('Celular (9 dígitos)').fill('+51 900 000 123');
    await app.enDialogo('Enviar código').click();
    await expect(app.dialogo).toContainText('por WhatsApp a 900000123');
    await app.completarCodigo();
    await app.salir();
    await app.boton('Ingresar').click();
    await app.enDialogo('WhatsApp').click();
    await app.campo('Celular (9 dígitos)').fill('900000123');
    await app.enDialogo('Enviar código').click();
    await app.completarCodigo();
    await expect(app.page.locator('#sesion')).toContainText('Valeria');
  });

  test('CP-33 Cinco códigos incorrectos bloquean el ingreso', async ({ app }) => {
    await app.salir();
    await app.boton('Ingresar').click();
    await app.campo('Correo').fill('ana@example.com');
    await app.enDialogo('Enviar código').click();
    const bueno = await app.dialogo.locator('#codsim').innerText();
    await app.campo('Código de 6 dígitos').fill(bueno === '000000' ? '111111' : '000000');
    for (const resta of ['4 intentos', '3 intentos', '2 intentos', '1 intento', 'Superaste']) {
      await app.enDialogo('Verificar').click();
      await expect(app.error).toContainText(resta);
    }
    await app.campo('Código de 6 dígitos').fill(bueno);
    await app.enDialogo('Verificar').click();
    await expect(app.error).toContainText('Superaste los 5 intentos');
  });

  test('CP-34 El código vence a los 5 minutos y el reenvío espera 30 segundos', async ({ app }) => {
    await app.page.clock.install();
    await app.salir();
    await app.boton('Ingresar').click();
    await app.campo('Correo').fill('ana@example.com');
    await app.enDialogo('Enviar código').click();
    await app.enDialogo('Enviar otro código').click();
    await expect(app.error).toContainText('segundos para pedir otro código');
    await app.page.clock.fastForward('05:01');
    await app.completarCodigo();
    await expect(app.error).toContainText('El código venció');
    await app.enDialogo('Enviar otro código').click();
    await app.completarCodigo();
    await expect(app.boton('Salir')).toBeVisible();
  });

  test('CP-35 Pedir sin cuenta: ingresa y sigue en el pago', async ({ app }) => {
    await app.salir();
    await app.agregar('Lomo saltado');
    await app.irAPagar('Ana');
    await app.enDialogo('Cliente').click();
    await expect(app.dialogo).toContainText('¿Cómo quieres pagar?');
    await app.enDialogo('Efectivo').click();
    await app.enDialogo('Enviar pedido').click();
    await expect(app.dialogo).toBeHidden();
    await expect(app.page.getByText('Pedido 7, S/ 34.00')).toBeVisible();
  });
});

test.describe('Cocineros: aprobación obligatoria', () => {
  test('CP-36 No entra hasta que el administrador aprueba', async ({ app }) => {
    await app.salir();
    await app.registrar('Cocinero', 'Bruno', 'bruno@example.com');
    await expect(app.dialogo).toContainText('Tu cuenta espera aprobación');
    await app.enDialogo('Entendido').click();
    await expect(app.boton('Salir')).toHaveCount(0);

    await app.entrarEjemplo('Superusuario');
    await app.seccion('Usuarios');
    await app.page.locator('.it').filter({ hasText: 'Bruno' }).getByRole('button', { name: 'Aprobar' }).click();
    await expect(app.fila('Bruno')).toContainText('Activa');
    expect(await app.cuenta('bruno@example.com')).toMatchObject({ estado: 'activo', decidido_por: 'ejsuper' });

    await app.salir();
    await app.ingresar('bruno@example.com');
    await expect(app.page.getByRole('heading', { name: 'Pedidos en cocina' })).toBeVisible();
  });

  test('CP-37 Denegar rechaza la cuenta y bloquea otro registro', async ({ app }) => {
    await app.seccion('Usuarios');
    await app.page.locator('.it').filter({ hasText: 'Elena' }).getByRole('button', { name: 'Denegar' }).click();
    await app.enDialogo('Denegar cuenta').click();
    await expect(app.error).toContainText('Escribe el motivo');
    await app.campo('Motivo').fill('No trabaja aquí');
    await app.enDialogo('Denegar cuenta').click();
    await expect(app.fila('Elena')).toContainText('Rechazada');

    await app.salir();
    await app.ingresar('elena@example.com');
    await expect(app.dialogo).toContainText('Motivo: No trabaja aquí');
    await app.enDialogo('Entendido').click();
    await app.abrirRegistro('Cocinero');
    await app.campo('Nombre').fill('Elena');
    await app.campo('Correo').fill('elena@example.com');
    await app.enDialogo('Enviar código').click();
    await expect(app.error).toContainText('cuenta rechazada');
  });
});

test.describe('Proveedores: RUC y datos comerciales', () => {
  const llenar = async (app: App, ruc: string, comercial: string) => {
    await app.campo('RUC (11 dígitos)').fill(ruc);
    await app.campo('Razón social').fill('Verduras de Prueba S.A.C.');
    await app.campo('Nombre comercial').fill(comercial);
    await app.dialogo.getByLabel('Verduras y frutas').check();
    await app.campo('Persona de contacto').fill('Inés');
    await app.campo('Correo').fill('ines@example.com');
    await app.enDialogo('Enviar código').click();
  };

  for (const [n, ruc, msg] of [
    ['de 10 dígitos', '2000000002', 'El RUC no es válido'],
    ['con dígito verificador incorrecto', '20000000029', 'El RUC no es válido'],
    ['con prefijo inexistente', '30000000028', 'El RUC no es válido'],
    ['ya registrado', '20000000010', 'Ya existe una cuenta con ese RUC'],
  ])
    test(`CP-38 Rechazar RUC ${n}`, async ({ app }) => {
      await app.salir();
      await app.abrirRegistro('Proveedor');
      await llenar(app, ruc, 'Verduras de Prueba');
      await expect(app.error).toContainText(msg);
    });

  test('CP-39 Registro válido: ve su RUC y no puede elegir otro proveedor', async ({ app }) => {
    await app.salir();
    await app.abrirRegistro('Proveedor');
    await llenar(app, '20000000028', 'Verduras de Prueba');
    await app.completarCodigo();
    await expect(app.page.getByText('RUC 20000000028')).toBeVisible();
    await expect(app.page.locator('#prov')).toHaveCount(0);
    expect(await app.cuenta('ines@example.com')).toMatchObject({ rol: 'proveedor', ruc: '20000000028', razon_social: 'Verduras de Prueba S.A.C.' });
  });

  test('CP-40 Usar el nombre de un proveedor existente exige confirmación', async ({ app }) => {
    await app.salir();
    await app.abrirRegistro('Proveedor');
    await llenar(app, '20000000028', 'mercado central');
    await app.completarCodigo();
    await expect(app.page.getByText('Un administrador debe confirmar que eres tú')).toBeVisible();
    await app.entrarEjemplo('Superusuario');
    await app.seccion('Usuarios');
    await app.boton('Confirmar que es el mismo').click();
    await app.salir();
    await app.ingresar('ines@example.com');
    await expect(app.page.getByRole('heading', { name: 'Por atender (0)' })).toBeVisible();
  });
});

test.describe('Administradores y permisos', () => {
  test('CP-41 El superusuario crea un administrador, que no puede crear otros', async ({ app }) => {
    await app.seccion('Usuarios');
    await app.boton('Crear cuenta').click();
    await app.lista('Rol').selectOption('admin');
    await app.campo('Nombre').fill('Lucas');
    await app.campo('Correo').fill('lucas@example.com');
    await app.enDialogo('Crear cuenta').click();
    await expect(app.fila('Lucas')).toContainText('Administrador');
    await app.salir();
    await app.ingresar('lucas@example.com');
    await app.seccion('Usuarios');
    await expect(app.fila('Superusuario').getByRole('button')).toHaveCount(0);
    await app.boton('Crear cuenta').click();
    await expect(app.lista('Rol').locator('option')).toHaveText(['Cliente', 'Cocinero', 'Proveedor']);
  });

  test('CP-42 Dar un permiso a un rol lo aplica a sus cuentas', async ({ app }) => {
    await app.seccion('Permisos');
    await app.page.locator('.chips').getByRole('button', { name: 'Cocinero' }).click();
    await app.page.getByLabel('Gestionar insumos').check();
    await expect(app.page.getByText('Permiso actualizado para cocinero')).toBeVisible();
    await app.entrarEjemplo('Cocinero');
    await app.perfil('Administrador');
    await expect(app.boton('Registrar insumo')).toBeVisible();
    await expect(app.boton('Usuarios')).toHaveCount(0);
  });

  test('CP-43 Quitar un permiso a una persona no afecta al rol', async ({ app }) => {
    await app.seccion('Usuarios');
    await app.fila('Marco').getByRole('button', { name: 'Editar permisos' }).click();
    await app.dialogo.getByLabel(/^Registrar mermas/).selectOption('no');
    await app.enDialogo('Guardar permisos').click();
    await expect(app.dialogo).toBeHidden();
    await app.entrarEjemplo('Cocinero');
    await app.seccion('Inventario diario');
    await app.boton('Registrar merma').click();
    await expect(app.page.getByText('No tienes permiso para esa acción.')).toBeVisible();
    await expect(app.dialogo).toBeHidden();
    expect(await app.sql("SELECT COUNT(*) AS n FROM permisos_rol WHERE rol='cocinero' AND permiso='inventario.merma'")).toEqual([{ n: 1 }]);
  });

  test('CP-44 Escribir la dirección de una sección no salta los permisos', async ({ app }) => {
    await app.entrarEjemplo('Cliente');
    await app.page.goto('/#admin-usuarios');
    await expect(app.page.getByRole('heading', { name: 'No tienes acceso a esta sección' })).toBeVisible();
    await app.salir();
    await app.page.goto('/#cocina-pedidos');
    await expect(app.page.getByRole('heading', { name: 'Ingresa para continuar' })).toBeVisible();
  });

  test('CP-45 Forzar un botón ajeno al rol no ejecuta la acción', async ({ app }) => {
    await app.entrarEjemplo('Cliente');
    await app.page.evaluate(() => document.querySelector('main')!.insertAdjacentHTML('beforeend', '<button data-a="borrar">x1</button><button data-a="pagoOk" data-x="ej6">x2</button>'));
    await app.boton('x1').click();
    await expect(app.dialogo).toBeHidden();
    await app.boton('x2').click();
    expect((await app.pedidoDe('Diego')).pago).toBe('verificar');
  });

  test('CP-46 Suspender impide ingresar y cerrar sesión llega a otra pestaña', async ({ app, context }) => {
    await app.entrarEjemplo('Cocinero');
    const otra = await context.newPage();
    await otra.goto('/#cocina-pedidos');
    await expect(otra.getByRole('heading', { name: 'Pedidos en cocina' })).toBeVisible();
    await app.entrarEjemplo('Superusuario');
    await app.seccion('Usuarios');
    await app.fila('Marco').getByRole('button', { name: 'Suspender' }).click();
    await app.campo('Motivo').fill('Vacaciones');
    await app.enDialogo('Suspender cuenta').click();
    await expect(app.fila('Marco')).toContainText('Suspendida');
    await app.salir();
    await expect(otra.getByRole('heading', { name: 'Ingresa para continuar' })).toBeVisible();
    await app.ingresar('marco@example.com');
    await expect(app.dialogo).toContainText('Tu cuenta está suspendida');
  });
});

test('CP-47 Sin datos, lo primero es crear al superusuario', async ({ page }) => {
  await page.route('https://fonts.g*/**', r => r.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Crear superusuario' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Nombre', { exact: true }).fill('Dueña');
  await d.getByLabel('Correo', { exact: true }).fill('duena@example.com');
  await d.getByRole('button', { name: 'Enviar código' }).click();
  await d.getByLabel('Código de 6 dígitos').fill(await d.locator('#codsim').innerText());
  await d.getByRole('button', { name: 'Verificar' }).click();
  await expect(page.getByRole('heading', { name: 'Empecemos por tu almacén' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Perfil' }).getByRole('button')).toHaveCount(5);
});
