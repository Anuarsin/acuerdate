'use strict';
/* La isla: la pastilla negra de arriba a la izquierda.
   Llega, se abre con un resorte (primero la forma, después el contenido), te deja elegir y se guarda.
   Si la ignoras, a los 10 s se mete en una pestañita fina en el borde izquierdo (a 38 % del alto),
   lejos de las barras de herramientas; tocarla la trae de vuelta abierta, y un toque largo (o empujarla) la quita.

   La ventana de Android mide exactamente la forma en reposo (+ un margen corto para la sombra) y solo
   crece mientras hay un resorte en marcha. El contenido nunca se deforma: solo opacidad, escala y desenfoque.

   Puente con Java (window.Nativo, ver fuente/isla/NOTAS.md):
     estado() → JSON · listo() · accion(id, tipo) · deshacer(id) · abrir(id) · ventana(x, y, w, h) · cerrar(ep) · tic(fuerte)
   Java llama: llega(json) · refresca(json) · hecha(id, tipo, puntos, json) · deshecho(id, ok, json) · tamanoListo() · fuera() */

const $ = id => document.getElementById(id);
const MIN = 60000, DIA = 86400000;
const MX = 6, MT = 4, MB = 10;        // margen de la ventana en reposo para la sombra (izq/der, arriba, abajo), en dp
const RETIRO = 10000;                 // cerrada e ignorada: a los 10 s se va al borde
const OLVIDO = 30 * MIN;              // en el borde: a los 30 min se cierra del todo (Motor la vuelve a traer)
const TAB = { w: 16, h: 58, forma: 20, alto: 46, oculto: 10 };   // la forma asoma 10 dp; la ventana, 6 dp más (y 6 arriba/abajo) para tocar
const LARGO = 500;                    // toque largo en la pestaña: la quita
const pad = n => String(n).padStart(2, '0');
const ymd = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function hora(t) {
  const d = new Date(t); let h = d.getHours(); const m = d.getMinutes(), pm = h >= 12;
  h = h % 12 || 12; return h + ':' + pad(m) + (pm ? ' p.m.' : ' a.m.');
}
const fecha = t => { const d = new Date(t); return d.getDate() + ' de ' + MESES[d.getMonth()]; };
function hace(min) {
  if (min < 60) return 'hace ' + min + ' min';
  const h = Math.floor(min / 60); if (h < 24) return 'hace ' + h + (h === 1 ? ' hora' : ' horas');
  const d = Math.floor(h / 24); return 'hace ' + d + (d === 1 ? ' día' : ' días');
}
function corto(min) {
  if (min < 60) return min + ' min';
  const h = Math.floor(min / 60); return h < 24 ? h + ' h' : Math.floor(h / 24) + ' d';
}
function haceCorto(min) {
  if (min < 60) return 'hace ' + min + ' min';
  const h = Math.floor(min / 60); if (h < 24) return 'hace ' + h + ' h';
  return 'hace ' + Math.floor(h / 24) + ' d';
}

// ---------------------------------------------------------------- puente
const N = window.Nativo || simulador();

// ---------------------------------------------------------------- reloj (congelable para las capturas)
let congelado = null;
const reloj = () => congelado != null ? congelado : performance.now();

// ---------------------------------------------------------------- resortes
/* oscilador amortiguado en forma cerrada (masa 1): sin deriva y redirigible a mitad de camino conservando la velocidad.
   resp = segundos de un ciclo, z = amortiguamiento (1 = sin rebote), ret = segundos de espera antes de arrancar */
function resorte(de, a, v0, resp, z, ret, eps) {
  const w0 = 2 * Math.PI / resp, x0 = de - a;
  let pos, vel;
  if (z < 1) {
    const wd = w0 * Math.sqrt(1 - z * z), A = x0, B = (v0 + z * w0 * x0) / wd;
    pos = t => { const e = Math.exp(-z * w0 * t); return a + e * (A * Math.cos(wd * t) + B * Math.sin(wd * t)); };
    vel = t => { const e = Math.exp(-z * w0 * t); return e * ((B * wd - z * w0 * A) * Math.cos(wd * t) - (A * wd + z * w0 * B) * Math.sin(wd * t)); };
  } else {
    const A = x0, B = v0 + w0 * x0;
    pos = t => a + (A + B * t) * Math.exp(-w0 * t);
    vel = t => (B - w0 * (A + B * t)) * Math.exp(-w0 * t);
  }
  const P = t => t <= ret ? de : pos(t - ret), V = t => t <= ret ? (ret ? 0 : v0) : vel(t - ret);
  return { a, P, V, fin: t => t > ret && Math.abs(P(t) - a) < eps && Math.abs(V(t)) < eps * 12 };
}

/* curva linear() de CSS generada desde un resorte, para el contenido (compositor) */
function curva(resp, z, ms, n = 28) {
  if (!CSS.supports('animation-timing-function', 'linear(0, 1)')) return z < 1 ? 'cubic-bezier(.34,1.4,.64,1)' : 'cubic-bezier(.2,.8,.2,1)';
  const r = resorte(0, 1, 0, resp, z, 0, 1e-4), p = [];
  for (let i = 0; i <= n; i++) p.push(i === n ? 1 : +r.P(i / n * ms / 1000).toFixed(4));
  return 'linear(' + p.join(', ') + ')';
}
const ENTRA = curva(.35, 1, 380), POP = curva(.42, .58, 620), SALE = 'cubic-bezier(.4, 0, 1, 1)';
document.documentElement.style.setProperty('--e-pop', POP);

// ---------------------------------------------------------------- la forma (un solo rAF para todo)
const isla = $('isla'), hilo = $('hilo'), mini = $('mini'), cont = $('cont'), conf = $('conf'), cuerpo = $('cuerpo'), marca = $('marca');
const F = { w: 96, h: 34, s: 1, o: 0, x: 0, y: 0 };      // ancho, alto, escala, opacidad, desplazamientos
const EPS = { w: .3, h: .3, s: .002, o: .004, x: .3, y: .3 };
let R = {}, raf = 0, alTerminar = null;
const RADIO = 28;

function pintaForma() {
  isla.style.width = F.w.toFixed(2) + 'px';
  isla.style.height = F.h.toFixed(2) + 'px';
  isla.style.borderRadius = Math.min(F.h / 2, F.w / 2, RADIO).toFixed(2) + 'px';
  isla.style.transform = 'translate3d(' + F.x.toFixed(2) + 'px,' + F.y.toFixed(2) + 'px,0) scale(' + F.s.toFixed(4) + ')';
  isla.style.opacity = Math.max(0, Math.min(1, F.o)).toFixed(3);
}
function cuadro() { raf = 0; if (congelado == null) pasoForma(reloj()); }
function pasoForma(ahora) {
  let todo = true;
  for (const k in R) { const sp = R[k], t = (ahora - sp.t0) / 1000; F[k] = sp.P(t); if (!sp.fin(t)) todo = false; }
  if (todo) {
    for (const k in R) F[k] = R[k].a;
    R = {}; pintaForma();
    const f = alTerminar; alTerminar = null; if (f) f(true);
    reposo();
  } else { pintaForma(); if (congelado == null) raf = requestAnimationFrame(cuadro); }
}
/* mueve la forma hacia "obj" con resortes; cfg[k] = [respuesta, amortiguamiento, retraso]. La promesa dice true al
   llegar o false si otra orden la interrumpió (la nueva hereda la velocidad). */
