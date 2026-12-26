/* Qué puede leer cada persona. Se envía solo lo necesario para su trabajo. */
const INTERNOS = ['cocina.pedidos', 'recetas.ver', 'recetas.crear', 'recetas.aprobar', 'inventario.contar', 'inventario.merma', 'resumen.ver', 'insumos.editar', 'platillos.editar', 'pagos.gestionar', 'compras.gestionar', 'consultas.crear', 'sql.usar'];
const filtra = (o, f) => Object.fromEntries(Object.entries(o).filter(([k, v]) => f(v, k)));
const mapa = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v, k)]));

function vista(D, R, u) {
  const p = x => R.tiene(u, x), st = R.stocks(), V = { insumos: {}, platillos: {}, pedidos: {}, conteos: {}, ajustes: {}, compras: {}, config: {}, usuarios: {}, vales: {}, consultas: {}, mensajes: {}, leidos: {} };
  const interno = !!u && INTERNOS.some(p);
  const g = R.cfg();
  V.config.general = u ? g : { nombre: g.nombre };
  if (u && D.config.permisos) V.config.permisos = D.config.permisos;

  if (interno) {
    Object.assign(V, { insumos: D.insumos, platillos: D.platillos, conteos: D.conteos, ajustes: D.ajustes, compras: D.compras, consultas: D.consultas });
    const pagos = p('pagos.gestionar') || p('resumen.ver') || p('sql.usar');
    V.pedidos = pagos ? D.pedidos : mapa(D.pedidos, x => ({ ...x, pago: { ...x.pago, op: '' } }));
  } else {
    // Carta pública: cantidades sin nombres de insumo ni costos, solo para saber cuánto alcanza
    V.platillos = filtra(D.platillos, x => R.aprob(x) && x.activo !== false);
    V.platillos = mapa(V.platillos, ({ nombre, desc, categoria, precio, receta, activo, ts }) => ({ nombre, desc, categoria, precio, receta, activo, ts, estado: 'aprobada' }));
    const usados = new Set(Object.values(V.platillos).flatMap(x => x.receta.map(r => r.i)));
    V.insumos = mapa(filtra(D.insumos, (_, k) => usados.has(k)), (x, k) => ({ nombre: '', base: x.base, inicial: st[k] || 0, minimo: 0, costo: 0, proveedor: '', categoria: '', ts: 0, fijo: true }));
    if (u) V.pedidos = mapa(filtra(D.pedidos, x => x.clienteId === u.id), x => ({ ...x, consumo: {} }));
  }
  if (!u) return V;

  if (u.rol === 'proveedor' && !interno) {
    const mios = new Set(R.reponer(u, st).map(i => i.id));
    for (const k of mios) { const x = D.insumos[k]; V.insumos[k] = { nombre: x.nombre, base: x.base, inicial: st[k] || 0, minimo: x.minimo, costo: 0, categoria: x.categoria, proveedor: x.proveedor === u.vinculo ? x.proveedor : '', ts: 0, fijo: true }; }
    V.compras = u.vinculo ? filtra(D.compras, c => c.proveedor === u.vinculo) : {};
    const cats = R.catsDe(u);
    V.consultas = mapa(filtra(D.consultas, c => c.items.some(i => cats.includes(i.categoria)) || c.respuestas?.[u.id]), c => ({
      ...c, platillo: '', items: c.items.map((i, k) => cats.includes(i.categoria) || c.respuestas?.[u.id]?.items?.[k] ? i : { ...i, nombre: '', categoria: '', q: 0 }),
      respuestas: c.respuestas?.[u.id] ? { [u.id]: c.respuestas[u.id] } : {},
    }));
  }
  if (p('vales.gestionar') || p('sql.usar') || p('pagos.gestionar')) V.vales = D.vales;
  else if (p('vales.usar')) V.vales = mapa(filtra(D.vales, (v, k) => v.activo && (!v.cliente || v.cliente === u.id) || Object.values(V.pedidos).some(x => x.vale === k)), (v, k) => ({ ...v, agotado: R.usosVale(k) >= v.usos }));

  // Cuentas completas solo para quien las administra; los demás reciben nombre y rol de quien necesitan
  const { id, ...yo } = u;
  if (p('usuarios.aprobar') || p('usuarios.permisos') || p('sql.usar')) V.usuarios = D.usuarios;
  else {
    const autores = new Set([...Object.values(V.consultas).map(c => c.autor), ...(interno ? Object.values(D.platillos).map(x => x.autor) : [])]);
    V.usuarios = mapa(filtra(D.usuarios, (x, k) => k !== id && (autores.has(k) || R.chatOk(u, { id: k, ...x }) || interno && x.rol === 'proveedor' && x.estado === 'activo')), (x, k) => ({
      nombre: x.nombre, rol: x.rol, super: !!x.super, estado: x.estado, contacto: '', canal: 'correo', ts: x.ts, sin: [],
      con: R.chatOk(u, { id: k, ...x }) ? ['chat.usar'] : [], ...(x.rol === 'proveedor' && interno ? { nombreComercial: x.nombreComercial, categorias: x.categorias, vinculo: x.vinculo } : x.rol === 'proveedor' ? { nombreComercial: x.nombreComercial } : {}),
      ...(R.chatOk(u, { id: k, ...x }) ? {} : { super: false, sin: ['chat.usar'] }),
    }));
    V.usuarios[id] = yo;
  }
  // Los mensajes son privados: ni el superusuario lee conversaciones ajenas
  V.mensajes = filtra(D.mensajes, m => m.de === u.id || m.para === u.id);
  if (D.leidos[u.id]) V.leidos[u.id] = D.leidos[u.id];
  return V;
}
module.exports = vista;
