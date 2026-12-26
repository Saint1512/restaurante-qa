import { test, expect, type Browser } from '@playwright/test';
import { Persona, SITIO, sqlServidor } from '../utilidades/persona';

// Un solo restaurante compartido: cada caso continúa donde quedó el anterior
test.describe.configure({ mode: 'serial' });

let nav: Browser, duena: Persona, ana: Persona, marco: Persona, raul: Persona;
test.beforeAll(async ({ browser, request }) => { nav = browser; await request.get(SITIO + '/pruebas/reiniciar'); });
const it = (p: Persona, t: string) => p.page.locator('.it').filter({ hasText: t });

test('CP-65 Solo el correo autorizado crea al superusuario', async () => {
  const intruso = await Persona.abrir(nav, 'intruso@example.com');
  await intruso.boton('Crear superusuario').click();
  await intruso.campo('Nombre').fill('Intruso');
  await intruso.campo('Correo').fill(intruso.correo);
  await intruso.enDialogo('Enviar código').click();
  await expect(intruso.error).toContainText('no está autorizado');
  expect((await intruso.api('codigo', { para: 'registro', contacto: intruso.correo, datos: { rol: 'cliente', nombre: 'X' } })).error).toContain('todavía no abre');

  duena = await Persona.abrir(nav, 'duena@example.com');
  await duena.boton('Crear superusuario').click();
  await duena.campo('Nombre').fill('Dueña');
  await duena.campo('Correo').fill(duena.correo);
  await duena.enDialogo('Enviar código').click();
  await duena.completarCodigo();
  await expect(duena.page.getByRole('heading', { name: 'Empecemos por tu almacén' })).toBeVisible();
  await duena.boton('Cargar carta de ejemplo').click();
  await expect(duena.page.getByRole('heading', { name: 'Cómo va el día' })).toBeVisible();
  expect((await intruso.api('codigo', { para: 'super', contacto: duena.correo, datos: { nombre: 'X' } })).error).toContain('Ya existe un superusuario');
});

test('CP-66 El código llega por correo, no a la pantalla, y sirve una sola vez', async () => {
  ana = await Persona.abrir(nav, 'ana@example.com');
  await ana.abrirRegistro('Cliente');
  await expect(ana.enDialogo('WhatsApp')).toHaveCount(0);
  await ana.campo('Nombre').fill('Ana');
  await ana.campo('Correo').fill(ana.correo);
  await ana.enDialogo('Enviar código').click();
  await expect(ana.dialogo).toContainText('Enviamos un código a ana@example.com');
  const codigo = await ana.codigoRecibido();
  await expect(ana.dialogo).not.toContainText(codigo);
  expect(JSON.stringify(await sqlServidor(ana, 'SELECT * FROM codigos'))).not.toContain(codigo);
  await ana.campo('Código de 6 dígitos').fill(codigo === '000000' ? '111111' : '000000');
  await ana.enDialogo('Verificar').click();
  await expect(ana.error).toContainText('Te quedan 4 intentos');
  await ana.completarCodigo();
  await expect(ana.boton('Salir')).toBeVisible();
  expect((await ana.api('verificar', { contacto: ana.correo, codigo })).estado).toBe(400);
  const [galleta] = await ana.contexto.cookies();
  expect(galleta).toMatchObject({ name: 'sesion', httpOnly: true, sameSite: 'Lax' });
});