function mover(obj, cfg, v0) {
  const ahora = reloj();
  for (const k in obj) {
    const c = quieto() ? [.26, 1, 0] : (cfg[k] || cfg.todo || [.4, .9]), viejo = R[k];
    const v = v0 && v0[k] != null ? v0[k] : viejo ? viejo.V((ahora - viejo.t0) / 1000) : 0;
    R[k] = resorte(F[k], obj[k], v, c[0], c[1], quieto() ? 0 : (c[2] || 0), EPS[k]); R[k].t0 = ahora;
  }
  if (alTerminar) { const f = alTerminar; alTerminar = null; f(false); }
  return new Promise(res => { alTerminar = res; if (!raf && congelado == null) raf = requestAnimationFrame(cuadro); });
}
function fijar(obj) { for (const k in obj) { F[k] = obj[k]; delete R[k]; } pintaForma(); }
const enReposo = () => Object.keys(R).length === 0;

// ---------------------------------------------------------------- capas de contenido
function estilo(a) {
  return {
    opacity: a.o,
    transform: 'translate3d(' + (a.x || 0) + 'px,' + (a.y || 0) + 'px,0) scale(' + (a.s == null ? 1 : a.s) + ')',
    filter: quieto() ? 'blur(0px)' : 'blur(' + (a.b || 0) + 'px)',
  };
}
/* lleva una capa a "a" desde donde esté ahora mismo (aunque esté a mitad de otra animación) */
function capa(el, a, ms, ret = 0, easing = ENTRA, inicio = null) {
  if (quieto()) { ms = Math.min(ms, 150); ret = 0; easing = 'linear'; }
  const cs = getComputedStyle(el);
  let desde = { opacity: cs.opacity, transform: cs.transform === 'none' ? 'translate3d(0,0,0) scale(1)' : cs.transform, filter: cs.filter === 'none' ? 'blur(0px)' : cs.filter };
  el.getAnimations().forEach(x => { if (x.effect && x.effect.target === el) x.cancel(); });
  if (inicio && +cs.opacity < .04) desde = estilo(inicio);
  const hasta = estilo(a);
  Object.assign(el.style, hasta);
  if (!ms) return Promise.resolve(true);
  el.style.willChange = 'opacity, transform, filter';
  const an = el.animate([desde, hasta], { duration: ms, delay: ret, easing, fill: 'backwards' });
  an._t0 = reloj();
  return an.finished.then(() => { el.style.willChange = ''; return true; }, () => false);
}
const VISIBLE = { o: 1, s: 1, b: 0 };
const OCULTA = { o: 0, s: .94, b: 6 };

// ---------------------------------------------------------------- estado
let E = { tareas: [], pr: {}, sinMov: false, auto: true, geo: null, viejas: 0, vieja: '', ultimo: '', ep: 0 };
let tareas = [], actual = null, idx = 0;
let modo = 'nada';             // nada · mini · abierta · confirma · borde · fuera
let gen = 0;                   // cada transición nueva invalida a las anteriores
let W = 369, H = 130, miniW = 100, confW = 220;
let tTrans = 0, pausaEn = null;
let enVuelo = 0;               // acciones mandadas a Java que todavía no respondieron
let refrescaPend = null;       // un refresca que llegó con acciones en vuelo: se aplica al terminar
const reducido = matchMedia('(prefers-reduced-motion: reduce)');
const quieto = () => !!E.sinMov || reducido.matches;

function geo() {
  const g = E.geo || {};
  return { x: g.x != null ? g.x : 8, y: g.y != null ? g.y : 40, ancho: g.ancho || 393, alto: g.alto || 852 };
}
const firma = t => t ? [t.id, t.t, !!t.imp, t.empezo || 0, t.cuando, t.avisos || 0].join('|') : '';

