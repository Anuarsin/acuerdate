'use strict';
/* La pantalla que salta cuando toca hacer algo. Si hay varias cosas vencidas, las muestra una tras otra. */

const N = window.Nativo || {   // en la computadora: simulador
  id: () => new URLSearchParams(location.search).get('id') || '',
  datos: () => localStorage.getItem('acuerdate-prueba') || '{"tareas":[],"pr":{}}',
  version: () => 0, accion: () => 20, bloq: () => new URLSearchParams(location.search).has('bloq'), sigueBloqueado: () => new URLSearchParams(location.search).has('bloq'), cerrar: () => { document.body.innerHTML = '<p style="padding:40px">(se cerró)</p>'; }, abrirApp() {},
};
const $ = id => document.getElementById(id);
const MIN = 60000, DIA = 86400000;
const pad = n => String(n).padStart(2, '0');
const ymd = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function hora(t) {
  const d = new Date(t); let h = d.getHours(); const m = d.getMinutes(), pm = h >= 12;
  h = h % 12 || 12; return h + (m ? ':' + pad(m) : '') + (pm ? ' p.m.' : ' a.m.');
}
function hace(min) {
  if (min < 60) return 'hace ' + min + ' min';
  const h = Math.floor(min / 60); if (h < 24) return 'hace ' + h + (h === 1 ? ' hora' : ' horas');
  const d = Math.floor(h / 24); return 'hace ' + d + (d === 1 ? ' día' : ' días');
}

let D, actual, ver = -1, mostradas = 0, ocupado = false;
const leer = () => { D = JSON.parse(N.datos()); };

/** lo mismo que calcula Motor.premiar, para decirte cuánto ganas si lo haces ya */
function posibles(t) {
  const p = D.pr || {}, hoy = ymd(Date.now()), ayer = ymd(Date.now() - DIA);
  let r = p.racha || 0; if (p.ultDia !== hoy) r = p.ultDia === ayer ? r + 1 : 1;
  const base = t.orig || t.cuando, momento = t.empezo || Date.now();
  const aT = !!base && momento <= base + 15 * MIN && !t.pos;
  return { g: 10 + (aT ? 10 : 0) + (t.imp ? 5 : 0) + Math.min(r, 10), aT };
}

function cargar(id) {
  leer();
  if (id === '__prueba') actual = { id: '__prueba', t: 'Así te voy a recordar las cosas', cuando: Date.now(), n: 'Aparezco encima de lo que estés haciendo hasta que elijas qué hacer.', si: 'después de leer esto', avisos: 0, pos: 0 };
  else actual = (D.tareas || []).find(t => t.id === id);
  if (!actual || actual.hecha) return siguiente();
  pinta();
}

function vencidas() {
  const ahora = Date.now();
  return (D.tareas || []).filter(t => !t.hecha && t.cuando && t.cuando <= ahora + 30000 && (!actual || t.id !== actual.id)).sort((a, b) => a.cuando - b.cuando);
}
function siguiente() {
  leer();
  const v = vencidas();
  if (v.length && mostradas < 6) { actual = v[0]; mostradas++; pinta(); }
  else N.cerrar();
}

function pinta() {
  const t = actual, ahora = Date.now(), enCurso = !!t.empezo, tarde = !enCurso && (ahora - t.cuando) / MIN >= 2, n = t.avisos || 0;
  $('m').classList.toggle('tarde', tarde);
  $('que').textContent = enCurso ? '¿Cómo vas?' : n >= 3 ? 'Ya te lo recordé ' + n + ' veces' : tarde ? 'Se te está pasando' : t.imp ? 'Importante, es ahora' : 'Es ahora';
  $('tit').textContent = t.t;
  $('cuando').textContent = enCurso ? 'Empezaste a las ' + hora(t.empezo) + ', ' + hace(Math.max(1, Math.round((ahora - t.empezo) / MIN)))
    : !t.cuando ? '' : tarde ? 'Era para las ' + hora(t.cuando) + ', ' + hace(Math.round((ahora - t.cuando) / MIN)) : 'Para las ' + hora(t.cuando);
  $('hechoTxt').textContent = enCurso ? 'Ya terminé' : 'Ya lo hice';
  $('haciendoTxt').textContent = enCurso ? 'Sigo en eso' : 'Ya lo estoy haciendo';
  $('pregunta').textContent = enCurso ? '¿Lo dejaste para después? Te aviso en' : '¿Todavía no? Te vuelvo a avisar en';
  $('plan').hidden = !t.si; if (t.si) $('plan').innerHTML = '<b>Tu plan</b>' + esc(t.si);
  $('nota').hidden = !t.n; $('nota').textContent = t.n || '';
  const p = posibles(t);
  const otras = vencidas().length;
  $('todas').hidden = !otras; $('todas').textContent = 'Posponer las ' + (otras + 1) + ' una hora';
  $('premio').innerHTML = enCurso ? `Cuando termines ganas <b>+${p.g} puntos</b>.` : p.aT ? `Hazlo ahora y ganas <b>+${p.g} puntos</b>. Si lo pospones, pierdes los 10 de puntualidad.`
    : `Hazlo ahora y ganas <b>+${p.g} puntos</b>.`;
  // reinicia la animación del hilo
  const h = document.querySelector('.hilo path'); h.style.animation = 'none'; void h.offsetWidth; h.style.animation = '';
}