test('CP-67 Cocinero y proveedor se registran; el cocinero espera aprobación', async () => {
  marco = await Persona.abrir(nav, 'marco@example.com');
  await marco.registrar('Cocinero', 'Marco', marco.correo);
  await expect(marco.dialogo).toContainText('Tu cuenta espera aprobación');
  expect((await marco.datos()).yo).toBeNull();
  await duena.seccion('Usuarios');
  await it(duena, 'Marco').getByRole('button', { name: 'Aprobar' }).click(); // aparece sola, sin recargar
  await expect(duena.fila('Marco')).toContainText('Activa');
  await marco.enDialogo('Entendido').click();
  await marco.page.waitForTimeout(500);
  await sqlServidor(marco, "UPDATE codigos SET enviado = now() - interval '1 minute'");
  await marco.ingresar(marco.correo);
  await expect(marco.page.getByRole('heading', { name: 'Pedidos en cocina' })).toBeVisible();

  raul = await Persona.abrir(nav, 'raul@example.com');
  await raul.abrirRegistro('Proveedor');
  await raul.campo('RUC (11 dígitos)').fill('20000000010');
  await raul.campo('Razón social').fill('Mar de Prueba S.A.C.');
  await raul.campo('Nombre comercial').fill('Mar de Prueba');
  await raul.dialogo.getByLabel('Pescados y mariscos').check();
  await raul.campo('Persona de contacto').fill('Raúl');
  await raul.campo('Correo').fill(raul.correo);
  await raul.enDialogo('Enviar código').click();
  await raul.completarCodigo();
  await expect(raul.page.getByRole('heading', { name: 'Solicitudes de compra' })).toBeVisible();
});

test('CP-68 Un pedido recorre tres equipos sin recargar', async () => {
  await ana.agregar('Lomo saltado', 2);
  await ana.boton('Ver mi pedido').click();
  await ana.enDialogo('Continuar al pago').click();
  await expect(ana.enDialogo('Tarjeta'), 'la pasarela simulada no existe en el servidor real').toHaveCount(0);
  await ana.enDialogo('Efectivo').click();
  await ana.enDialogo('Enviar pedido').click();
  await expect(ana.dialogo).toBeHidden();
  await duena.seccion('Pedidos y pagos');
  await it(duena, 'Ana').getByRole('button', { name: 'Cobrado' }).click();
  for (const paso of ['Empezar a preparar', 'Marcar como listo']) await marco.comanda('Ana').getByRole('button', { name: paso }).click();
  await expect(ana.page.locator('.paso .on')).toHaveCount(4, { timeout: 10000 });
  await marco.comanda('Ana').getByRole('button', { name: 'Entregar' }).click();
  await expect(marco.comanda('Ana')).toHaveCount(0);
});

test('CP-69 Chat entre dos equipos y receta aprobada a distancia', async () => {
  await marco.abrirChat('Raúl');
  await marco.escribir('¿Tienes pulpo?');
  await expect(raul.page.locator('.nb').first()).toBeVisible({ timeout: 10000 });
  await raul.abrirChat('Marco');
  await raul.escribir('Sí, llega mañana');
  await expect(marco.page.getByRole('log')).toContainText('Sí, llega mañana', { timeout: 10000 });
  expect(Object.keys((await duena.datos()).datos.mensajes), 'nadie más lee la conversación').toEqual([]);

  await marco.perfil('Cocinero');
  await marco.seccion('Recetas');
  await marco.boton('Proponer receta').click();
  await marco.campo('Nombre').fill('Arroz a la distancia');
  await marco.campo('Precio sugerido (S/)').fill('12');
  await marco.campo('Insumo 1').selectOption({ label: 'Arroz' });
  await marco.campo('Cantidad 1').fill('200');
  await marco.enDialogo('Enviar para aprobar').click();
  await expect(marco.dialogo).toBeHidden();
  await duena.seccion('Platillos');
  await duena.propuesta('Arroz a la distancia').getByRole('button', { name: 'Aprobar' }).click();
  await expect(ana.platillo('Arroz a la distancia')).toBeVisible({ timeout: 10000 });
});