/** aplica un estado de Java; devuelve true si la tarea de enfrente cambió (título, importancia, en curso...) */
function aplicar(json) {
  const antes = firma(actual);
  try { E = Object.assign(E, typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { return false; }
  document.body.classList.toggle('sinmov', quieto());
  // lo que acaba de sonar va primero; el resto, lo importante y luego lo más atrasado
  tareas = (E.tareas || []).slice().sort((a, b) => (!!b.imp - !!a.imp) || (a.cuando - b.cuando));
  const u = E.ultimo && tareas.findIndex(t => t.id === E.ultimo);
  if (u > 0) tareas.unshift(tareas.splice(u, 1)[0]);
  const G = geo();
  W = Math.round(Math.max(260, Math.min(384, G.ancho - G.x - 16)));   // 8 dp de aire a la derecha + el rebote (≈ 7 dp)
  document.documentElement.style.setProperty('--W', W + 'px');
  if (actual) { const i = tareas.findIndex(t => t.id === actual.id); if (i >= 0) { idx = i; actual = tareas[i]; } else actual = null; }
  return !!actual && firma(actual) !== antes;
}

/** lo mismo que calcula Motor.premiar: cuánto ganas si lo haces ya */
function puntos(t) {
  const p = E.pr || {}, hoy = ymd(Date.now()), ayer = ymd(Date.now() - DIA);
  let r = p.racha || 0; if (p.ultDia !== hoy) r = p.ultDia === ayer ? r + 1 : 1;
  const base = t.orig || t.cuando, momento = t.empezo || Date.now();
  const aT = !!base && momento <= base + 15 * MIN && !t.pos;
  return { g: 10 + (aT ? 10 : 0) + (t.imp ? 5 : 0) + Math.min(r, 10), racha: r };
}
const otras = () => tareas.length - 1 + (E.viejas || 0);

// ---------------------------------------------------------------- pintar
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** la fila de arriba en tres largos; se usa la más larga que quepa */
function metas(t) {
  const ahora = Date.now(), min = Math.max(0, Math.round((ahora - t.cuando) / MIN)), n = t.avisos || 0;
  const pre = t.imp ? '<b>Importante</b> · ' : '';
  let l;
  if (t.empezo) {
    const m = hace(Math.max(1, Math.round((ahora - t.empezo) / MIN)));
    l = ['Empezaste a las ' + hora(t.empezo) + ' · ' + m, 'En curso · ' + m, 'En curso'];
  } else if (min < 2) {
    const g = '<strong>Es ahora</strong>';
    return [pre + g + ' · ganas +' + puntos(t).g, pre + g, g];
  } else {
    const hoy = ymd(t.cuando) === ymd(ahora), cuando = hoy ? 'las ' + hora(t.cuando) : 'el ' + fecha(t.cuando);
    l = n >= 3 ? ['Te lo recordé ' + n + ' veces · ' + hace(min), n + ' avisos · ' + hace(min), hace(min)]
      : ['Era para ' + cuando + ' · ' + hace(min), (hoy ? hora(t.cuando) : fecha(t.cuando)) + ' · ' + hace(min), hace(min)];
  }
  return [pre + esc(l[0]), pre + esc(l[1]), pre + esc(l[2]), esc(l[2])];
}
function pintarMeta(t) {
  const el = $('meta');
  for (const m of metas(t)) { el.innerHTML = m; if (el.scrollWidth <= el.clientWidth + 1) break; }
}
function pintar() {
  if (!actual) actual = tareas[idx] || tareas[0];
  const t = actual; if (!t) return;
  isla.classList.toggle('imp', !!t.imp);
  isla.classList.toggle('tarde', !t.empezo && (Date.now() - t.cuando) / MIN >= 2);
  const mas = $('mas'), o = otras();
  pintarMas();
  $('tit').textContent = t.t || 'Recordatorio';
  $('hechoTxt').textContent = t.empezo ? 'Terminé' : 'Hecho';
  $('haciendo').textContent = t.empezo ? 'Sigo en eso' : 'Ya empecé';
  pintarMeta(t);
  ajustarBotones();
  isla.setAttribute('aria-label', 'Recordatorio: ' + (t.t || ''));
  H = Math.ceil(cont.offsetHeight);
  pintarMini();
}
/* "+N más": pasa a la siguiente; en la última reciente (si hay viejas) abre la lista completa, y lo dice */
function pintarMas() {
  const mas = $('mas'), o = otras(), todo = idx >= tareas.length - 1 && E.viejas > 0;
  mas.hidden = o < 1; mas.textContent = '+' + o + ' más' + (todo ? ' · ver todo' : '');
  mas.setAttribute('aria-label', todo ? 'Ver todo en la app (' + o + ' más)' : 'Ver ' + o + ' más');
}
/* las etiquetas no cambian nunca ("Ya empecé", "Sigo en eso"); si con letra grande no caben, primero se aprietan los
   márgenes y, como último recurso, el ✓ de "Hecho" se queda sin ícono (el texto sigue) */
function ajustarBotones() {
  const bs = [...$('fila1').children], corta = () => bs.some(b => b.scrollWidth > b.clientWidth + .5);
  isla.classList.remove('apretada', 'sin-ico');
  if (corta()) isla.classList.add('apretada');
  if (corta()) isla.classList.add('sin-ico');
}
function pintarMini() {
  const t = actual || tareas[0]; if (!t) return;
  const n = tareas.length, min = Math.round((Date.now() - t.cuando) / MIN);
  // corto (≈ 100 dp como mucho): un relojito y "5 min"; "ahora" y "en curso" sin reloj
  $('cuanto').textContent = t.empezo ? 'en curso' : min < 2 ? 'ahora' : corto(min);
  $('cuanto').hidden = n > 1;
  $('relojMini').style.display = n > 1 || t.empezo || min < 2 ? 'none' : '';
  $('cuenta').hidden = n < 2; $('cuenta').textContent = n;
  mini.classList.toggle('solo-cuenta', n > 1);
  miniW = Math.max(80, Math.ceil(mini.offsetWidth));
  marca.classList.toggle('varias', n > 1);
}

// ---------------------------------------------------------------- la ventana de Android
/* En reposo mide la forma + MX/MT/MB. Durante un resorte, lo que haga falta (se pide antes de moverse). El origen solo
   cambia (arriba ↔ borde) con todo invisible, así la isla nunca salta. */
let vent = [0, 0, 0, 0], ventProm = null, ventAck = null, ancla = 'arriba';
function ventana(x, y, w, h) {
  const G = geo();
  x = Math.round(x); y = Math.round(y);
  w = Math.ceil(Math.min(w, G.ancho - x)); h = Math.ceil(Math.min(h, G.alto - y));
  if (x === vent[0] && y === vent[1] && w === vent[2] && h === vent[3]) return ventProm || Promise.resolve();
  const espera = x !== vent[0] || y !== vent[1] || w > vent[2] || h > vent[3];
  const viejaX = vent[0], viejaY = vent[1];
  vent = [x, y, w, h];
  colocarIsla();
  try { N.ventana(x, y, w, h); } catch (e) { }
  if (!espera) { ventProm = null; return Promise.resolve(); }
  // espera el aviso de Java (y que el WebView ya tenga el tamaño nuevo), 400 ms como mucho
  const movida = x !== viejaX || y !== viejaY;
  const p = new Promise(res => {
    let ack = false, hecho = false;
    const fin = () => { if (hecho) return; hecho = true; removeEventListener('resize', mira); if (ventProm === p) ventProm = null; res(); };
    // si solo creció, basta con que el WebView ya tenga el tamaño (eso pasa después del layout de la ventana);
    // si cambió de lugar, además el aviso de Java
    const mira = () => { if ((ack || !movida) && innerWidth >= w - 1 && innerHeight >= h - 1) fin(); };
    ventAck = () => { ack = true; mira(); setTimeout(mira, 34); };
    addEventListener('resize', mira); setTimeout(fin, 400);
  });
  ventProm = p; return p;
}
window.tamanoListo = () => { if (ventAck) ventAck(); };
/* dónde va la isla dentro de la página según la ventana pedida */
function colocarIsla() {
  const G = geo();
  if (ancla === 'borde') { isla.style.left = (TAB.oculto - TAB.forma) + 'px'; isla.style.top = (TAB.h - TAB.alto) / 2 + 'px'; }
  else { isla.style.left = (G.x - vent[0]) + 'px'; isla.style.top = (G.y - vent[1]) + 'px'; }
}
/** margen para la sombra [izq, arriba, der, abajo]: cerrada lleva una sombra mínima y solo 3 a la derecha y 4 abajo,
    para tapar lo menos posible de la app. Izquierda y arriba no cambian nunca: el origen de la ventana queda fijo y
    la isla no salta dentro de ella mientras Android la mueve. */
const margen = () => isla.classList.contains('chica') ? [MX, MT, 3, 4] : [MX, MT, MX, MB];
const ventArriba = (w, h) => { const G = geo(), [ml, mt, mr, mb] = margen(); return ventana(G.x - ml, G.y - mt, w + ml + mr, h + mt + mb); };
/** antes de un resorte: la ventana cubre lo de ahora, el destino y el rebote */
const crecer = (w, h) => {     // siempre con el margen de la sombra grande (la chica solo vale en reposo)
  const G = geo(); return ventana(G.x - MX, G.y - MT, Math.max(F.w, w) + 14 + 2 * MX, Math.max(F.h, h) + 8 + MT + MB);
};
/** al quedar quieta: la ventana vuelve a medir la forma */
function reposo() {
  if (ancla !== 'arriba' || congelado != null || tocando) return;
  if (!/^(mini|abierta|confirma)$/.test(modo) || F.o < .99 || Math.abs(F.s - 1) > .01 || Math.abs(F.x) > .5 || Math.abs(F.y) > .5) return;
  ventArriba(F.w, F.h);
}
function ventBorde() {
  const G = geo();
  return ventana(0, Math.round(G.alto * .38 - TAB.h / 2), TAB.w, TAB.h);
}

// ---------------------------------------------------------------- tiempos
const espera = ms => new Promise(r => setTimeout(r, quieto() ? Math.min(ms, 400) : ms));
function arrancar() {
  tTrans = reloj();
  if (pausaEn != null) { const p = pausaEn; pausaEn = null; queueMicrotask(() => congelar(p)); }
}
function tic(fuerte, ms) { setTimeout(() => { if (congelado == null) try { N.tic && N.tic(!!fuerte); } catch (e) { } }, ms || 0); }
let relojCierre = 0, msCierre = 4000, relojRetiro = 0, relojOlvido = 0, relojConf = 0, tocando = false;
function pararRelojes() { clearTimeout(relojCierre); clearTimeout(relojRetiro); clearTimeout(relojOlvido); clearTimeout(relojConf); }
function programarCierre(ms) {
  clearTimeout(relojCierre); if (ms) msCierre = ms;
  if (modo !== 'abierta' || tocando) return;
  relojCierre = setTimeout(() => { if (modo === 'abierta' && !tocando) plegar(); }, msCierre);
}
function programarRetiro() {
  clearTimeout(relojRetiro);
  relojRetiro = setTimeout(() => { if (modo === 'mini' && !tocando) retirar(); else if (modo === 'mini') programarRetiro(); }, RETIRO);
}

/* ---------------------------------------------------------------- coreografía */

/* aparece arriba: la pastilla nace desde el hilo y, si toca, se abre */
async function aparecer(auto) {
  const g = ++gen; pararRelojes(); modo = 'mini'; ancla = 'arriba';
  actual = tareas[0]; idx = 0;
  isla.hidden = false; isla.classList.remove('abierta', 'borde'); isla.classList.toggle('chica', !auto);
  fijar({ w: 96, h: 34, s: .5, o: 0, x: 0, y: 0 });
  capa(cont, OCULTA, 0); capa(conf, OCULTA, 0); capa(mini, VISIBLE, 0); capa(hilo, VISIBLE, 0); capa(marca, { o: 0 }, 0);
  luego(false, true);
  pintar();
  fijar({ w: miniW });
  await (auto ? crecer(W, H) : crecer(miniW, 34));
  if (g !== gen) return;
  arrancar();
  const llego = mover({ s: 1, o: 1 }, { s: [.42, .6], o: [.22, 1] });
  tic(false, 60);
  if (auto) { await espera(260); if (g !== gen) return; abrir(6000); }
  else { programarRetiro(); await llego; }
}

/* se abre: la forma primero (ancho rápido, alto un poco detrás), el contenido después */
async function abrir(ms) {
  const g = ++gen, venia = modo; pararRelojes(); modo = 'abierta';
  if (!actual) actual = tareas[idx] || tareas[0];
  if (!actual) return;
  luego(false, true); pintar();
  await crecer(W, H);
  if (g !== gen) return;
  isla.classList.remove('chica');               // la sombra grande, recién cuando la ventana ya tiene lugar para ella
  isla.classList.add('abierta'); isla.classList.remove('tocable');
  setTimeout(() => { if (g === gen && modo === 'abierta') isla.classList.add('tocable'); }, quieto() ? 0 : 230);   // nada de botones fantasma
  arrancar();
  mover({ w: W, h: H, s: 1, o: 1, x: 0, y: 0 }, { w: [.5, .76], h: [.55, .74, .03], s: [.4, .9], o: [.2, 1], x: [.4, .9], y: [.45, .8] });
  capa(mini, { o: 0, s: .9, b: 4 }, 120, 0, SALE);
  if (venia === 'confirma') { capa(conf, { o: 0, s: .94, b: 4 }, 130, 0, SALE); capa(hilo, VISIBLE, 260, 120, ENTRA, { o: 0, s: .7, b: 0 }); }
  else capa(hilo, VISIBLE, 160);
  capa(cont, VISIBLE, 380, 90, ENTRA, OCULTA);
  tic(false, 150);
  programarCierre(ms || 4000);
}

/* se cierra: el contenido se va primero, la forma vuelve sin rebote; a los 10 s se va al borde */
async function plegar() {
  const g = ++gen; pararRelojes(); modo = 'mini';
  pintarMini();
  isla.classList.remove('abierta', 'tocable'); isla.classList.add('chica');
  arrancar();
  capa(cont, { o: 0, s: .96, b: 4 }, 130, 0, SALE);
  capa(mini, VISIBLE, 240, 190, ENTRA, { o: 0, s: .9, b: 4 });
  capa(hilo, VISIBLE, 160);
  programarRetiro();
  const ok = await mover({ w: miniW, h: 34, s: 1, o: 1, x: 0, y: 0 }, { todo: [.4, .9, .05] });
  if (!ok || g !== gen) return;
  luego(false, true);
}

/* se retira al borde: la pastilla se recoge en su hilo y una pestañita asoma desde el borde izquierdo */
async function retirar(v) {
  const g = ++gen; pararRelojes(); modo = 'borde';
  isla.classList.remove('abierta', 'tocable');    // la sombra chica se queda: la pestaña tiene la suya (.borde)
  arrancar();
  capa(mini, { o: 0, s: .9, b: 3 }, 140, 0, SALE); capa(cont, { o: 0 }, 120, 0, SALE);
  capa(hilo, { o: 0, s: .6, b: 0 }, 180, 40, SALE);
  const ok = await mover({ w: 34, h: 34, s: .55, o: 0, y: v ? -20 : 0 }, { w: [.36, .92], h: [.36, .92], s: [.3, 1, .1], o: [.22, 1, .14], y: [.3, 1] }, v ? { y: Math.min(v, -200) } : null);
  if (!ok || g !== gen) return;
  ancla = 'borde'; isla.classList.add('borde');
  await ventBorde();
  if (g !== gen) return;
  fijar({ w: TAB.forma, h: TAB.alto, s: 1, o: 1, x: -TAB.forma, y: 0 });
  capa(marca, VISIBLE, 0);
  arrancar();
  mover({ x: 0 }, { x: [.42, .7] });
  relojOlvido = setTimeout(() => { if (modo === 'borde') descartar(); }, OLVIDO);
}

/* quitar la pestaña (toque largo, empujarla, o 30 min): un toque háptico corto y se desvanece */
async function descartar() {
  const g = ++gen; pararRelojes(); modo = 'fuera';
  tic(false);
  arrancar();
  const ok = await mover({ o: 0, x: -6 }, { o: [.24, 1], x: [.3, 1] });
  if (ok && g === gen) terminar();
}

/* vuelve del borde (tocaste la pestaña, o llegó otra insistencia): la pestaña se mete y la isla aparece abierta */
async function volver(auto = true) {
  const g = ++gen; pararRelojes(); modo = 'fuera';
  arrancar();
  const ok = await mover({ x: -TAB.forma - 2 }, { x: [.28, 1] });
  if (!ok || g !== gen) return;
  ancla = 'arriba'; isla.classList.remove('borde', 'chica'); fijar({ o: 0 });
  aparecer(auto);
}

/* después de una acción: la isla se vuelve una cápsula con el resultado; luego sigue con la próxima o se va */
let confirmando = null;     // { tipo, t, g }
async function confirmar(tipo, pts, t) {
  const g = ++gen; pararRelojes(); modo = 'confirma';
  confirmando = { tipo, t, g: pts, t0: performance.now() };
  isla.classList.remove('abierta', 'tocable', 'chica');
  pintarConf(tipo, pts, t);
  confW = medirConf();                          // la forma se mide con los puntos previstos (casi siempre los mismos)...
  if (tipo === 'hecho') textosHecho(null, t);   // ...pero el texto no promete puntos hasta que Motor responda con hecha()
  arrancar();
  capa(cont, { o: 0, s: .96, b: 4 }, 120, 0, SALE);
  capa(hilo, { o: 0, s: .7, b: 0 }, 120, 0, SALE);
  capa(conf, VISIBLE, 340, 110, ENTRA, { o: 0, s: .9, b: 6 });
  const ico = $('ico'); ico.classList.remove('juega'); void ico.offsetWidth; ico.classList.add('juega');
  const bar = conf.querySelector('.cuenta-atras'); if (bar) { bar.classList.remove('corre'); void bar.offsetWidth; bar.classList.add('corre'); }
  conf.querySelectorAll('*').forEach(el => el.getAnimations().forEach(a => { a._t0 = tTrans; }));
  mover({ w: confW, h: 56, s: 1, o: 1, x: 0, y: 0 }, { w: [.48, .76, .03], h: [.48, .8, .03], todo: [.4, .9] });
  tic(tipo === 'hecho', 230);
  // tiempo de lectura fijo (también con movimiento reducido); con "Hecho", 4 s para poder deshacer
  relojConf = setTimeout(() => { if (g === gen) seguir(); }, tipo === 'hecho' && pts !== 0 ? 4000 : 2000);
}
/** ancho de la cápsula, nunca más que el espacio que hay (pantalla − x − 8): si no cabe, sin segunda línea; si aún no, con "…" */
function medirConf() {
  const G = geo(), cabe = Math.floor(Math.min(W, G.ancho - G.x - 8));
  conf.classList.remove('estrecha', 'forzada'); conf.style.width = '';
  let w = Math.ceil(conf.offsetWidth);
  if (w > cabe) { conf.classList.add('estrecha'); w = Math.ceil(conf.offsetWidth); }
  if (w > cabe) { conf.classList.add('forzada'); conf.style.width = cabe + 'px'; w = cabe; }
  return w;
}
function seguir() {
  clearTimeout(relojConf); confirmando = null;
  if (tareas.length) { idx = 0; actual = tareas[0]; abrir(6000); } else salir();
}

function pintarConf(tipo, pts, t) {
  const ico = $('ico'), A = $('confA'), B = $('confB'), en = m => hora(Date.now() + m * MIN);
  const conBoton = tipo === 'hecho' && pts !== 0;
  $('deshacer').hidden = !conBoton; conf.classList.toggle('con-boton', conBoton);
  if (tipo === 'hecho') {
    ico.innerHTML = '<svg viewBox="0 0 36 36"><circle class="disco" cx="18" cy="18" r="18"/><path class="marca-ok" d="M11 18.6 15.9 23.2 25.4 13.4"/></svg>';
    textosHecho(pts, t);
  } else if (tipo === 'haciendo') {
    ico.innerHTML = '<svg viewBox="0 0 36 36"><circle class="fondo" cx="18" cy="18" r="18"/><path class="nudo" pathLength="100" d="M7.5 21.5 C 10.5 21.5, 12.8 21.8, 15.4 20.6 C 18.1 19.4, 19.9 16.9, 18.6 15.6 C 17.3 14.3, 14.8 15.9, 15.8 18.5 C 16.7 20.9, 19.6 22, 22.6 21.7 C 24.9 21.5, 26.6 20.9, 28.5 20.4"/></svg>';
    A.textContent = t.empezo ? 'Sigue así' : '¡Dale!';
    B.textContent = 'Te pregunto a las ' + en(60);
  } else if (tipo === 'p15' || tipo === 'p60') {
    // un temporizador: el arco llena un cuarto (15 min) o la vuelta entera (1 hora)
    const m = tipo === 'p15' ? 15 : 60, largo = m === 15 ? 25 : 100;
    ico.innerHTML = '<svg viewBox="0 0 36 36"><circle class="fondo" cx="18" cy="18" r="18"/><circle class="pista" cx="18" cy="18" r="10"/>'
      + '<circle class="arco" cx="18" cy="18" r="10" pathLength="100" style="--largo:' + largo + '"/><circle class="eje" cx="18" cy="18" r="1.8"/></svg>';
    A.textContent = 'Te aviso a las ' + en(m);
    B.textContent = m === 15 ? 'Dentro de 15 min' : 'Dentro de 1 hora';
  } else if (tipo === 'falla') {
    ico.innerHTML = '<svg viewBox="0 0 36 36"><circle class="fondo" cx="18" cy="18" r="18"/><path class="raya" d="M12.5 18 23.5 18"/></svg>';
    A.textContent = 'No se pudo deshacer'; B.textContent = 'Ya no estaba en tus pendientes';
  } else {
    ico.innerHTML = '<svg viewBox="0 0 36 36"><circle class="fondo" cx="18" cy="18" r="18"/><path class="raya" d="M12.5 18 23.5 18"/></svg>';
    A.textContent = 'Listo'; B.textContent = t.rep ? 'Me la salto solo esta vez' : 'La quité de tus pendientes';
  }
}
function textosHecho(pts, t) {
  const A = $('confA'), B = $('confB');
  if (pts == null) { A.textContent = '¡Hecho!'; B.textContent = t.empezo ? 'Terminado. ¡Bien!' : 'Una cosa menos'; return; }
  if (pts === 0) { A.textContent = 'Listo'; B.textContent = 'Ya estaba marcada'; return; }
  A.textContent = '+' + pts + ' puntos';
  const r = puntos(t).racha;
  B.textContent = t.empezo ? 'Terminado. ¡Bien!' : r > 1 ? 'Llevas ' + r + ' días seguidos' : 'Una cosa menos';
}

/* "Deshacer": vuelve la tarea y la isla se abre con ella */
function deshacer() {
  const c = confirmando; if (!c || c.tipo !== 'hecho') return;
  confirmando = null; clearTimeout(relojConf);
  const t = c.t;
  if (!tareas.some(x => x.id === t.id)) tareas.unshift(t);
  E.tareas = [t].concat((E.tareas || []).filter(x => x.id !== t.id));
  actual = t; idx = tareas.indexOf(t);
  llamar(() => N.deshacer(t.id));
  tic(false);
  abrir(6000);
}

/* no queda nada: se encoge hasta el hilo y desaparece */
async function salir() {
  const g = ++gen; pararRelojes(); modo = 'fuera';
  isla.classList.remove('abierta', 'tocable');
  arrancar();
  if (ancla === 'borde') { const ok = await mover({ x: -TAB.forma - 2 }, { x: [.28, 1] }); if (ok && g === gen) terminar(); return; }
  for (const el of [cont, conf, mini]) capa(el, { o: 0, s: .92, b: 4 }, 130, 0, SALE);
  capa(hilo, { o: 0, s: .6, b: 0 }, 200, 60, SALE);
  const ok = await mover({ w: 34, h: 34, s: .55, o: 0, x: 0, y: 0 }, { w: [.38, .92], h: [.38, .92], s: [.32, 1, .12], o: [.22, 1, .16] });
  if (!ok || g !== gen) return;
  terminar();
}
function terminar() {
  pararRelojes();
  isla.hidden = true; modo = 'nada'; actual = null; ancla = 'arriba'; isla.classList.remove('borde');
  vent = [0, 0, 0, 0];
  try { N.cerrar(E.ep || 0); } catch (e) { }
}

/* "Luego": la fila de botones cambia por las opciones, sin cambiar la forma */
function luego(si, sinAnim) {
  const uno = $('fila1'), dos = $('fila2');
  isla.classList.toggle('luego', si);
  dos.setAttribute('aria-hidden', String(!si)); uno.setAttribute('aria-hidden', String(si));
  dos.querySelectorAll('button').forEach(b => b.tabIndex = si ? 0 : -1);
  uno.querySelectorAll('button').forEach(b => b.tabIndex = si ? -1 : 0);
  const ms = sinAnim ? 0 : 1;
  capa(si ? uno : dos, { o: 0, x: si ? -18 : 18, s: 1, b: 3 }, ms && 140, 0, SALE);
  capa(si ? dos : uno, VISIBLE, ms && 300, ms && 70, ENTRA, { o: 0, x: si ? 18 : -18, s: 1, b: 3 });
}

/* "+N más": pasa a la siguiente; con las viejas (de más de un día) al final, abre la pantalla completa */
async function siguiente() {
  if (idx >= tareas.length - 1 && E.viejas > 0) { clearTimeout(relojCierre); try { N.abrir(E.vieja); } catch (e) { } return; }
  if (tareas.length < 2) return;
  const g = gen;
  idx = (idx + 1) % tareas.length; actual = tareas[idx];
  capa(cuerpo, { o: 0, x: -16, s: 1, b: 3 }, 120, 0, SALE);
  await espera(110); if (g !== gen || modo !== 'abierta') return;
  pintar();
  await crecer(W, H); if (g !== gen) return;
  mover({ h: H }, { h: [.45, .8] });
  capa(cuerpo, VISIBLE, 300, 0, ENTRA, { o: 0, x: 16, s: 1, b: 3 });
  programarCierre(6000);
}

/* la tarea de enfrente cambió desde afuera (otra alarma, la app, la notificación) */
async function cambiarEnVivo(empujon) {
  const g = gen, antes = H; pintar();
  capa(cuerpo, VISIBLE, 300, 0, ENTRA, { o: 0, x: 0, s: .98, b: 4 });
  if (H === antes && !empujon) return;
  await crecer(W, Math.max(H, antes) + (empujon ? 6 : 0));   // la ventana primero: la sombra nunca se corta
  if (g !== gen || modo !== 'abierta') return;
  mover({ h: H }, { h: empujon ? [.42, .5] : [.45, .8] }, empujon ? { h: 160 } : null);
}

/* el ancho cambió (giraste el celular) */
async function reacomodar() {
  if (modo !== 'abierta') return;
  const g = gen; pintar();
  await crecer(W, H); if (g !== gen) return;
  mover({ w: W, h: H }, { todo: [.45, .85] });
}

// ---------------------------------------------------------------- acciones (primero la animación, después Java)
function llamar(fn) {
  enVuelo++;
  requestAnimationFrame(() => setTimeout(() => { try { fn(); } catch (e) { enVuelo = Math.max(0, enVuelo - 1); } }, 0));
}
function actuar(tipo) {
  const t = actual; if (!t || modo !== 'abierta') return;
  const g = tipo === 'hecho' ? puntos(t).g : 0;     // la vista previa; Java corrige con hecha()
  tareas = tareas.filter(x => x.id !== t.id); E.tareas = (E.tareas || []).filter(x => x.id !== t.id);
  actual = null; idx = 0;
  confirmar(tipo, g, t);
  llamar(() => N.accion(t.id, tipo));
}
/** Java terminó la acción: puntos reales y el estado nuevo */
window.hecha = (id, tipo, g, json) => {
  enVuelo = Math.max(0, enVuelo - 1);
  if (json && !enVuelo) { const gA = JSON.stringify(geo()); aplicar(json); refrescaPend = null; if (modo !== 'confirma') pintarMini(); seguirGeo(gA); }
  else if (!enVuelo && refrescaPend) { const j = refrescaPend; refrescaPend = null; window.refresca(j); }
  const c = confirmando;
  if (tipo !== 'hecho' || !c || c.t.id !== id || c.tipo !== 'hecho') return;
  g = +g || 0;
  // si Motor tardó y la cápsula ya se lee, "¡Hecho!" se queda (es cierto) en vez de cambiar a la vista; 0 puntos sí se corrige
  const tarde = performance.now() - c.t0 > 150;
  if (!(tarde && g > 0)) textosHecho(g, c.t);
  if (g === c.g) return;
  c.g = g;
  $('deshacer').hidden = g === 0; conf.classList.toggle('con-boton', g !== 0);
  if (g === 0) { clearTimeout(relojConf); const gg = gen; relojConf = setTimeout(() => { if (gg === gen) seguir(); }, 2000); }
  const nw = medirConf();
  if (nw !== confW) { confW = nw; crecer(confW, 56).then(() => modo === 'confirma' && mover({ w: confW }, { w: [.4, .85] })); }
};
window.deshecho = (id, ok, json) => {
  enVuelo = Math.max(0, enVuelo - 1);
  const gA = JSON.stringify(geo());
  if (!ok) {
    // ya no existía (la borraste en la app...): fuera de la lista y un aviso corto; después sigue o se va
    const t = (actual && actual.id === id) ? actual : { id, t: '' };
    if (json) aplicar(json);
    tareas = tareas.filter(x => x.id !== id); E.tareas = (E.tareas || []).filter(x => x.id !== id);
    actual = null; idx = 0; seguirGeo(gA);
    if (/^(abierta|mini|confirma)$/.test(modo)) confirmar('falla', 0, t);
    return;
  }
  if (json && !enVuelo) { if (aplicar(json) && modo === 'abierta') cambiarEnVivo(); seguirGeo(gA); }
};
/** cambió dónde vive la isla (giro, recorte) mientras había una acción en vuelo: la ventana va al lugar nuevo */
function seguirGeo(gAntes) {
  if (JSON.stringify(geo()) === gAntes || modo === 'nada' || modo === 'fuera') return;
  if (ancla === 'borde') ventBorde(); else if (modo === 'abierta') reacomodar(); else crecer(F.w, F.h);
}

// ---------------------------------------------------------------- toques
let suprimirClic = false;
/** ¿el toque cae en la mitad derecha de la cápsula? (toda esa mitad es Deshacer, no solo el botón) */
function enMitadDeshacer(e) {
  if (!e.target.closest('#isla')) return false;
  const r = isla.getBoundingClientRect();
  return e.clientX >= r.left + r.width / 2;
}
document.addEventListener('click', e => {
  if (suprimirClic) { suprimirClic = false; e.preventDefault(); e.stopPropagation(); return; }
  if (modo === 'borde') return volver(true);                 // toda la ventana es la pestaña (10 dp + 6 de margen)
  if (modo === 'mini') return abrir(4000);                   // la pastilla y su margen mínimo
  if (modo === 'confirma') {
    const c = confirmando; if (!c) return;
    const conDeshacer = !$('deshacer').hidden;
    if (conDeshacer) {
      // durante los 4 s: la mitad derecha deshace (aunque sea el primer medio segundo); el resto no hace nada
      if (enMitadDeshacer(e)) deshacer();
      return;
    }
    if (performance.now() - c.t0 < 450) return;               // el segundo toque de un doble toque no salta la confirmación
    seguir();
    return;
  }
  if (modo !== 'abierta') return;
  if (!e.target.closest('#isla')) return plegar();          // el margen de la sombra cuenta como "fuera"
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  programarCierre(4000);
  if (a === 'abrir') { if (actual) { clearTimeout(relojCierre); try { N.abrir(actual.id); } catch (x) { } } }
  else if (a === 'mas') siguiente();
  else if (a === 'luego') { luego(true); tic(false); }
  else if (a === 'volver') luego(false);
  else if (/^(hecho|haciendo|p15|p60|nohare)$/.test(a)) actuar(a);
}, true);

/* gestos: deslizar hacia arriba guarda (abierta → cerrada → borde). La pestaña no se jala: se toca (abre), se deja el
   dedo 0.5 s (la quita) o se empuja hacia el borde (la quita). Así el "atrás" del sistema, que es deslizar desde el
   borde hacia adentro, nunca la abre. */
(() => {
  let x0 = 0, y0 = 0, dx = 0, dy = 0, arrastra = false, muestras = [], id = null, s0 = false, largo = 0, capturado = false;
  const reiniciar = () => {
    clearTimeout(largo); id = null; tocando = false; capturado = false;
    if (modo === 'mini') mover({ s: 1, y: 0 }, { s: [.3, .7], y: [.4, .8] });
    if (modo === 'abierta') { mover({ y: 0 }, { y: [.4, .8] }); programarCierre(4000); }
    if (modo === 'borde') mover({ o: 1, x: 0 }, { o: [.2, 1], x: [.3, .8] });
  };
  addEventListener('pointerdown', e => {
    if (!/^(mini|abierta|borde)$/.test(modo)) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; arrastra = false; capturado = false; muestras = [[e.timeStamp, e.clientX, e.clientY]];
    tocando = true; clearTimeout(relojCierre);
    s0 = false;
    if (modo === 'mini') {
      s0 = true; mover({ s: .96 }, { s: [.2, 1] });          // responde al dedo al instante
      crecer(W, H);                                          // y prepara la ventana por si es un toque
    } else if (modo === 'borde') {
      mover({ o: .7 }, { o: [.15, 1] });                     // se oscurece un poco (sin salirse de su ventana)
      largo = setTimeout(() => {                             // toque largo: se va
        if (id == null || arrastra || modo !== 'borde') return;
        id = null; tocando = false; suprimirClic = true; setTimeout(() => { suprimirClic = false; }, 600);
        descartar();
      }, LARGO);
    }
  });
  addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    dx = e.clientX - x0; dy = e.clientY - y0;
    muestras.push([e.timeStamp, e.clientX, e.clientY]); if (muestras.length > 6) muestras.shift();
    if (!arrastra && Math.hypot(dx, dy) > 8) {
      arrastra = true; clearTimeout(largo);                  // ya no es un toque: ningún botón se activa
      try { document.documentElement.setPointerCapture(id); capturado = true; } catch (x) { }
    }
    if (modo === 'borde') { if (dx < -2) clearTimeout(largo); fijar({ x: Math.max(-6, Math.min(0, dx * .6)) }); return; }
    if (!arrastra) return;
    if (dy < 0 || modo === 'abierta') fijar({ y: dy < 0 ? dy : dy * .25 });
  });
  // el dedo salió de la ventana sin captura (en Android no pasa; en el banco de pruebas sí): se cancela, nada se activa
  document.documentElement.addEventListener('pointerleave', e => {
    if (e.pointerId !== id || capturado) return;
    suprimirClic = true; setTimeout(() => { suprimirClic = false; }, 350);
    reiniciar();
  });
  const suelta = e => {
    if (e.pointerId !== id) return; id = null; tocando = false; clearTimeout(largo);
    const a = muestras[0], b = muestras[muestras.length - 1], dt = Math.max(1, b[0] - a[0]);
    const vy = (b[2] - a[2]) / dt * 1000;
    if (modo === 'borde') {
      if (dx < -4) { suprimirClic = true; setTimeout(() => { suprimirClic = false; }, 350); descartar(); return; }   // empujada al borde
      mover({ o: 1, x: 0 }, { o: [.2, 1], x: [.3, .8] });
      if (arrastra) { suprimirClic = true; setTimeout(() => { suprimirClic = false; }, 350); }   // jalarla no la abre
      return;
    }
    if (s0 && modo === 'mini') mover({ s: 1 }, { s: [.3, .7] });
    if (!arrastra) { if (modo === 'abierta') programarCierre(4000); return; }
    suprimirClic = true; setTimeout(() => { suprimirClic = false; }, 350);
    if (dy < -26 || vy < -420) {
      if (modo === 'abierta') { plegar(); mover({ y: 0 }, { y: [.42, .82] }, { y: vy }); }
      else retirar(vy);
    } else {
      mover({ y: 0 }, { y: [.4, .75] }, { y: vy });
      if (modo === 'abierta') programarCierre(4000);
    }
  };
  addEventListener('pointerup', suelta);
  addEventListener('pointercancel', suelta);
})();

