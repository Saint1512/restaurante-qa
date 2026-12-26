/* Reglas de negocio compartidas: las usan la app (en el navegador) y el servidor.
   Reciben los datos `D` y una función `yo` que dice quién actúa. No tocan la pantalla ni la red. */
function crearReglas(D,yo,zona){
const S=n=>'S/\u00a0'+((n||0)/100).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const nf=n=>n.toLocaleString('es-PE',{maximumFractionDigits:3});
// Texto a número: acepta coma o punto decimal; NaN si no es válido
const num=t=>{t=String(t??'').trim().replace(',','.');return /^\d+(\.\d+)?$/.test(t)?Number(t):NaN};
const fac=b=>b==='und'?1:1000,uni=b=>({g:'kg',ml:'L',und:'und'})[b];
const fq=(q,b)=>b==='und'?nf(q)+' und':Math.abs(q)>=1000?nf(q/1000)+' '+uni(b):nf(q)+' '+b;
const dia=t=>new Intl.DateTimeFormat('en-CA',{timeZone:zona,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));

const mez=(a,b)=>{const o={...a};for(const k in b)o[k]=b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&o[k]&&typeof o[k]==='object'?mez(o[k],b[k]):b[k];return o};

const L=c=>Object.entries(D[c]).map(([id,v])=>({id,...v}));
const cfg=()=>({nombre:'Mi Restaurante',yape:'',plin:'',titular:'',...D.config.general});
const insumos=()=>L('insumos').filter(x=>!x.archivado).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
const CATP=['Carnes y aves','Pescados y mariscos','Verduras y frutas','Lácteos y huevos','Abarrotes','Bebidas','Otros'];
const aprob=p=>!p.archivado&&(p.estado||'aprobada')==='aprobada';
const propuestas=()=>L('platillos').filter(p=>!p.archivado&&!aprob(p)).sort((a,b)=>b.ts-a.ts);
const platos=()=>L('platillos').filter(aprob).sort((a,b)=>CAT.indexOf(a.categoria)-CAT.indexOf(b.categoria)||a.nombre.localeCompare(b.nombre,'es'));
const CAT=['Entradas','Fondos','Sopas','Postres','Bebidas'];
const provs=()=>[...new Set([...insumos().map(i=>i.proveedor),...L('usuarios').filter(u=>u.rol==='proveedor'&&u.estado==='activo').map(u=>u.vinculo)].filter(Boolean))].sort();

/* ---------- Reglas de negocio ----------
   El stock no se guarda: es la suma de los movimientos. Cada operación escribe
   un solo documento, así un pedido nunca queda registrado sin su descuento. */
const RESERVA=10*6e4; // Yape y Plin: los insumos quedan separados 10 minutos mientras el cliente paga
const vencido=p=>p.pago.estado==='esperando'&&Date.now()-p.ts>RESERVA;
const consume=p=>p.estado==='anulado'?!!p.sinDevolucion:!vencido(p);
function movs(){const m=[];
  for(const i of L('insumos'))m.push({i:i.id,q:i.inicial||0,ts:i.ts,d:'Stock inicial'});
  for(const p of L('pedidos'))if(consume(p))for(const i in p.consumo)m.push({i,q:-p.consumo[i],ts:p.ts,d:'Pedido '+p.num});
  for(const c of L('conteos'))for(const i in c.lineas)if(c.lineas[i][1]!==c.lineas[i][0])m.push({i,q:c.lineas[i][1]-c.lineas[i][0],ts:c.ts,d:'Ajuste por conteo'});
  for(const a of L('ajustes'))m.push({i:a.i,q:a.q,ts:a.ts,d:a.motivo});
  for(const c of L('compras'))if(c.estado==='recibida')for(const l of c.lineas)m.push({i:l.i,q:l.rec??l.q,ts:c.tRec,d:'Compra a '+c.proveedor});
  return m.filter(x=>x.d==='Stock inicial'||!D.insumos[x.i]?.fijo)} // fijo: el servidor ya mandó el stock calculado
function stocks(){const s={};for(const m of movs())s[m.i]=(s[m.i]||0)+m.q;return s}
function consumoDe(cart){const u={};for(const id in cart){const p=D.platillos[id];if(p)for(const r of p.receta)u[r.i]=(u[r.i]||0)+r.q*cart[id]}return u}
const cabe=(cart,st)=>{const u=consumoDe(cart);return Object.keys(u).every(i=>(st[i]||0)>=u[i])};
function porciones(p,st){let n=Infinity,lim=null;for(const r of p.receta){const k=Math.max(0,Math.floor((st[r.i]||0)/r.q));if(k<n){n=k;lim=r.i}}return{n:n===Infinity?0:n,lim}}
const costo=rec=>rec.reduce((t,r)=>{const i=D.insumos[r.i];return t+(i?r.q*i.costo/fac(i.base):0)},0);
const totalDe=c=>Object.entries(c).reduce((t,[id,n])=>t+(D.platillos[id]?.precio||0)*n,0);

const ROLU={cliente:'Cliente',cocinero:'Cocinero',proveedor:'Proveedor',admin:'Administrador'};
const PERMISOS={'pedidos.crear':'Hacer pedidos','vales.usar':'Usar vales de descuento','cocina.pedidos':'Ver y avanzar pedidos de cocina','recetas.ver':'Ver recetas','recetas.crear':'Proponer recetas','recetas.aprobar':'Aprobar o denegar recetas','consultas.crear':'Consultar stock a proveedores','consultas.responder':'Responder consultas de stock','alertas.ver':'Recibir alertas de reposición','chat.usar':'Usar el chat','inventario.contar':'Hacer el inventario diario','inventario.merma':'Registrar mermas','compras.atender':'Atender solicitudes de compra','resumen.ver':'Ver el resumen de ventas','insumos.editar':'Gestionar insumos','platillos.editar':'Gestionar platillos y recetas','pagos.gestionar':'Confirmar pagos y anular pedidos','compras.gestionar':'Pedir y recibir compras','vales.gestionar':'Gestionar vales','usuarios.aprobar':'Aprobar y gestionar cuentas','usuarios.permisos':'Dar permisos a usuarios y roles','admins.crear':'Crear administradores','sql.usar':'Usar consultas SQL','ajustes.editar':'Editar datos del restaurante'};
const ROLDEF={cliente:['pedidos.crear','vales.usar'],cocinero:['cocina.pedidos','recetas.ver','recetas.crear','consultas.crear','inventario.contar','inventario.merma','chat.usar'],proveedor:['compras.atender','alertas.ver','consultas.responder','chat.usar'],admin:Object.keys(PERMISOS).filter(p=>!['admins.crear','compras.atender','alertas.ver','consultas.responder','recetas.crear','pedidos.crear','vales.usar','cocina.pedidos'].includes(p))};
// Roles personalizados antes de esta versión: reciben los permisos nuevos que su rol trae por defecto
const NUEVOS=['recetas.crear','recetas.aprobar','consultas.crear','consultas.responder','alertas.ver','chat.usar'];
const permRol=rol=>{const g=D.config.permisos,l=g?.[rol],d=ROLDEF[rol]||[];return!l?d:g[rol+'_v']>=2?l:[...new Set([...l,...d.filter(p=>NUEVOS.includes(p))])]};
const tiene=(u,p)=>!!u&&u.estado==='activo'&&(!!u.super||!(u.sin||[]).includes(p)&&((u.con||[]).includes(p)||permRol(u.rol).includes(p)));

const puede=p=>tiene(yo(),p);

// Quién puede modificar a quién: nadie a sí mismo ni al superusuario; a un administrador, solo quien puede crearlos
const puedeTocar=u=>!!u&&!u.super&&u.id!==yo()?.id&&(u.rol!=='admin'||puede('admins.crear'));

const correoOk=t=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t);
function contacto(canal,t){t=String(t||'').trim();if(canal==='wsp'){t=t.replace(/[\s-]/g,'').replace(/^\+?51(?=9\d{8}$)/,'');if(!/^9\d{8}$/.test(t))falla('El celular debe tener 9 dígitos y empezar en 9.');return t}t=t.toLowerCase();if(!correoOk(t))falla('Escribe un correo válido, por ejemplo ana@example.com.');return t}
// RUC peruano: 11 dígitos, prefijo válido y dígito verificador (módulo 11). No consulta a SUNAT
function rucOk(t){if(!/^(10|15|16|17|20)\d{9}$/.test(t))return false;const v=11-[5,4,3,2,7,6,5,4,3,2].reduce((a,p,i)=>a+p*t[i],0)%11;return v%10===+t[10]}
const usuarios=()=>L('usuarios').sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
const igual=(a,b)=>String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();