test('CP-70 Un cliente no puede saltarse la pantalla', async () => {
  const yo = (await ana.datos()).yo!, pedido = { cliente: 'Ana', lugar: '', nota: '', items: [{ p: 'lomos', n: 1 }], total: 3400, pago: { metodo: 'efectivo' } };
  const intentos: [string, Parameters<Persona['mandar']>[0], RegExp][] = [
    ['pagar de menos', { op: 'set', col: 'pedidos', id: 'h1', datos: { ...pedido, total: 1 } }, /La carta cambió/],
    ['cantidad negativa', { op: 'set', col: 'pedidos', id: 'h2', datos: { ...pedido, items: [{ p: 'lomos', n: -1 }], total: -3400 } }, /cantidad no válida/],
    ['pago simulado con tarjeta', { op: 'set', col: 'pedidos', id: 'h3', datos: { ...pedido, pago: { metodo: 'tarjeta', estado: 'pagado' } } }, /no está disponible/],
    ['hacerse superusuario', { op: 'upd', col: 'usuarios', id: yo, datos: { super: true, rol: 'admin', estado: 'activo' } }, /No tienes permiso/],
    ['darse permisos', { op: 'upd', col: 'usuarios', id: yo, datos: { con: ['sql.usar'] } }, /No tienes permiso/],
    ['cambiar permisos de su rol', { op: 'set', col: 'config', id: 'permisos', datos: { cliente: ['sql.usar'] } }, /No tienes permiso/],
    ['cambiar el Yape del restaurante', { op: 'set', col: 'config', id: 'general', datos: { nombre: 'X', yape: '999999999' } }, /No tienes permiso/],
    ['bajar un precio', { op: 'upd', col: 'platillos', id: 'lomos', datos: { precio: 1 } }, /Solo puedes cambiar/],
    ['crearse un vale', { op: 'set', col: 'vales', id: 'h4', datos: { codigo: 'GRATIS', tipo: '%', valor: 90 } }, /No tienes permiso/],
    ['borrar todo', { op: 'borrarTodo' }, /No tienes permiso/],
    ['escribir en una colección inventada', { op: 'set', col: '__proto__', id: 'x', datos: {} }, /no es válido/],
    ['usar un id reservado', { op: 'upd', col: 'pedidos', id: '__proto__', datos: { estado: 'anulado' } }, /no es válido/],
    ['usar un id heredado', { op: 'upd', col: 'pedidos', id: 'constructor', datos: { estado: 'anulado' } }, /ya no existe/],
  ];
  for (const [n, op, error] of intentos) { const r = await ana.mandar(op); expect.soft(r.estado, n).toBeGreaterThanOrEqual(400); expect.soft(r.error, n).toMatch(error); }

  // El pago lo decide el servidor aunque el navegador diga «pagado»
  expect((await ana.mandar({ op: 'set', col: 'pedidos', id: 'h9', datos: { ...pedido, pago: { metodo: 'efectivo', estado: 'pagado' }, estado: 'listo', clienteId: 'otro' } })).estado).toBe(200);
  expect((await ana.datos()).datos.pedidos.h9).toMatchObject({ estado: 'nuevo', clienteId: yo, pago: { estado: 'pendiente' } });
  expect((await ana.mandar({ op: 'upd', col: 'pedidos', id: 'h9', datos: { pago: { estado: 'pagado' } } })).error).toContain('No tienes permiso');
});

test('CP-71 Cada persona recibe solo los datos de su trabajo', async () => {
  const anonimo = await (await nav.newContext({ baseURL: SITIO })).request.get('/api/datos').then(r => r.json());
  expect(anonimo.datos.usuarios).toEqual({});
  expect(anonimo.datos.pedidos).toEqual({});
  const c = (await ana.datos()).datos, k = (await marco.datos()).datos, p = (await raul.datos()).datos;
  expect(Object.keys(c.usuarios)).toHaveLength(1);
  expect(Object.values(c.insumos).every(i => i.nombre === '' && i.costo === 0)).toBe(true);
  expect(Object.values(k.usuarios).filter(u => u.contacto)).toHaveLength(1);
  expect(Object.keys(p.pedidos)).toEqual([]);
  expect(Object.values(p.insumos).filter(i => i.nombre).every(i => i.categoria === 'Pescados y mariscos' && i.costo === 0)).toBe(true);
  for (const d of [c, k, p]) expect(JSON.stringify(d)).not.toContain('duena@example.com');
});