// ---------------------------------------------------------------- entradas desde Java
/** llega un recordatorio (alarma nueva o insistencia): aparece y se abre con lo que acaba de sonar */
window.llega = json => {
  aplicar(json);
  if (!tareas.length) { if (modo !== 'nada' && modo !== 'fuera') salir(); return; }
  const auto = E.auto !== false;
  if (modo === 'confirma') {                                 // llegó otra: se muestra apenas se lea la confirmación
    const c = confirmando, g = gen, falta = c ? Math.max(0, 1500 - (performance.now() - c.t0)) : 0;
    clearTimeout(relojConf); relojConf = setTimeout(() => { if (g === gen) seguir(); }, falta);
    return;
  }
  actual = tareas[0]; idx = 0;
  if (modo === 'nada' || modo === 'fuera') return aparecer(auto);
  if (modo === 'borde') return volver(auto);
  if (modo === 'mini') { if (auto) return abrir(6000); pintarMini(); programarRetiro(); return; }
  if (modo === 'abierta') { cambiarEnVivo(true); tic(false, 0); programarCierre(6000); }
};
/** cambió algo (lo marcaste en la notificación o en la app, giraste el celular): sin llamar la atención */
window.refresca = json => {
  if (enVuelo) { refrescaPend = json; return; }            // se aplica cuando la acción responda (ver hecha/deshecho)
  const wAntes = W, gAntes = JSON.stringify(geo());
  const cambio = aplicar(json);
  if (modo === 'nada' || modo === 'fuera' || modo === 'confirma') return;
  if (JSON.stringify(geo()) !== gAntes && modo !== 'abierta') seguirGeo(gAntes);   // giraste el celular: la ventana al lugar nuevo
  if (!tareas.length) return salir();
  if (modo === 'abierta') {
    if (W !== wAntes) return reacomodar();
    if (!actual) { actual = tareas[0]; idx = 0; return cambiarEnVivo(); }
    if (cambio) return cambiarEnVivo();
    pintarMas(); pintarMeta(actual);
  } else if (modo === 'mini') {
    const antes = miniW; if (!actual) actual = tareas[0]; pintar();
    if (miniW !== antes) crecer(miniW, 34).then(() => modo === 'mini' && mover({ w: miniW }, { w: [.4, .85] }));
  } else if (modo === 'borde') pintarMini();
};
/** tocaste fuera de la ventana */
window.fuera = () => { if (modo === 'abierta' && !tocando) plegar(); };