function celebra(g, luego) {
  $('gan').textContent = '+' + g;
  const p = D.pr || {};
  $('ganTxt').textContent = (p.racha > 1 ? 'Llevas ' + p.racha + ' días seguidos cumpliendo. ' : '') + 'Una cosa menos en la cabeza.';
  $('logrado').hidden = false;
  setTimeout(() => { $('logrado').hidden = true; luego(); }, 1500);
}

function aviso(grande, txt, luego) {
  $('gan').textContent = grande; $('ganTxt').textContent = txt; $('logrado').classList.add('suave'); $('logrado').hidden = false;
  setTimeout(() => { $('logrado').hidden = true; $('logrado').classList.remove('suave'); luego(); }, 1600);
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-t]'); if (!b || ocupado) return;
  const tp = b.dataset.t;
  if (tp === 'cerrar') return N.cerrar();
  if (tp === 'app') return N.abrirApp(actual.id === '__prueba' ? 'hoy' : actual.id);
  if (actual.id === '__prueba') { if (tp === 'nohare') { ocupado = true; aviso('Listo', 'Así se quita de tus pendientes, sin puntos.', () => N.cerrar()); return; } if (tp === 'haciendo') { ocupado = true; aviso('¡Dale!', 'Así: en 1 hora te pregunto cómo vas.', () => N.cerrar()); return; } if (tp === 'hecho') { ocupado = true; celebra(posibles(actual).g, () => N.cerrar()); } else N.cerrar(); return; }
  ocupado = true;
  if (tp === 'todas') {   // pospone esta y todas las demás vencidas de una vez
    [actual, ...vencidas()].forEach(t => N.accion(t.id, 'p60'));
    return aviso('Listo', 'Te las recuerdo a las ' + hora(Date.now() + 60 * MIN) + '.', () => N.cerrar());
  }
  const g = +N.accion(actual.id, tp);
  leer();
  if (tp === 'hecho') celebra(g, () => { ocupado = false; siguiente(); });
  else if (tp === 'nohare') aviso('Listo', 'Lo quité de tus pendientes.', () => { ocupado = false; siguiente(); });
  else if (tp === 'haciendo') aviso('¡Dale!', 'Te pregunto a las ' + hora(Date.now() + 60 * MIN) + ' cómo vas.', () => { ocupado = false; siguiente(); });
  else { ocupado = false; siguiente(); }
});

// "atrás" no la cierra: hay que decidir
window.atras = () => { const b = document.querySelector('.botones'); b.classList.remove('sacude'); void b.offsetWidth; b.classList.add('sacude'); };
window.nuevo = id => { mostradas = 0; ocupado = false; $('logrado').hidden = true; cargar(id); trabar(); };

// si lo marcas desde la notificación o la app, esta pantalla se entera
setInterval(() => {
  if (ocupado || !actual || actual.id === '__prueba') return;
  const v = +N.version(); if (v === ver) return; ver = v;
  leer(); const t = (D.tareas || []).find(x => x.id === actual.id);
  if (!t || t.hecha || t.cuando > Date.now() + 30000) siguiente(); else { actual = t; pinta(); }
}, 1500);

// ---------- con el celular bloqueado: 10 segundos a la vista y opciones trabadas ----------
let reloj = 0;
function trabar() {
  if (!(N.bloq && N.bloq())) return soltar(false);
  $('m').classList.add('bloq'); $('candado').hidden = false;
  const b = $('barra'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(reloj); reloj = setTimeout(() => { if ($('m').classList.contains('bloq')) N.cerrar(); }, 10000);
}
function soltar() { clearTimeout(reloj); $('m').classList.remove('bloq'); $('candado').hidden = true; }
(() => {
  const s = $('soltar'); let t = 0;
  const empieza = e => { e.preventDefault(); s.classList.add('llenando'); t = setTimeout(() => { soltar(); if (navigator.vibrate) navigator.vibrate(40); }, 800); };
  const para = () => { clearTimeout(t); s.classList.remove('llenando'); };
  s.addEventListener('pointerdown', empieza); ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => s.addEventListener(k, para));
  s.addEventListener('contextmenu', e => e.preventDefault());
})();
// si desbloqueas el celular mientras está a la vista, las opciones se activan solas
setInterval(() => { if ($('m') && $('m').classList.contains('bloq') && N.sigueBloqueado && !N.sigueBloqueado()) soltar(); }, 700);

cargar(N.id());
trabar();
ver = +N.version();