test('CP-72 Dos clientes piden a la vez la última porción: solo uno la obtiene', async () => {
  const st = (await duena.mandar({ op: 'set', col: 'conteos', id: 'c1', datos: { lineas: { cond: [0, 100] } } }));
  expect(st.estado).toBe(200);
  const luis = await Persona.abrir(nav, 'luis@example.com');
  await luis.registrar('Cliente', 'Luis', luis.correo);
  await expect(luis.boton('Salir')).toBeVisible();
  const d = { cliente: 'x', items: [{ p: 'susp', n: 1 }], total: 1400, pago: { metodo: 'efectivo' } };
  const r = await Promise.all([ana.mandar({ op: 'set', col: 'pedidos', id: 'u1', datos: d }), luis.mandar({ op: 'set', col: 'pedidos', id: 'u2', datos: d })]);
  expect(r.map(x => x.estado).sort()).toEqual([200, 400]);
  expect(r.find(x => x.estado === 400)!.error).toContain('Se agotó un insumo');
});

test('CP-76 Datos con tipo equivocado no entran a la base', async () => {
  const r = { nombre: 'Prueba tipos', precio: 1000, categoria: 'Fondos', faltan: [] };
  for (const [n, receta] of [['cantidad como texto', [{ i: 'arroz', q: '5' }]], ['cantidad como lista', [{ i: 'arroz', q: [5] }]], ['insumo inexistente', [{ i: 'toString', q: 5 }]], ['línea vacía', [null]]] as const)
    expect.soft((await duena.mandar({ op: 'set', col: 'platillos', id: 'pt', datos: { ...r, receta } })).estado, n).toBe(400);
  expect.soft((await duena.mandar({ op: 'set', col: 'conteos', id: 'ct', datos: { lineas: { arroz: [0, '100'] } } })).estado).toBe(400);
  expect.soft((await duena.mandar({ op: 'set', col: 'insumos', id: 'it', datos: { nombre: 'X', base: 'g', inicial: 1.5, minimo: 0, costo: 0, categoria: 'Otros' } })).estado).toBe(400);
  expect(await sqlServidor(duena, "SELECT id FROM documentos WHERE id IN ('pt','ct','it')")).toEqual([]);
});

test('CP-77 El administrador ejecuta SQL con las cabeceras de seguridad activas', async () => {
  await duena.seccion('Consultas SQL');
  await duena.editorSql.fill("SELECT COUNT(*) || ' insumos' AS n FROM insumos");
  await duena.boton('Ejecutar').click();
  await expect(duena.page.getByRole('cell', { name: '22 insumos' })).toBeVisible();
  expect(Persona.errores).toEqual([]);
});