// si las letras terminan de cargar después de pintar, se vuelve a medir lo que depende del ancho del texto
document.fonts.addEventListener('loadingdone', () => { if (actual && modo !== 'nada') { ajustarBotones(); pintarMeta(actual); } });

// el "hace 5 min" se mantiene al día
setInterval(() => { if (modo === 'abierta' && actual) pintarMeta(actual); if (modo === 'mini' || modo === 'borde') pintarMini(); }, 30000);

// ---------------------------------------------------------------- pruebas (Playwright / PC)
function congelar(ms) {
  congelado = tTrans + ms;
  cancelAnimationFrame(raf); raf = 0;
  pasoForma(congelado);
  for (const an of document.getAnimations()) {
    an.pause();
    if (an._t0 != null) an.currentTime = Math.max(0, congelado - an._t0);
  }
}
window.__isla = {
  pausarEn(ms) { pausaEn = ms; },
  congelar,
  soltar() { congelado = null; document.getAnimations().forEach(a => a.play()); if (!raf) raf = requestAnimationFrame(cuadro); },
  abrir: () => abrir(6000), plegar, salir, siguiente, actuar, luego, retirar: () => retirar(), volver: () => volver(true), deshacer, descartar,
  estado: () => ({ modo, ancla, W, H, miniW, confW, F: Object.assign({}, F), ventana: vent.slice(), tareas: tareas.length, enVuelo, actual: actual && actual.id }),
  medir(ms) {
    return new Promise(res => {
      const d = []; let ant = 0; const t0 = performance.now();
      const f = t => { if (ant) d.push(t - ant); ant = t; if (t - t0 < ms) requestAnimationFrame(f); else res(d); };
      requestAnimationFrame(f);
    });
  },
};