/* Proveedores por categoría, alertas y consultas */
const catsDe=u=>u?.categorias||[];
const provUsers=()=>L('usuarios').filter(u=>u.rol==='proveedor'&&u.estado==='activo');
const atienden=cat=>provUsers().filter(u=>catsDe(u).includes(cat));
const reponer=(u,st)=>insumos().filter(i=>(st[i.id]||0)<i.minimo&&(u.vinculo&&i.proveedor===u.vinculo||catsDe(u).includes(i.categoria)));
const paraProv=u=>L('consultas').filter(c=>c.items.some(i=>catsDe(u).includes(i.categoria))).sort((a,b)=>b.ts-a.ts);

/* Chat de a dos: cocineros, proveedores y administradores. Dos proveedores no pueden escribirse */
const chatOk=(a,b)=>a&&b&&a.id!==b.id&&a.rol!=='cliente'&&b.rol!=='cliente'&&tiene(a,'chat.usar')&&tiene(b,'chat.usar')&&!(a.rol==='proveedor'&&b.rol==='proveedor');
const idChat=(a,b)=>[a,b].sort().join('__');
const hilo=(a,b)=>L('mensajes').filter(m=>m.chat===idChat(a,b)).sort((x,y)=>x.ts-y.ts);

/* Vales: cuántas veces se usaron sale de los pedidos, así una anulación devuelve el vale */
const usosVale=(id,uid)=>L('pedidos').filter(p=>p.vale===id&&p.estado!=='anulado'&&!vencido(p)&&(!uid||p.clienteId===uid)).length;
const rebaja=(v,sub)=>v.tipo==='%'?Math.round(sub*v.valor/100):v.valor;
function valeNo(v,sub,uid){if(!v||!v.activo)return'ya no está activo';if(v.cliente&&v.cliente!==uid)return'es de otra persona';if(v.vence<dia(Date.now()))return'venció';if(usosVale(v.id,uid))return'ya lo usaste';if(v.agotado||usosVale(v.id)>=v.usos)return'se agotó';return sub<v.minimo?'compra mínima '+S(v.minimo):''}
const textoVale=v=>v.tipo==='%'?nf(v.valor)+' % de descuento':S(v.valor)+' de descuento';