test('CP-78 Insumo que falta: consulta, compra y recepción entre tres equipos', async () => {
  await marco.perfil('Cocinero');
  await marco.seccion('Recetas');
  await marco.boton('Proponer receta').click();
  await marco.campo('Nombre').fill('Arroz con pulpo');
  await marco.campo('Precio sugerido (S/)').fill('35');
  await marco.campo('Insumo 1').selectOption({ label: 'Arroz' });
  await marco.campo('Cantidad 1').fill('150');
  await marco.enDialogo('Agregar insumo que falta').click();
  await marco.campo('Producto').fill('Pulpo');
  await marco.dialogo.locator('#m-fc0').selectOption('Pescados y mariscos');
  await marco.campo('Por porción').fill('180');
  await marco.enDialogo('Enviar para aprobar').click();
  await expect(marco.page.getByText('Consulta enviada a 1 proveedor')).toBeVisible();

  await raul.perfil('Proveedor');
  await raul.seccion('Consultas de stock');
  await raul.page.locator('section.it').filter({ hasText: 'Pulpo' }).getByRole('button', { name: 'Responder' }).click();
  await raul.lista('¿Lo tienes').selectOption('si');
  await raul.campo('Precio por kg (S/)').fill('45');
  await raul.enDialogo('Enviar respuesta').click();
  await expect(raul.dialogo).toBeHidden();

  await duena.seccion('Consultas a proveedores');
  await duena.page.locator('section.it').filter({ hasText: 'Pulpo' }).getByRole('button', { name: 'Registrar insumo' }).click();
  await duena.campo('Stock mínimo (kg, L o und)').fill('1');
  await duena.enDialogo('Guardar insumo').click();
  await expect(duena.dialogo).toBeHidden();
  await duena.seccion('Platillos');
  await duena.propuesta('Arroz con pulpo').getByRole('button', { name: 'Aprobar' }).click();
  await expect(duena.platillo('Arroz con pulpo')).toContainText('Alcanza para 0');

  await duena.seccion('Compras');
  await duena.boton('Nueva solicitud').click();
  await duena.lista('Proveedor').selectOption('Mar de Prueba');
  await duena.dialogo.getByLabel(/^Pulpo/).fill('9');
  await duena.enDialogo('Enviar solicitud').click();
  await expect(duena.dialogo).toBeHidden();
  await raul.seccion('Solicitudes');
  await raul.boton('Confirmar envío').click();
  await raul.dialogo.getByLabel(/Costo|costo|Precio/).first().fill('50');
  await raul.enDialogo('Confirmar envío').click();
  await expect(raul.dialogo).toBeHidden();
  await duena.boton('Recibir').click();
  await duena.campo('Recibido de Pulpo en kg').fill('4.5');
  await duena.enDialogo('Ingresar al almacén').click();
  await expect(duena.dialogo).toBeHidden();
  const [pulpo] = Object.values((await duena.datos()).datos.insumos).filter(i => i.nombre === 'Pulpo');
  expect(pulpo.costo, 'el costo pasa a ser el de la compra').toBe(5000);
  await duena.seccion('Platillos');
  await expect(duena.platillo('Arroz con pulpo')).toContainText('Alcanza para 25'); // 4500 g / 180 g
  await expect(ana.platillo('Arroz con pulpo').getByRole('button', { name: 'Agregar uno' })).toBeEnabled();
});

test('CP-79 Yape con vale: el cliente avisa y el administrador verifica', async () => {
  expect((await duena.mandar({ op: 'set', col: 'config', id: 'general', datos: { nombre: 'Restaurante de prueba', yape: '900000001', plin: '', titular: 'Dueña' } })).estado).toBe(200);
  await duena.seccion('Vales');
  await duena.boton('Crear vale').click();
  await duena.campo('Código (letras y números)').fill('DIEZ');
  await duena.lista('Tipo').selectOption('%');
  await duena.campo('Descuento (% o S/)').fill('10');
  await duena.campo('Compra mínima (S/)').fill('10');
  await duena.campo('Usos en total').fill('1');
  await duena.enDialogo('Crear vale').click();
  await expect(duena.dialogo).toBeHidden();

  await expect(ana.page.getByText('DIEZ')).toBeVisible({ timeout: 10000 });
  await ana.agregar('Arroz con pulpo');
  await ana.boton('Ver mi pedido').click();
  await ana.enDialogo('Continuar al pago').click();
  await ana.lista('Vale de descuento').selectOption({ index: 1 });
  await ana.pagarConYape('12345678');
  await expect(ana.dialogo).toBeHidden();
  await duena.seccion('Pedidos y pagos');
  await expect(duena.page.locator('main')).toContainText('12345678', { timeout: 10000 });
  const p = Object.values((await duena.datos()).datos.pedidos).find(x => x.pago.op === '12345678')!;
  expect(p).toMatchObject({ total: 3150, descuento: 350, pago: { metodo: 'yape', estado: 'verificar' } });
  expect((await marco.datos()).datos.pedidos[Object.entries((await duena.datos()).datos.pedidos).find(([, x]) => x.pago.op === '12345678')![0]].pago.op, 'cocina no ve la operación').toBe('');
});

