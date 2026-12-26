import { expect, type Locator, type Page } from '@playwright/test';
import { consultar } from '../utilidades/base';

export type Perfil = 'Cliente' | 'Cocinero' | 'Proveedor' | 'Administrador' | 'Mensajes';

export class App {
  readonly dialogo: Locator;
  readonly error: Locator;

  constructor(readonly page: Page) {
    this.dialogo = page.getByRole('dialog');
    this.error = this.dialogo.getByRole('alert');
  }

  async abrirConEjemplo() {
    await this.page.goto('/');
    await this.boton('Cargar datos de ejemplo').click();
    await expect(this.page.getByRole('heading', { name: 'Cómo va el día' })).toBeVisible();
  }

  boton(nombre: string) { return this.page.getByRole('button', { name: nombre, exact: true }); }
  enDialogo(nombre: string) { return this.dialogo.getByRole('button', { name: nombre, exact: true }); }
  campo(etiqueta: string) { return this.dialogo.getByLabel(etiqueta, { exact: true }); }
  /** Listas desplegables: su etiqueta también contiene el texto de las opciones. */
  lista(etiqueta: string) { return this.page.getByRole('combobox', { name: new RegExp('^' + etiqueta) }); }
  get editorSql() { return this.page.getByRole('textbox', { name: /^Consulta/ }); }
  fila(texto: string) { return this.page.getByRole('row').filter({ hasText: texto }); }
  comanda(cliente: string) { return this.page.getByRole('article').filter({ hasText: cliente }); }
  platillo(nombre: string) {
    return this.page.getByRole('article').filter({ has: this.page.getByRole('heading', { name: nombre, exact: true }) });
  }

  async perfil(p: Perfil) {
    await this.page.getByRole('navigation', { name: 'Perfil' }).getByRole('button', { name: p }).click();
  }
  async seccion(nombre: string) { await this.boton(nombre).click(); }

  /* ----- Cuentas ----- */
  async salir() { await this.boton('Salir').click(); }
  async entrarEjemplo(rol: 'Superusuario' | Perfil) {
    if (await this.boton('Salir').isVisible()) await this.salir();
    await this.boton('Ingresar').click();
    await this.enDialogo(rol).click();
    await expect(this.dialogo).toBeHidden();
  }
  async abrirRegistro(rol: 'Cliente' | 'Cocinero' | 'Proveedor') {
    await this.boton('Crear cuenta').click();
    await this.enDialogo(rol).click();
  }
  async completarCodigo() {
    await this.campo('Código de 6 dígitos').fill(await this.dialogo.locator('#codsim').innerText());
    await this.enDialogo('Verificar').click();
  }
  async registrar(rol: 'Cliente' | 'Cocinero', nombre: string, correo: string) {
    await this.abrirRegistro(rol);
    await this.campo('Nombre').fill(nombre);
    await this.campo('Correo').fill(correo);
    await this.enDialogo('Enviar código').click();
    await this.completarCodigo();
  }
  async ingresar(correo: string) {
    await this.page.locator('#sesion').getByRole('button', { name: 'Ingresar', exact: true }).click();
    await this.campo('Correo').fill(correo);
    await this.enDialogo('Enviar código').click();
    await this.completarCodigo();
  }
  async cuenta(correo: string) { return (await this.sql(`SELECT * FROM usuarios WHERE contacto = '${correo}'`))[0]; }

  /* ----- Colaboración ----- */
  propuesta(nombre: string) {
    return this.page.locator('.prop').filter({ has: this.page.getByRole('heading', { name: nombre, exact: true }) });
  }
  async abrirChat(contacto: string) {
    await this.perfil('Mensajes');
    await this.page.getByRole('group', { name: 'Contactos' }).getByRole('button', { name: contacto }).click();
  }
  async escribir(texto: string) {
    await this.page.getByRole('textbox', { name: /^Mensaje para/ }).fill(texto);
    await this.page.keyboard.press('Enter');
  }

  /* ----- Administrador ----- */
  async registrarInsumo(d: { nombre: string; inicial: string; minimo?: string; costo?: string; proveedor?: string }) {
    await this.perfil('Administrador');
    await this.seccion('Insumos');
    await this.boton('Registrar insumo').click();
    await this.campo('Nombre').fill(d.nombre);
    await this.campo('Contenido actual (kg, L o und)').fill(d.inicial);
    await this.campo('Stock mínimo (kg, L o und)').fill(d.minimo ?? '1');
    await this.campo('Costo por kg, L o und (S/)').fill(d.costo ?? '5');
    await this.lista('Categoría').selectOption('Verduras y frutas');
    await this.campo('Proveedor (opcional)').fill(d.proveedor ?? '');
    await this.enDialogo('Guardar insumo').click();
  }
  async crearPlatillo(d: { nombre: string; precio: string; insumo: string; gramos: string }) {
    await this.perfil('Administrador');
    await this.seccion('Platillos');
    await this.boton('Crear platillo').click();
    await this.campo('Nombre').fill(d.nombre);
    await this.campo('Precio de venta (S/)').fill(d.precio);
    await this.campo('Insumo 1').selectOption({ label: d.insumo });
    await this.campo('Cantidad 1').fill(d.gramos);
    await this.enDialogo('Guardar platillo').click();
  }

  /* ----- Cliente ----- */
  async agregar(nombre: string, veces = 1) {
    for (let i = 0; i < veces; i++) await this.platillo(nombre).getByRole('button', { name: 'Agregar uno' }).click();
  }
  async irAPagar(cliente: string, mesa = '') {
    await this.boton('Ver mi pedido').click();
    await this.campo('Tu nombre').fill(cliente);
    await this.campo('Mesa (vacío si es para llevar)').fill(mesa);
    await this.enDialogo('Continuar al pago').click();
  }
  async pagarConYape(operacion: string) {
    await this.enDialogo('Yape').click();
    await this.enDialogo('Separar y pagar con Yape').click();
    await this.campo('Número de operación').fill(operacion);
    await this.enDialogo('Ya pagué, enviar').click();
  }
  async pedirConTarjeta(platillo: string, cliente: string) {
    await this.perfil('Cliente');
    await this.agregar(platillo);
    await this.irAPagar(cliente);
    await this.enDialogo('Tarjeta').click();
    await this.enDialogo('Simular pago aprobado').click();
    await expect(this.dialogo).toBeHidden();
  }

  /* ----- Base de datos ----- */
  sql(consulta: string) { return consultar(this.page, consulta); }
  async stock(insumo: string) {
    return Number((await this.sql(`SELECT stock FROM v_stock WHERE nombre = '${insumo}'`))[0].stock);
  }
  async pedidoDe(cliente: string) {
    return (await this.sql(`SELECT p.*, g.metodo, g.estado AS pago, g.numero_operacion FROM pedidos p JOIN pagos g ON g.pedido_id = p.id WHERE cliente = '${cliente}'`))[0];
  }
}