// ---------------------------------------------------------------- simulador (en la computadora, sin Java)
/* Se comporta como Isla.java: la ventana tarda en cambiar (≈ 2 cuadros), las acciones responden aparte con hecha(),
   los puntos son los de Motor, y puede tener muchas tareas y algunas viejas (de más de un día). */
function simulador() {
  const q = new URLSearchParams(location.search), ahora = Date.now();
  const lista = [
    { id: 'a', t: 'Tomar la pastilla de la presión', cuando: ahora - 5 * MIN, avisos: 1, pos: 0 },
    { id: 'b', t: 'Llamar a mamá por lo del sábado', cuando: ahora - 22 * MIN, avisos: 2, pos: 0 },
    { id: 'c', t: 'Sacar la basura', cuando: ahora - 40 * 1000, avisos: 0, pos: 0 },
  ];
  for (let i = 3; i < 13; i++) lista.push({ id: 'z' + i, t: 'Tarea ' + i, cuando: ahora - i * 7 * MIN, avisos: 0, pos: 0 });
  if (q.has('largo')) lista[0].t = 'Mandar el comprobante de pago del alquiler a la señora Marta antes de que cierre el banco';
  if (q.has('imp')) lista[0].imp = true;
  if (q.has('curso')) { lista[0].empezo = ahora - 12 * MIN; lista[0].orig = lista[0].cuando; }
  if (q.has('ahora')) lista[0].cuando = ahora - 20 * 1000;
  if (q.has('rep')) lista[0].rep = 'dia';
  let tareas = lista.slice(0, Math.max(1, Math.min(13, +q.get('n') || 1)));
  const viejas = +q.get('viejas') || 0;
  let ultimo = q.get('ultimo') || '', ep = 1;
  const latencia = q.has('lat') ? +q.get('lat') : 32;
  const pr = { racha: 3, ultDia: ymd(ahora - DIA) };
  const enMarco = window.parent && window.parent !== window;
  const avisa = m => { if (enMarco) window.parent.postMessage(Object.assign({ isla: 1 }, m), '*'); };
  const tarde = (f, ms) => setTimeout(f, ms == null ? latencia : ms);
  let deshacerSnap = null, prSnap = null;
  const fake = {
    estado: () => JSON.stringify({
      tareas, pr, sinMov: q.has('sinmov'), auto: !q.has('noauto'), ultimo, ep,
      viejas, vieja: viejas ? 'vieja1' : '',
      geo: { x: 8, y: 40, ancho: +q.get('ancho') || 393, alto: +q.get('alto') || 852 },
    }),
    listo() { avisa({ tipo: 'listo' }); tarde(() => window.llega(fake.estado()), 80); },
    accion(id, tipo) {
      avisa({ tipo: 'accion', id, accion: tipo });
      const t = tareas.find(x => x.id === id);
      let g = 0;
      if (t) {
        deshacerSnap = JSON.parse(JSON.stringify(t)); prSnap = JSON.stringify(pr);   // como Isla.java: la tarea y la racha
        if (tipo === 'hecho') { g = puntos(t).g; pr.racha = puntos(t).racha; pr.ultDia = ymd(Date.now()); }
        tareas = tareas.filter(x => x.id !== id);
      }
      tarde(() => window.refresca(fake.estado()), 10);          // Motor.reprogramar → Isla.refrescar
      tarde(() => window.hecha(id, tipo, g, fake.estado()), 25);
    },
    deshacer(id) {
      avisa({ tipo: 'deshacer', id });
      const ok = !!deshacerSnap && deshacerSnap.id === id && !window.__simFallaDeshacer;
      if (ok) { tareas.unshift(deshacerSnap); Object.assign(pr, JSON.parse(prSnap)); }
      deshacerSnap = null; prSnap = null;
      tarde(() => window.deshecho(id, ok, fake.estado()), 25);
    },
    abrir(id) { avisa({ tipo: 'abrir', id }); console.log('[isla] abrir', id); },
    ventana(x, y, w, h) {
      avisa({ tipo: 'tamano', x, y, w, h });
      if (!enMarco) tarde(() => window.tamanoListo());
    },
    cerrar(e) { avisa({ tipo: 'cerrar', ep: e }); console.log('[isla] cerrar', e); document.body.dataset.cerrada = '1'; },
    tic(f) { avisa({ tipo: 'tic', fuerte: f }); },
  };
  window.__sim = {
    agregar(t) { const n = Object.assign({ id: 'x' + Date.now() + Math.random(), cuando: Date.now(), avisos: 0, pos: 0 }, t); tareas.push(n); ultimo = n.id; ep++; window.llega(fake.estado()); },
    insistir() { ep++; window.llega(fake.estado()); },
    tareas: () => tareas,
    pr: () => pr,
  };
  addEventListener('message', e => {
    const m = e.data || {};
    if (m.isla === 'tamanoListo') window.tamanoListo();
    if (m.isla === 'fuera') window.fuera();
    if (m.isla === 'agregar') window.__sim.agregar(m.t || { t: 'Regar las plantas' });
    if (m.isla === 'insistir') window.__sim.insistir();
  });
  return fake;
}

// ---------------------------------------------------------------- arranque
(async () => {
  try {
    await Promise.race([
      Promise.all([document.fonts.load("650 19px 'Bricolage'"), document.fonts.load("700 14px 'Atkinson'"), document.fonts.load("400 13px 'Atkinson'")]),
      new Promise(r => setTimeout(r, 700)),
    ]);
  } catch (e) { }
  try { aplicar(N.estado()); } catch (e) { }
  N.listo();      // Java hace visible (y tocable) la ventana y llama a llega(...)
})();
