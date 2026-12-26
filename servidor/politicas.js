/* Quién puede escribir qué. La app propone un cambio; aquí se valida y se arma el documento final.
   Nada de lo que decide dinero, stock, permisos o autoría se toma del navegador. */
const esId = x => typeof x === 'string' && /^(?!__)[\w-]{1,60}$/.test(x);

function politicas(D, R, u, ahora) {
  const { falla, puede, igual, L, CATP, CAT, PERMISOS, ROLU } = R;
  const exige = p => puede(p) || falla('No tienes permiso para esa acción.');
  const existe = (col, id) => esId(id) && D[col][id] || falla('Ese registro ya no existe.');
  const texto = (t, max, m) => { t = String(t ?? '').trim(); if (m && !t) falla(m); if (t.length > max) falla('Un texto supera el máximo de ' + max + ' caracteres.'); return t; };
  const entero = (n, min, max, m) => Number.isSafeInteger(n) && n >= min && n <= max ? n : falla(m);
  const TOPE = 1e9, cantidad = (n, min = 0) => entero(n, min, TOPE, 'Hay una cantidad no válida.'), dinero = (n, min = 0) => entero(n, min, TOPE, 'Hay un precio no válido.');
  // Acepta fracciones (1.5 g por porción), pero solo números de verdad: "5" se concatenaría al sumar el stock
  const porcion = (q, m) => typeof q === 'number' && q > 0 && q <= TOPE ? q : falla(m);
  const uno = (v, lista, m) => lista.includes(v) ? v : falla(m);
  const arreglo = (a, max = 60) => Array.isArray(a) && a.length <= max ? a : falla('La lista no es válida.');
  const decide = () => ({ por: u.id, ts: ahora });

  const P = {};

  P.insumos = {
    set(id, n) {
      exige('insumos.editar');
      const nombre = texto(n.nombre, 60, 'Escribe el nombre del insumo.');
      if (R.insumos().some(i => igual(i.nombre, nombre))) falla('Ya existe un insumo con ese nombre.');
      const doc = { nombre, base: uno(n.base, ['g', 'ml', 'und'], 'La medida no es válida.'), inicial: cantidad(n.inicial), minimo: cantidad(n.minimo), costo: dinero(n.costo), proveedor: texto(n.proveedor, 60), categoria: uno(n.categoria, CATP, 'Elige la categoría del insumo.'), ts: ahora };
      const c = [{ col: 'insumos', id, doc }];
      for (const p of R.propuestas()) { // completa las recetas que lo esperaban
        const x = (p.faltan || []).find(x => igual(x.nombre, nombre) && x.base === doc.base);
        if (x) { const { id: pid, ...pd } = p; c.push({ col: 'platillos', id: pid, doc: { ...pd, receta: [...p.receta, { i: id, q: x.q }], faltan: p.faltan.filter(y => y !== x) } }); }
      }
      return c;
    },
    upd(id, n) {
      exige('insumos.editar'); const a = existe('insumos', id);
      if (n.archivado === true) {
        const usa = [...R.platos(), ...R.propuestas()].filter(p => p.receta.some(r => r.i === id));
        if (usa.length) falla('No se puede eliminar: lo usa ' + usa.map(p => p.nombre).join(', ') + '.');
        return { ...a, archivado: true };
      }
      const nombre = texto(n.nombre, 60, 'Escribe el nombre del insumo.');
      if (R.insumos().some(i => i.id !== id && igual(i.nombre, nombre))) falla('Ya existe un insumo con ese nombre.');
      return { ...a, nombre, minimo: cantidad(n.minimo), costo: dinero(n.costo), proveedor: texto(n.proveedor, 60), categoria: uno(n.categoria, CATP, 'Elige la categoría del insumo.') };
    },
  };

  const contenido = (id, n) => {
    const nombre = texto(n.nombre, 60, 'Escribe el nombre del platillo.');
    if ([...R.platos(), ...R.propuestas()].some(p => p.id !== id && igual(p.nombre, nombre))) falla('Ya existe un platillo con ese nombre.');
    const receta = arreglo(n.receta).map(r => ({ i: esId(r?.i) && D.insumos[r.i] && !D.insumos[r.i].archivado ? r.i : falla('Un insumo de la receta ya no existe.'), q: porcion(r.q, 'Cada insumo necesita una cantidad mayor que cero.') }));
    if (new Set(receta.map(r => r.i)).size < receta.length) falla('Hay un insumo repetido en la receta. Déjalo en una sola línea.');
    const faltan = arreglo(n.faltan || [], 20).map(x => ({ nombre: texto(x.nombre, 60, 'Escribe el nombre de cada producto que falta.'), categoria: uno(x.categoria, CATP, 'Elige la categoría.'), base: uno(x.base, ['g', 'ml', 'und'], 'La medida no es válida.'), q: porcion(x.q, 'Hay una cantidad no válida.') }));
    if (faltan.some(x => R.insumos().some(i => igual(i.nombre, x.nombre)))) falla('Un insumo que falta ya está en la lista.');
    if (!receta.length && !faltan.length) falla('Agrega al menos un insumo a la receta.');
    return { nombre, desc: texto(n.desc, 140), categoria: uno(n.categoria, CAT, 'Elige la categoría.'), precio: dinero(n.precio, 1), receta, faltan };
  };
  P.platillos = {
    set(id, n) {
      const ed = puede('platillos.editar'); if (!ed) exige('recetas.crear');
      const c = contenido(id, n);
      return { ...c, activo: true, autor: u.id, ts: ahora, motivo: '', estado: ed && !c.faltan.length ? 'aprobada' : 'pendiente' };
    },
    upd(id, n) {
      const a = existe('platillos', id), ap = R.aprob(a), ed = puede('platillos.editar');
      if ('decision' in n) {
        exige('recetas.aprobar'); if (a.estado !== 'pendiente') falla('Esta receta ya fue atendida.');
        if (n.estado === 'rechazada') return { ...a, estado: 'rechazada', motivo: texto(n.motivo, 120, 'Escribe el motivo.'), decision: decide() };
        if (n.estado !== 'aprobada') falla('La decisión no es válida.');
        if ((a.faltan || []).length || !a.receta.length) falla('Todavía faltan insumos por registrar.');
        return { ...a, estado: 'aprobada', motivo: '', decision: decide() };
      }
      if (n.archivado === true) { exige('platillos.editar'); return { ...a, archivado: true }; }
      if (typeof n.activo === 'boolean') { exige('platillos.editar'); return { ...a, activo: n.activo }; }
      if (!ed && (ap || a.autor !== u.id || !puede('recetas.crear'))) falla('Solo puedes cambiar tus propuestas.');
      const c = contenido(id, n);
      if (ap) return c.faltan.length ? falla('Un platillo de la carta no puede tener insumos que falten.') : { ...a, ...c };
      const reenvia = a.autor === u.id;
      return { ...a, ...c, ...(reenvia ? { estado: 'pendiente', motivo: '' } : {}) };
    },
  };

  P.pedidos = {
    set(id, n) {
      exige('pedidos.crear');
      const cart = {};
      for (const x of arreglo(n.items, 50)) { if (!esId(x?.p) || cart[x.p]) falla('El pedido no es válido.'); cart[x.p] = entero(x.n, 1, 200, 'Hay una cantidad no válida.'); }
      if (!Object.keys(cart).length) falla('Tu pedido está vacío.');
      for (const p in cart) { const x = D.platillos[p]; if (!x || !R.aprob(x) || x.activo === false) falla('Un platillo ya no está en la carta. Revisa tu pedido.'); }
      if (!R.cabe(cart, R.stocks())) falla('Se agotó un insumo mientras pedías. Vuelve a tu pedido y reduce cantidades.');
      const sub = R.totalDe(cart); let descuento = 0, vale = '';
      if (n.vale) {
        const v = { id: n.vale, ...existe('vales', n.vale) }, no = puede('vales.usar') ? R.valeNo(v, sub, u.id) : 'no está permitido en tu cuenta';
        if (no) falla('El vale no se puede usar: ' + no + '.');
        descuento = R.rebaja(v, sub); vale = v.id;
      }
      if (n.total !== sub - descuento) falla('La carta cambió mientras pedías. Revisa el nuevo total antes de pagar.');
      const metodo = uno(n.pago?.metodo, ['yape', 'plin', 'efectivo'], 'Ese medio de pago no está disponible.');
      if (metodo !== 'efectivo' && !R.cfg()[metodo]) falla('El restaurante todavía no registró su número. Elige otro medio.');
      const abiertos = L('pedidos').filter(p => p.clienteId === u.id && p.estado !== 'anulado' && !R.vencido(p) && ['esperando', 'pendiente', 'rechazado'].includes(p.pago.estado)).length;
      if (abiertos >= 3) falla('Tienes 3 pedidos sin pagar. Paga o pide que los anulen antes de hacer otro.');
      return {
        num: 1 + Math.max(0, ...L('pedidos').map(p => p.num)), cliente: texto(n.cliente, 40, 'Escribe tu nombre.'), lugar: texto(n.lugar, 30) || 'Para llevar', nota: texto(n.nota, 140),
        items: Object.entries(cart).map(([p, k]) => ({ p, n: k, nombre: D.platillos[p].nombre, precio: D.platillos[p].precio })), total: sub - descuento, descuento, vale, clienteId: u.id, consumo: R.consumoDe(cart),
        pago: { metodo, estado: metodo === 'efectivo' ? 'pendiente' : 'esperando', op: '' }, estado: 'nuevo', ts: ahora,
      };
    },
    upd(id, n) {
      const a = existe('pedidos', id), cambio = () => falla('Este pedido ya cambió de estado.');
      if (a.estado === 'anulado') cambio();
      if (n.estado === 'anulado') {
        exige('pagos.gestionar'); if (a.estado === 'entregado') falla('Este pedido ya no se puede anular.');
        return { ...a, estado: 'anulado', motivo: texto(n.motivo, 80, 'Escribe el motivo.'), sinDevolucion: a.estado !== 'nuevo' };
      }
      if (n.estado) {
        exige('cocina.pedidos');
        if (a.pago.estado !== 'pagado' || { nuevo: 'preparando', preparando: 'listo', listo: 'entregado' }[a.estado] !== n.estado) cambio();
        return { ...a, estado: n.estado };
      }
      const e = n.pago?.estado;
      if (e === 'verificar') {
        if (a.clienteId !== u.id) falla('Este pedido es de otra persona.');
        if (!['esperando', 'rechazado'].includes(a.pago.estado)) cambio();
        return { ...a, pago: { ...a.pago, estado: 'verificar', op: R.opValida(n.pago.op, id) } };
      }
      exige('pagos.gestionar');
      if (e === 'pagado' && ['pendiente', 'verificar', 'rechazado'].includes(a.pago.estado)) return { ...a, pago: { ...a.pago, estado: 'pagado' }, tPago: ahora };
      if (e === 'rechazado' && a.pago.estado === 'verificar') return { ...a, pago: { ...a.pago, estado: 'rechazado' } };
      return cambio();
    },
  };

  P.conteos = { set(id, n) {
    exige('inventario.contar'); const st = R.stocks(), lineas = {};
    for (const [i, l] of Object.entries(n.lineas || {}).slice(0, 2000)) { existe('insumos', i); lineas[i] = [st[i] || 0, cantidad(l?.[1])]; }
    if (!Object.keys(lineas).length) falla('Escribe la cantidad contada de al menos un insumo.');
    return { ts: ahora, por: u.nombre, lineas };
  } };
  P.ajustes = { set(id, n) {
    exige('inventario.merma'); existe('insumos', n.i); const q = -entero(n.q, -TOPE, -1, 'La cantidad debe ser mayor que cero.');
    if (q > (R.stocks()[n.i] || 0)) falla('No puedes descontar más de lo que hay.');
    return { i: n.i, q: -q, motivo: 'Merma: ' + texto(String(n.motivo || '').replace(/^Merma:\s*/, ''), 80, 'Escribe el motivo.'), ts: ahora };
  } };

  P.compras = {
    set(id, n) {
      exige('compras.gestionar'); const proveedor = uno(n.proveedor, R.provs(), 'Elige un proveedor.');
      const lineas = arreglo(n.lineas).map(l => { const i = existe('insumos', l.i); return { i: l.i, nombre: i.nombre, base: i.base, costo: i.costo, q: cantidad(l.q, 1) }; });
      if (!lineas.length) falla('Indica la cantidad de al menos un insumo.');
      return { proveedor, lineas, estado: 'solicitada', ts: ahora };
    },
    upd(id, n) {
      const a = existe('compras', id), linea = f => { if (arreglo(n.lineas).length !== a.lineas.length) falla('La lista no es válida.'); return a.lineas.map((l, k) => ({ ...l, ...f(n.lineas[k], l) })); };
      if (n.estado === 'enviada' || n.estado === 'rechazada') {
        exige('compras.atender'); if (!R.esMia(a)) falla('Esta solicitud es de otro proveedor.'); if (a.estado !== 'solicitada') falla('Esta solicitud ya fue atendida.');
        return n.estado === 'rechazada' ? { ...a, estado: 'rechazada' } : { ...a, estado: 'enviada', guia: texto(n.guia, 30), lineas: linea(x => ({ q: cantidad(x.q), costo: dinero(x.costo) })) };
      }
      if (n.estado !== 'recibida') falla('Ese cambio no es válido.');
      exige('compras.gestionar'); if (a.estado !== 'enviada') falla('Esta compra ya fue recibida.');
      const lineas = linea((x, l) => ({ rec: cantidad(x.rec) > l.q ? falla('No puedes recibir más de lo enviado de ' + l.nombre + '.') : x.rec }));
      const c = [{ col: 'compras', id, doc: { ...a, estado: 'recibida', tRec: ahora, lineas } }];
      for (const l of lineas) if (l.rec && D.insumos[l.i]) c.push({ col: 'insumos', id: l.i, doc: { ...D.insumos[l.i], costo: l.costo } });
      return c;
    },
    del(id) { exige('compras.gestionar'); if (existe('compras', id).estado !== 'solicitada') falla('El proveedor ya respondió esta solicitud.'); return null; },
  };

  const permisos = (l, antes) => { l = [...new Set(arreglo(l, 100))]; for (const p of Object.keys(PERMISOS)) if (l.includes(p) !== antes.includes(p) && !puede(p)) falla('No puedes dar ni quitar un permiso que no tienes: ' + PERMISOS[p] + '.'); return l.map(p => uno(p, Object.keys(PERMISOS), 'Ese permiso no existe.')); };
  const config = (id, n) => {
    if (id === 'general') {
      exige('ajustes.editar'); const tel = k => { const t = texto(n[k], 9); return !t || /^9\d{8}$/.test(t) ? t : falla('El número debe tener 9 dígitos y empezar en 9.'); };
      return { nombre: texto(n.nombre, 40, 'Escribe el nombre del restaurante.'), yape: tel('yape'), plin: tel('plin'), titular: texto(n.titular, 60) };
    }
    if (id !== 'permisos') falla('Ese ajuste no existe.');
    exige('usuarios.permisos'); const doc = { ...D.config.permisos };
    for (const rol of Object.keys(ROLU)) if (rol in n) { if (rol === 'admin') exige('admins.crear'); doc[rol] = permisos(n[rol], R.permRol(rol)); doc[rol + '_v'] = 2; }
    return doc;
  };
  P.config = { set: config, upd: config };

  P.usuarios = {
    set(id, n) {
      exige('usuarios.aprobar'); if (n.rol === 'admin') exige('admins.crear');
      return { ...cuentaNueva(n, true), super: false, estado: 'activo', decision: decide(), ts: ahora };
    },
    upd(id, n) {
      const a = existe('usuarios', id), x = { id, ...a };
      if ('categorias' in n) { if (id !== u.id || a.rol !== 'proveedor') falla('Solo puedes cambiar tus categorías.'); return { ...a, categorias: categorias(n.categorias) }; }
      if ('con' in n || 'sin' in n) {
        exige('usuarios.permisos'); if (!R.puedeTocar(x)) falla('No puedes cambiar los permisos de esta cuenta.');
        const con = permisos(n.con || [], a.con || []), sin = permisos(n.sin || [], a.sin || []); return { ...a, con, sin: sin.filter(p => !con.includes(p)) };
      }
      exige('usuarios.aprobar');
      if ('vinculo' in n) {
        if (a.rol !== 'proveedor' || a.estado !== 'activo' || a.vinculo) falla('Esta cuenta ya fue atendida.');
        return { ...a, vinculo: R.provs().find(p => igual(p, a.nombreComercial)) || a.nombreComercial, decision: decide() };
      }
      if (a.estado === 'pendiente' && n.estado === 'activo') return { ...a, estado: 'activo', decision: decide() };
      if (a.estado === 'pendiente' && n.estado === 'rechazado') return { ...a, estado: 'rechazado', motivo: texto(n.motivo, 80, 'Escribe el motivo.'), decision: decide() };
      if (!R.puedeTocar(x)) falla('No puedes cambiar esta cuenta.');
      if (a.estado === 'activo' && n.estado === 'suspendido') return { ...a, estado: 'suspendido', motivo: texto(n.motivo, 80, 'Escribe el motivo.') };
      if (a.estado === 'suspendido' && n.estado === 'activo') return { ...a, estado: 'activo', motivo: '' };
      return falla('Esta cuenta ya fue atendida.');
    },
  };
  const categorias = c => { c = [...new Set(arreglo(c, 20))].map(x => uno(x, CATP, 'Esa categoría no existe.')); return c.length ? c : falla('Elige al menos una categoría de productos.'); };
  /** Valida una cuenta, la registre la persona o la cree un administrador. */
  function cuentaNueva(n, porAdmin) {
    const v = { rol: uno(n.rol, porAdmin ? Object.keys(ROLU) : ['cliente', 'cocinero', 'proveedor'], 'El rol no es válido.'), nombre: texto(n.nombre, 40, 'Escribe el nombre.'), canal: 'correo', contacto: R.contacto('correo', texto(n.contacto, 80)) };
    const ya = L('usuarios').find(x => x.contacto === v.contacto);
    if (ya) falla(ya.estado === 'rechazado' ? 'Este contacto pertenece a una cuenta rechazada.' : 'Ya existe una cuenta con ese contacto. Ingresa con ella.');
    if (v.rol !== 'proveedor') return v;
    v.ruc = String(n.ruc || ''); if (!R.rucOk(v.ruc)) falla('El RUC no es válido. Revisa los 11 dígitos.');
    if (L('usuarios').some(x => x.ruc === v.ruc)) falla('Ya existe una cuenta con ese RUC.');
    v.razonSocial = texto(n.razonSocial, 100, 'Escribe la razón social.'); v.nombreComercial = texto(n.nombreComercial, 60, 'Escribe el nombre comercial.'); v.categorias = categorias(n.categorias);
    if (L('usuarios').some(x => igual(x.nombreComercial, v.nombreComercial))) falla('Ya existe una cuenta con ese nombre comercial.');
    const ya2 = R.provs().find(p => igual(p, v.nombreComercial)); v.vinculo = ya2 ? porAdmin ? ya2 : '' : v.nombreComercial;
    return v;
  }

  P.vales = {
    set(id, n) {
      exige('vales.gestionar'); const codigo = String(n.codigo || '').toUpperCase();
      if (!/^[A-Z0-9]{4,15}$/.test(codigo)) falla('El código debe tener entre 4 y 15 letras o números, sin espacios.');
      if (L('vales').some(v => v.codigo === codigo)) falla('Ya existe un vale con ese código.');
      const tipo = uno(n.tipo, ['%', 'monto'], 'El tipo no es válido.'), minimo = dinero(n.minimo), valor = tipo === '%' ? entero(n.valor, 1, 90, 'El porcentaje debe ser un número entero entre 1 y 90.') : dinero(n.valor, 1);
      if (tipo === 'monto' && minimo <= valor) falla('La compra mínima debe ser mayor que el descuento.');
      if (!/^\d{4}-\d\d-\d\d$/.test(n.vence) || n.vence < R.dia(ahora)) falla('Elige una fecha de hoy en adelante.');
      if (n.cliente && D.usuarios[n.cliente]?.rol !== 'cliente') falla('Ese cliente no existe.');
      return { codigo, tipo, valor, minimo, vence: n.vence, usos: entero(n.usos, 1, 99999, 'Los usos deben ser un número entero desde 1.'), cliente: n.cliente || '', activo: true, ts: ahora };
    },
    upd(id, n) { exige('vales.gestionar'); return { ...existe('vales', id), activo: !!n.activo }; },
  };

  P.consultas = {
    set(id, n) {
      exige('consultas.crear'); const p = n.platillo ? existe('platillos', n.platillo) : null;
      const items = arreglo(n.items, 20).map(x => ({ nombre: texto(x.nombre, 60, 'Escribe el nombre de cada producto.'), categoria: uno(x.categoria, CATP, 'Elige la categoría.'), base: uno(x.base, ['g', 'ml', 'und'], 'La medida no es válida.'), q: porcion(x.q, 'Hay una cantidad no válida.'), porcion: !!p }));
      if (!items.length) falla('Agrega al menos un producto.');
      return { autor: u.id, platillo: n.platillo || '', items, estado: 'abierta', ts: ahora };
    },
    upd(id, n) {
      const a = existe('consultas', id);
      if (n.estado === 'cerrada') { if (a.autor !== u.id) exige('compras.gestionar'); return { ...a, estado: 'cerrada' }; }
      exige('consultas.responder'); if (u.rol !== 'proveedor') falla('Solo un proveedor puede responder.'); if (a.estado !== 'abierta') falla('Esta consulta ya se cerró.');
      const items = {};
      for (const [k, y] of Object.entries(n.respuestas?.[u.id]?.items || {})) {
        const i = a.items[k]; if (!i || !R.catsDe(u).includes(i.categoria)) falla('Ese producto no es de tus categorías.');
        items[k] = { tiene: !!y.tiene, precio: y.tiene ? dinero(y.precio, 1) : 0, nota: texto(y.nota, 120) };
      }
      if (!Object.keys(items).length) falla('Responde al menos un producto.');
      return { ...a, respuestas: { ...a.respuestas, [u.id]: { items, ts: ahora } } };
    },
  };

  P.mensajes = { set(id, n) {
    const o = { id: n.para, ...existe('usuarios', n.para) }; if (!R.chatOk(u, o)) falla('No puedes escribir a este contacto.');
    if (L('mensajes').filter(m => m.de === u.id && ahora - m.ts < 6e4).length >= 30) falla('Enviaste muchos mensajes seguidos. Espera un momento.');
    return { chat: R.idChat(u.id, o.id), de: u.id, para: o.id, texto: texto(n.texto, 500, 'Escribe un mensaje.'), ts: ahora };
  } };
  const leidos = (id, n) => { if (id !== u.id) falla('No tienes permiso para esa acción.'); const doc = { ...D.leidos[id] }; for (const [k, t] of Object.entries(n)) if (D.usuarios[k]) doc[k] = Math.min(ahora, entero(t, 0, 1e15, 'La fecha no es válida.')); return doc; };
  P.leidos = { set: leidos, upd: leidos };

  /** Devuelve los documentos que cambian. */
  function aplicar({ op, col, id, datos }) {
    if (!u) falla('Tu sesión terminó. Ingresa de nuevo.');
    if (!Object.hasOwn(P, col) || !['set', 'upd', 'del'].includes(op) || !Object.hasOwn(P[col], op) || !esId(id)) falla('Ese cambio no es válido.');
    if (op === 'set' && D[col][id] && !['config', 'leidos'].includes(col)) falla('Ese registro ya existe.');
    if (op !== 'del' && (!datos || typeof datos !== 'object' || Array.isArray(datos))) falla('Ese cambio no es válido.');
    const r = P[col][op](id, datos);
    return Array.isArray(r) ? r : [{ col, id, doc: r }];
  }
  return { aplicar, cuentaNueva };
}
module.exports = politicas;