const falla=t=>{throw{val:1,message:t}};
const req=(t,m)=>{t=String(t||'').trim();return t||falla(m)};
const pos=(t,m,cero)=>{const n=num(t);return n>0||cero&&n===0?n:falla(m)};
const cent=n=>Math.round(n*100);
// Cantidad en g, ml o und: se valida después de redondear, que es lo que se guarda
const cant=(t,b,m,cero)=>{const n=pos(t,m,cero);if(b==='und'&&n%1)falla('Las unidades deben ser números enteros.');const q=Math.round(n*fac(b));if(!q&&(n||!cero))falla('La cantidad es demasiado pequeña: el mínimo es '+(b==='und'?'1 unidad.':'0.001 '+uni(b)+'.'));return q};

function opValida(op,sin){op=String(op||'').trim();if(!/^\d{6,15}$/.test(op))falla('El número de operación debe tener entre 6 y 15 dígitos.');if(L('pedidos').some(p=>p.id!==sin&&p.pago.op===op&&p.estado!=='anulado'))falla('Ese número de operación ya se usó en otro pedido.');return op}

const esMia=c=>{const u=yo();return u.rol!=='proveedor'||c.proveedor===u.vinculo};

return{S,nf,num,fac,fq,dia,mez,L,cfg,insumos,CATP,aprob,propuestas,platos,CAT,provs,RESERVA,vencido,consume,movs,stocks,consumoDe,cabe,porciones,costo,totalDe,ROLU,PERMISOS,ROLDEF,NUEVOS,permRol,tiene,puede,puedeTocar,correoOk,contacto,rucOk,usuarios,igual,catsDe,provUsers,atienden,reponer,paraProv,chatOk,idChat,hilo,usosVale,rebaja,valeNo,textoVale,falla,req,pos,cent,cant,opValida,esMia,uni}}
if(typeof module!=='undefined')module.exports=crearReglas;