test('CP-80 Un permiso retirado se aplica en el equipo de la otra persona', async () => {
  await marco.perfil('Cocinero');
  await marco.seccion('Inventario diario');
  await marco.page.getByLabel('Contado de Arroz', { exact: true }).fill('10');
  await marco.boton('Guardar conteo').click();
  await expect(marco.page.getByText('El conteo de hoy ya está registrado')).toBeVisible();
  await duena.seccion('Usuarios');
  await duena.fila('Marco').getByRole('button', { name: 'Editar permisos' }).click();
  await duena.dialogo.getByLabel(/^Registrar mermas/).selectOption('no');
  await duena.enDialogo('Guardar permisos').click();
  await expect(duena.dialogo).toBeHidden();
  expect((await marco.mandar({ op: 'set', col: 'ajustes', id: 'm1', datos: { i: 'arroz', q: -100, motivo: 'x' } })).error).toContain('No tienes permiso');
});

test('CP-73 Peticiones sin sesión, de otro sitio o repetidas se rechazan', async () => {
  const x = await Persona.abrir(nav, 'nadie@example.com');
  expect((await x.mandar({ op: 'set', col: 'mensajes', id: 'm', datos: {} })).estado).toBe(401);
  expect((await ana.api('escribir', { ops: [] }, 'https://malo.example')).estado).toBe(403);
  await sqlServidor(x, "UPDATE codigos SET enviado = now() - interval '1 minute'");
  expect((await x.api('codigo', { para: 'ingresar', contacto: ana.correo })).estado).toBe(200);
  expect((await x.api('codigo', { para: 'ingresar', contacto: ana.correo })).error).toMatch(/Espera \d+ segundos/);
  for (let i = 0; i < 5; i++) await x.api('verificar', { contacto: ana.correo, codigo: 'abcdef' });
  expect((await x.api('verificar', { contacto: ana.correo, codigo: await x.codigoRecibido(ana.correo) })).error).toContain('superaste los 5 intentos');
  const falla = await x.api('codigo', { para: 'registro', contacto: 'falla@example.com', datos: { rol: 'cliente', nombre: 'F' } });
  expect(falla).toMatchObject({ estado: 502, error: expect.stringContaining('No se pudo enviar el correo') });
});

test('CP-74 Suspender corta el acceso en el equipo de la otra persona', async () => {
  await duena.seccion('Usuarios');
  await duena.fila('Marco').getByRole('button', { name: 'Suspender' }).click();
  await duena.campo('Motivo').fill('Vacaciones');
  await duena.enDialogo('Suspender cuenta').click();
  await expect(marco.boton('Salir')).toHaveCount(0, { timeout: 10000 });
  expect((await marco.mandar({ op: 'set', col: 'conteos', id: 'z', datos: { lineas: { arroz: [0, 1] } } })).estado).toBe(401);
});

test('CP-75 Salir invalida la sesión en el servidor', async () => {
  const [g] = await ana.contexto.cookies();
  await ana.boton('Salir').click();
  await expect(ana.boton('Ingresar')).toBeVisible();
  await ana.contexto.addCookies([g]); // reutilizar la sesión anterior no sirve
  expect((await ana.datos()).yo).toBeNull();
});

test('CP-81 Borrar todo cierra las sesiones y deja el sitio como nuevo', async () => {
  await duena.seccion('Ajustes');
  await duena.boton('Borrar todos los datos').click();
  await duena.campo('Confirmación').fill('BORRAR');
  await duena.enDialogo('Borrar todo').click();
  await expect(duena.boton('Crear superusuario')).toBeVisible();
  expect(await sqlServidor(duena, 'SELECT (SELECT count(*) FROM documentos)::int AS d, (SELECT count(*) FROM sesiones)::int AS s')).toEqual([{ d: 0, s: 0 }]);
  await expect(raul.boton('Crear superusuario')).toBeVisible({ timeout: 10000 });
  expect(Persona.errores).toEqual([]);
});
