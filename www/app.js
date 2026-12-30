'use strict';
/* Acuérdate: anota rápido, te avisa a tiempo y te insiste hasta que lo hagas.
   Los datos viven en el celular (Java: Datos.java). Aquí solo se muestran y se editan. */

// ---------- puente con el celular (en la computadora usa un simulador con localStorage) ----------
const simCel = { este: 'a', lista: [{ id: 'a', nombre: 'Xiaomi Redmi Note 13', confianza: true, ultimo: new Date().toISOString() }, { id: 'b', nombre: 'Samsung Galaxy A54', confianza: false, ultimo: new Date(Date.now() - 3 * 864e5).toISOString() }] };
const N = window.Nativo || (() => {
  const K = 'acuerdate-prueba';
  const lee = () => { const d = JSON.parse(localStorage.getItem(K) || '{"tareas":[],"aj":{},"ver":0}');
    d.aj = Object.assign({ manana: '08:00', noche: '21:00', silIni: '22:30', silFin: '07:00', fija: true, resumen: true, pantalla: true }, d.aj);
    d.pr = d.pr || { pts: 0, hechas: 0 }; return d; };
  const suma = (o, k, n) => { o[k] = (o[k] || 0) + n; };
  const gu = d => { d.ver++; localStorage.setItem(K, JSON.stringify(d)); return JSON.stringify(d); };
  return {
    datos: () => JSON.stringify(lee()), version: () => lee().ver,
    guardarTarea: j => { const d = lee(), t = JSON.parse(j), i = d.tareas.findIndex(x => x.id === t.id); i < 0 ? d.tareas.push(t) : d.tareas[i] = t; return gu(d); },
    borrarTarea: id => { const d = lee(); d.tareas = d.tareas.filter(t => t.id !== id); return gu(d); },
    accion: (id, tipo) => { const d = lee(), t = d.tareas.find(x => x.id === id), ahora = Date.now();
      if (tipo === 'nohare') { if (t.orig) t.cuando = t.orig; delete t.empezo; delete t.orig; const s = t.rep && t.cuando ? siguienteRep(t.cuando, t.rep, ahora) : 0;
        s ? (t.cuando = s) : (t.hecha = ahora, t.nohare = 1); t.pos = 0; t.sig = 0; t.avisos = 0; return gu(d); }
      if (tipo === 'haciendo') { if (!t.empezo) { t.empezo = ahora; t.orig = t.cuando; } t.cuando = ahora + 60 * MIN; t.sig = 0; t.avisos = 0; return gu(d); }
      if (tipo === 'hecho') { if (t.hecha) return gu(d);
        const base = t.orig || t.cuando, p = d.pr, aT = !!base && (t.empezo || ahora) <= base + 15 * MIN && !t.pos, pri = !!t.cuando && (t.avisos || 0) <= 1 && !t.pos, tem = new Date().getHours() < 9;
        const hoy = ymd(ahora), ayer = ymd(ahora - DIA); let r = p.racha || 0; if (p.ultDia !== hoy) r = p.ultDia === ayer ? r + 1 : 1;
        const g = 10 + (aT ? 10 : 0) + (t.imp ? 5 : 0) + Math.min(r, 10);
        Object.assign(p, { racha: r, mejor: Math.max(r, p.mejor || 0), ultDia: hoy }); suma(p, 'pts', g); suma(p, 'hechas', 1);
        if (aT) suma(p, 'aTiempo', 1); if (pri) suma(p, 'alPrimero', 1); if (t.imp) suma(p, 'imp', 1); if (tem) suma(p, 'temprano', 1);
        p.ult = { id, g, aT, pr: pri, imp: !!t.imp, tem };
        if (t.orig) t.cuando = t.orig; delete t.empezo; delete t.orig;
        const s = t.rep && t.cuando ? siguienteRep(t.cuando, t.rep, ahora) : 0; s ? (t.cuando = s) : (t.hecha = ahora); t.pos = 0; }
      else { if (tipo[0] === 'p') t.cuando = ahora + (+tipo.slice(1)) * 60000;
        else if (tipo === 'noche') t.cuando = proxima('20:00'); else if (tipo === 'manana') t.cuando = enDias(1, '09:00');
        t.pos = (t.pos || 0) + 1; }
      t.sig = 0; t.avisos = 0; return gu(d); },
    quitarPremio: id => { const d = lee(), p = d.pr, u = p.ult; if (u && u.id === id) { suma(p, 'pts', -u.g); suma(p, 'hechas', -1);
        if (u.aT) suma(p, 'aTiempo', -1); if (u.pr) suma(p, 'alPrimero', -1); if (u.imp) suma(p, 'imp', -1); if (u.tem) suma(p, 'temprano', -1); delete p.ult; } return gu(d); },
    juego: (j, puntaje, pts) => { const d = lee(), p = d.pr, hoy = ymd(Date.now()); p.jg = p.jg || {}; const g = p.jg[j] = p.jg[j] || {};
      if (g.dia !== hoy) { g.dia = hoy; g.hoy = 0; } const dado = g.hoy < 3 ? Math.max(0, Math.min(pts, 15)) : 0;
      suma(g, 'hoy', 1); suma(g, 'veces', 1); g.mejor = Math.max(g.mejor || 0, puntaje); g.ultimo = puntaje;
      if (p.mUlt !== hoy) { p.mUlt = hoy; suma(p, 'mDias', 1); } suma(p, 'pts', dado); p.ultJ = dado; return gu(d); },
    guardarPr: j => { const d = lee(); Object.assign(d.pr, JSON.parse(j)); return gu(d); },
    guardarAjustes: j => { const d = lee(); Object.assign(d.aj, JSON.parse(j)); return gu(d); },
    importar: j => { const n = JSON.parse(j); return n.tareas ? gu(n) : ''; },
    permisos: () => JSON.stringify({ notis: true, exactas: true, bateria: false, encima: false, completa: true }),
    pedirNotis() {}, abrirExactas() {}, abrirBateria() {}, abrirApp() {}, abrirAutoinicio() {}, pruebaCerrada() {}, marca: () => '', abrirEncima() {}, abrirCompleta() {}, dictar: () => false, prueba() {},
    pruebaPantalla: () => window.open('alerta.html?id=__prueba'),
    cuenta: () => localStorage.getItem('sim-cuenta') || '{"conectada":false}',
    cuentaLlego: () => false,
    cuentaEntrar: (a, c, k, cod, conf) => setTimeout(() => { if (k.length < 6) return alCuenta({ error: 'La clave necesita al menos 6 caracteres.' });
      if (a === 'recuperar' && cod.replace(/-/g, '').length !== 16) return alCuenta({ error: 'Ese código de rescate no corresponde a este correo.' });
      localStorage.setItem('sim-cuenta', JSON.stringify({ conectada: true, correo: c, ult: Date.now(), confianza: conf }));
      alCuenta(a === 'entrar' && localStorage.getItem('sim-preguntar') ? { preguntar: true } : { ok: true, ...(a !== 'entrar' ? { rescate: 'K7QM-2XPA-9TRB-HW4N' } : {}) }); }, 400),
    cuentaRescate: k => setTimeout(() => alRescate(k.length < 6 ? { error: 'La clave no es correcta.' } : { rescate: 'P3VN-8KQA-ZT2M-X9RD' }), 300),
    cuentaCelulares: () => setTimeout(() => alCelulares(simCel), 300),
    cuentaQuitar: id => setTimeout(() => { simCel.lista = simCel.lista.filter(x => x.id !== id); alCelulares(simCel); }, 300),
    cuentaConfiar: (id, v) => setTimeout(() => { simCel.lista.find(x => x.id === id).confianza = v; alCelulares(simCel); }, 300),
    cuentaElegir: () => setTimeout(() => alCuenta({ ok: true }), 300),
    cuentaBorrar: () => setTimeout(() => { localStorage.removeItem('sim-cuenta'); alCuenta({ ok: true, borrada: true }); }, 300),
    cuentaSalir: () => localStorage.removeItem('sim-cuenta'),
    cuentaSync: () => setTimeout(() => alNube({ llego: false }), 300),
    gymLeer: () => localStorage.getItem('acuerdate-gym') || '{}', gymGuardar: j => localStorage.setItem('acuerdate-gym', j),
    pasos: () => JSON.stringify({ perm: !!localStorage.getItem('pasos-ok'), sensor: true, dias: { [ymd(Date.now())]: 5234, [ymd(Date.now() - DIA)]: 9120, [ymd(Date.now() - 2 * DIA)]: 7400 } }),
    pedirPasos: () => localStorage.setItem('pasos-ok', '1'),
    premioGym: (clave, pts, stat) => { const d = lee(), p = d.pr; p.gymDados = p.gymDados || {};
      if (!p.gymDados[clave]) { p.gymDados[clave] = Date.now(); suma(p, 'pts', Math.max(0, Math.min(pts, 50))); if (stat) suma(p, stat, 1); } return gu(d); },
    compartir: t => navigator.clipboard && navigator.clipboard.writeText(t),
  };
})();

let D = JSON.parse(N.datos());
let ver = D.ver;
const $ = id => document.getElementById(id);
const MIN = 60000, DIA = 86400000;

// ---------- tiempo ----------
const pad = n => String(n).padStart(2, '0');
const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const ymd = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const inicioDia = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const enDias = (n, hora) => { const d = new Date(); d.setDate(d.getDate() + n); const [h, m] = hora.split(':'); d.setHours(+h, +m, 0, 0); return d.getTime(); };
const proxima = hora => { const t = enDias(0, hora); return t > Date.now() ? t : t + DIA; };
const diasEntre = t => Math.round((inicioDia(t) - inicioDia(Date.now())) / DIA);
const DSEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function hora(t) {
  const d = new Date(t); let h = d.getHours(); const m = d.getMinutes(), pm = h >= 12;
  h = h % 12 || 12;
  return h + (m ? ':' + pad(m) : '') + (pm ? ' p.m.' : ' a.m.');
}
function diaTxt(t) {
  const n = diasEntre(t), d = new Date(t);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  if (n > 1 && n < 7) return DSEM[d.getDay()];
  return DSEM[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()];
}
function falta(t) {
  const m = Math.round((t - Date.now()) / MIN), a = Math.abs(m);
  let s;
  if (a < 1) return 'ahora';
  if (a < 60) s = a + ' min';
  else if (a < 60 * 24) { const h = Math.floor(a / 60), r = a % 60; s = h + ' h' + (r && h < 5 ? ' ' + r + ' min' : ''); }
  else { const d = Math.round(a / 1440); s = d + (d === 1 ? ' día' : ' días'); }
  return m > 0 ? 'en ' + s : 'hace ' + s;
}
function siguienteRep(cuando, rep, ahora) {
  const d = new Date(cuando); let g = 0;
  do {
    if (rep === 'dia') d.setDate(d.getDate() + 1);
    else if (rep === 'lab') { do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); }
    else if (rep === 'sem') d.setDate(d.getDate() + 7);
    else if (rep === 'mes') d.setMonth(d.getMonth() + 1);
    else if (rep === 'ano') d.setFullYear(d.getFullYear() + 1);
    else return 0;
  } while (d.getTime() <= ahora && ++g < 5000);
  return d.getTime();
}
const REP = { '': 'No se repite', dia: 'Cada día', lab: 'De lunes a viernes', sem: 'Cada semana', mes: 'Cada mes', ano: 'Cada año' };
const INS = { suave: ['Suave', 'cada hora'], normal: ['Normal', 'cada 20 min'], fuerte: ['Fuerte', 'cada 5 min'] };

// ---------- entender lo que escribes: "pagar la luz mañana a las 5" ----------
function entender(texto) {
  let t = ' ' + texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') + ' ';
  const quitar = [];
  const usa = (re, fn) => { const m = t.match(re); if (m) { quitar.push(m[0].trim()); t = t.replace(m[0], ' '); fn(m); return true; } return false; };
  let dia = null, h = null, m = 0, rel = null, rep = '';
  usa(/\ben (\d{1,3}|media|una|un) ?(minutos?|mins?|horas?|hrs?|h)\b/, x => {
    const n = x[1] === 'media' ? 30 : (x[1] === 'una' || x[1] === 'un') ? 1 : +x[1];
    rel = /^h/.test(x[2]) ? (x[1] === 'media' ? 30 : n * 60) : n;
  });
  usa(/\b(todos los dias|cada dia|diario)\b/, () => rep = 'dia') ||
  usa(/\b(cada semana|semanal)\b/, () => rep = 'sem') ||
  usa(/\b(cada mes|mensual)\b/, () => rep = 'mes');
  usa(/\bpasado manana\b/, () => dia = 2) ||
  usa(/\bmanana(?! (en|por) la)\b(?!\s*a las \d.*de la manana)/, () => dia = 1) ||
  usa(/\bhoy\b/, () => dia = 0);
  usa(/\b(el |este |proximo )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/, x => {
    const obj = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'].indexOf(x[2]);
    let n = (obj - new Date().getDay() + 7) % 7; if (n === 0) n = 7; dia = n;
  });
  usa(/\b(a las|a la|alas|tipo|como a las) (\d{1,2})(?::(\d{2}))? ?(am|a\.m\.|pm|p\.m\.|de la manana|de la tarde|de la noche)?\b/, x => {
    h = +x[2]; m = +(x[3] || 0); const s = x[4] || '';
    if (/p|tarde|noche/.test(s) && h < 12) h += 12;
    else if (/a|manana/.test(s) && h === 12) h = 0;
    else if (!s && h >= 1 && h <= 7) h += 12;              // "a las 5" casi siempre es de la tarde
  }) || usa(/\b(\d{1,2})(?::(\d{2}))? ?(am|pm|a\.m\.|p\.m\.)\b/, x => {
    h = +x[1]; m = +(x[2] || 0); if (/p/.test(x[3]) && h < 12) h += 12; if (/a/.test(x[3]) && h === 12) h = 0;
  });
  usa(/\besta noche\b|\bpor la noche\b|\ben la noche\b/, () => { if (h === null) h = 20; if (dia === null) dia = 0; }) ||
  usa(/\besta tarde\b|\bpor la tarde\b|\ben la tarde\b/, () => { if (h === null) h = 15; if (dia === null) dia = 0; }) ||
  usa(/\b(por|en) la manana\b/, () => { if (h === null) h = 9; });
  let cuando = null;
  if (rel !== null) cuando = Date.now() + rel * MIN;
  else if (dia !== null || h !== null) {
    const d = new Date(); d.setDate(d.getDate() + (dia || 0));
    d.setHours(h === null ? 9 : h, h === null ? 0 : m, 0, 0);
    if (d.getTime() <= Date.now() && dia === null) d.setDate(d.getDate() + 1);
    cuando = d.getTime();
  }
  if (cuando === null && !rep) return null;
  // quitar las palabras de tiempo del título, respetando mayúsculas y tildes originales
  let titulo = texto;
  for (const q of quitar) {
    const sin = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const base = sin(titulo), i = base.indexOf(q);
    if (i >= 0) titulo = titulo.slice(0, i) + titulo.slice(i + q.length);
  }
  titulo = titulo.replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1').replace(/[\s,]+$/, '').trim();
  return { cuando, rep, titulo: titulo || texto };
}

// ---------- datos ----------
const pendientes = () => D.tareas.filter(t => !t.hecha);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function usar(json) { if (json) { D = JSON.parse(json); ver = D.ver; } pinta(); }
function guarda(t) { usar(N.guardarTarea(JSON.stringify(t))); }

function ordenar(l) {
  return l.sort((a, b) => (a.cuando || 9e15) - (b.cuando || 9e15) || a.creada - b.creada);
}

// ---------- pantallas ----------
let vista = 'hoy';
const AURA = { hoy: '#F1E7D8', hechas: '#F1E7D8', gym: '#F4D3CD', mente: '#E2DAF2', logros: '#EEE4D2', resenas: '#D9E6F2', ajustes: '#F3F2F0' };
const VISTAS = { hoy: 'vHoy', hechas: 'vHechas', ajustes: 'vAjustes', logros: 'vLogros', mente: 'vMente', gym: 'vGym', resenas: 'vResenas' };
/* secciones de la barra de abajo que se pueden apagar en Ajustes. Pendientes y Reseñas siempre están. Se guarda en el celular, como el tema */
const SECCIONES = [['gym', 'Gym', 'Entrenos, pasos, comida y peso'], ['mente', 'Mente', 'Juegos de memoria'], ['logros', 'Logros', 'Puntos, niveles y premios']];
const seccionesOff = () => { try { return JSON.parse(localStorage.getItem('secciones-off')) || []; } catch (e) { return []; } };
function aplicaSecciones() {
  const o = seccionesOff(), l = [...document.querySelectorAll('#tabs [data-tab]')];
  l.forEach(b => { b.hidden = o.includes(b.dataset.tab); });
  $('tabs').style.gridTemplateColumns = `repeat(${l.filter(b => !b.hidden).length}, 1fr)`;
  $('bPuntos').hidden = o.includes('logros');
}
const tarjetaSecciones = () => `<div class="tarjeta" id="ajSecciones"><b>Barra de abajo</b><small class="texto-tenue" style="display:block">Apaga las secciones que no usas y desaparecen de la barra. No se borra nada: al prenderlas vuelve todo. Pendientes y Reseñas siempre están.</small>
  ${SECCIONES.map(([k, t, s]) => `<div class="interruptor"><div><b>${t}</b><small>${s}</small></div><button class="sw" role="switch" aria-label="Mostrar ${t}" aria-checked="${!seccionesOff().includes(k)}" data-seccion="${k}"></button></div>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-seccion]'); if (!b) return;
  const k = b.dataset.seccion, o = seccionesOff();
  localStorage.setItem('secciones-off', JSON.stringify(o.includes(k) ? o.filter(x => x !== k) : o.concat(k)));
  aplicaSecciones(); if (vista === 'ajustes') pinta(); });
function ir(v) {
  if (seccionesOff().includes(v)) v = 'hoy';
  vista = v;
  for (const k in VISTAS) $(VISTAS[k]).hidden = v !== k;
  $('bHechas').classList.toggle('on', v === 'hechas'); $('bAjustes').classList.toggle('on', v === 'ajustes');
  $('bPuntos').classList.toggle('on', v === 'logros');
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === (v === 'hechas' ? 'hoy' : v) ? 'page' : 'false'));
  $('fCaptura').hidden = v !== 'hoy' && v !== 'hechas';
  document.body.classList.toggle('con-captura', !$('fCaptura').hidden);
  document.body.dataset.vista = v;
  $('bMas').hidden = !(v === 'hoy' || v === 'gym'); $('bHechas').hidden = v !== 'hoy' && v !== 'hechas';
  pintaBarras();
  pinta(); window.scrollTo(0, 0);
}

function pinta() {
  const ahora = new Date();
  $('fecha').textContent = DSEM[ahora.getDay()] + ' ' + ahora.getDate() + ' de ' + MESES[ahora.getMonth()];
  const p = pendientes(), atr = p.filter(t => t.cuando && t.cuando <= Date.now()).length;
  $('saludo').textContent = vista === 'hechas' ? 'Lo que ya hiciste' : vista === 'ajustes' ? 'Ajustes' : vista === 'logros' ? 'Logros y premios' : vista === 'mente' ? 'Entrena tu memoria' : vista === 'gym' ? 'Gimnasio' : vista === 'resenas' ? 'Reseñas'
    : !p.length ? 'Todo al día' : atr ? (atr === 1 ? 'Se te pasó 1 cosa' : 'Se te pasaron ' + atr) : p.length === 1 ? 'Tienes 1 pendiente' : 'Tienes ' + p.length + ' pendientes';
  pintaPuntos();
  { const c = cuentaDe(); $('bCuenta').classList.toggle('sin-cuenta', !c.conectada); $('bCuenta').setAttribute('aria-label', c.conectada ? 'Mi cuenta: ' + (c.correo || '') : 'Crear cuenta o entrar'); }
  if (vista === 'hoy') pintaHoy(); else if (vista === 'hechas') pintaHechas(); else if (vista === 'logros') pintaLogros();
  else if (vista === 'mente') pintaMente(); else if (vista === 'gym') pintaGym(); else if (vista === 'resenas') pintaResenas(); else pintaAjustes();
  revisarLogros();
}

const ICO = {
  check: '<svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  rep: '<svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11V9.5A2.5 2.5 0 0 1 6.5 7h13M16.5 4l3 3-3 3M20 13v1.5a2.5 2.5 0 0 1-2.5 2.5h-13M7.5 20l-3-3 3-3"/></svg>',
  imp: '<svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M12 19.5v.01"/></svg>',
  reloj: '<svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  luego: '<svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function alertaPermisos() {
  let p = {}; try { p = JSON.parse(N.permisos()); } catch (e) { }
  if (apkNueva) return `<div class="alerta"><p><b>Hay una versión nueva de la app</b>Trae mejoras por dentro. Se instala encima y tus datos se quedan.</p><button data-perm="apk">Instalar</button></div>`;
  if (p.notis === false) return `<div class="alerta"><p><b>Los avisos están apagados</b>Sin ellos no te puedo recordar nada.</p><button data-perm="notis">Activar</button></div>`;
  if (p.exactas === false) return `<div class="alerta"><p><b>Falta permitir alarmas</b>Para avisarte a la hora exacta.</p><button data-perm="exactas">Permitir</button></div>`;
  if (D.aj.pantalla !== false && p.encima === false && pendientes().length && !localStorage.getItem('encima-no')) return `<div class="alerta"><p><b>Que el recordatorio salte en tu pantalla</b>Permite "mostrar encima de otras apps" para que aparezca aunque estés usando el celular.</p><button data-perm="encima">Permitir</button></div>`;
  if (p.instalar === false && !localStorage.getItem('instalar-no')) return `<div class="alerta"><p><b>Actualizarme sola</b>Permite que instale mis actualizaciones. Solo se hace una vez.</p><button class="al-no" data-perm="instalar-no">Ahora no</button><button data-perm="instalar">Permitir</button></div>`;
  if (p.encima === false && p.instalar !== undefined && !localStorage.getItem('reabrir-no')) return `<div class="alerta"><p><b>Abrirme sola al actualizarme</b>Permite "mostrar encima de otras apps". Solo se hace una vez.</p><button class="al-no" data-perm="reabrir-no">Ahora no</button><button data-perm="encima">Permitir</button></div>`;
  if (D.aj.pantalla !== false && p.completa === false) return `<div class="alerta"><p><b>Falta permitir pantalla completa</b>Para que el recordatorio aparezca con el celular bloqueado.</p><button data-perm="completa">Permitir</button></div>`;
  if (autoinicio() && !localStorage.getItem('auto-ok') && pendientes().length) return `<div class="alerta"><p><b>Para que te avise con la app cerrada</b>En tu celular hay que activar "Inicio automático" para Acuérdate.</p><button data-perm="auto">Activar</button></div>`;
  if (p.bateria === false && pendientes().length) return `<div class="alerta"><p><b>Que el celular no me apague</b>Algunos celulares cierran la app y los avisos no llegan.</p><button data-perm="bateria">Arreglar</button></div>`;
  if (cuentaDe().vencio && !cuentaDe().conectada) return `<div class="alerta"><p><b>Tu sesión terminó</b>Entra otra vez para que tus cosas se sigan guardando en la nube.</p><button data-perm="entrar">Entrar</button></div>`;
  if (!cuentaDe().conectada && !localStorage.getItem('cuenta-no')) return `<div class="alerta"><p><b>Guarda tus cosas en una cuenta</b>Si cambias de celular o desinstalas la app, no pierdes nada.</p><button data-perm="cuenta">Crear o entrar</button></div>`;
  return '';
}

let yaAto = false;
function pintaHoy() {
  const p = ordenar(pendientes()), ahora = Date.now();
  let h = alertaPermisos();
  const conHora = p.filter(t => t.cuando);
  const primero = conHora[0] || p[0];
  if (!p.length) {
    h += `<div class="vacio"><h2>Tu cabeza no es una lista</h2><p>Escribe abajo lo que tengas pendiente, aunque sea pequeño. Yo me encargo de recordártelo.</p></div>`;
  } else {
    const enCurso = !!primero.empezo, tarde = !enCurso && primero.cuando && primero.cuando <= ahora;
    const cuando = enCurso ? 'Empezaste a las ' + hora(primero.empezo) + '. Te pregunto a las ' + hora(primero.cuando) + ' cómo vas'
      : !primero.cuando ? 'Sin hora todavía: ponle una para que te avise'
      : tarde ? 'Era para ' + (diasEntre(primero.cuando) === 0 ? 'las ' : diaTxt(primero.cuando) + ' a las ') + hora(primero.cuando) + ', ' + falta(primero.cuando)
      : (diasEntre(primero.cuando) === 0 ? 'Hoy a las ' : diaTxt(primero.cuando).replace(/^./, c => c.toUpperCase()) + ' a las ') + hora(primero.cuando) + ', ' + falta(primero.cuando);
    h += `<article class="siguiente${tarde ? ' tarde' : ''}" data-id="${primero.id}">
      <svg class="hilo" viewBox="0 0 400 44" preserveAspectRatio="none" aria-hidden="true">
        <path class="${yaAto ? '' : 'trazo'}" d="M-10 14 C 60 10, 120 18, 180 14 C 214 12, 226 30, 214 34 C 200 39, 196 20, 216 16 C 246 10, 300 20, 410 12"/>
      </svg>
      <p class="que">${enCurso ? 'Lo estás haciendo' : tarde ? 'Se te está pasando' : 'Lo siguiente'}</p>
      <h2>${esc(primero.t)}</h2>
      <p class="cuando">${cuando}</p>
      ${primero.si ? `<p class="plan"><b>Tu plan</b>${esc(primero.si)}</p>` : ''}
      ${primero.n ? `<p class="nota">${esc(primero.n)}</p>` : ''}
      <div class="acciones">
        <button class="btn btn-tinta" data-hecho="${primero.id}">${ICO.check} ${enCurso ? 'Terminé' : 'Hecho'}</button>
        ${enCurso || (primero.cuando && primero.cuando <= ahora + 30 * MIN) ? `<button class="btn btn-claro" data-haciendo="${primero.id}">${enCurso ? 'Sigo en eso' : 'Ya lo estoy haciendo'}</button>` : ''}
        <button class="btn btn-claro" data-luego="${primero.id}">${primero.cuando ? 'Luego' : 'Ponerle hora'}</button>
      </div>
    </article>`;
    const resto = p.filter(t => t !== primero);
    const g = { tarde: [], hoy: [], manana: [], semana: [], despues: [], sin: [] };
    for (const t of resto) {
      if (!t.cuando) g.sin.push(t);
      else if (t.cuando <= ahora) g.tarde.push(t);
      else { const n = diasEntre(t.cuando); (n === 0 ? g.hoy : n === 1 ? g.manana : n < 7 ? g.semana : g.despues).push(t); }
    }
    const T = { tarde: 'Atrasado', hoy: 'Hoy', manana: 'Mañana', semana: 'Esta semana', despues: 'Más adelante', sin: 'Sin hora' };
    for (const k of Object.keys(g)) if (g[k].length) {
      h += `<section class="grupo${k === 'tarde' ? ' tarde' : ''}"><h3>${T[k]} <span>${g[k].length}</span></h3><ul class="lista">${g[k].map(fila).join('')}</ul></section>`;
    }
  }
  $('vHoy').innerHTML = h;
  if (p.length) yaAto = true;
}

function fila(t) {
  const ahora = Date.now(), tarde = !t.empezo && t.cuando && t.cuando <= ahora;
  const partes = [];
  if (t.cuando) partes.push(`<span class="${tarde ? 'rojo' : ''}">${tarde ? falta(t.cuando).replace(/^./, c => c.toUpperCase()) : (diasEntre(t.cuando) > 1 ? diaTxt(t.cuando) + ', ' : '') + hora(t.cuando)}</span>`);
  if (t.rep) partes.push(`<span class="marca">${ICO.rep} ${REP[t.rep].toLowerCase()}</span>`);
  if (t.empezo) partes.push('<span class="marca">en proceso</span>');
  if (t.imp) partes.push(`<span class="marca rojo">${ICO.imp}importante</span>`);
  if (t.n) partes.push('<span>con nota</span>');
  return `<li class="fila${t.imp ? ' imp' : ''}" data-id="${t.id}">
    <button class="check" data-hecho="${t.id}" aria-label="Marcar como hecho"><i>${ICO.check}</i></button>
    <button class="txt" data-editar="${t.id}"><b>${esc(t.t)}</b>${partes.length ? `<small>${partes.join('')}</small>` : ''}</button></li>`;
}

function pintaHechas() {
  const l = D.tareas.filter(t => t.hecha && !t.nohare).sort((a, b) => b.hecha - a.hecha);
  let h = '';
  if (!l.length) h = `<div class="vacio"><h2>Aquí verás lo que cumpliste</h2><p>Cada vez que marques algo como hecho, aparece en esta lista.</p></div>`;
  else {
    const dias = {};
    for (const t of l.slice(0, 200)) (dias[ymd(t.hecha)] = dias[ymd(t.hecha)] || []).push(t);
    for (const k of Object.keys(dias)) {
      const t0 = dias[k][0].hecha;
      h += `<section class="grupo"><h3>${diaTxt(t0).replace(/^./, c => c.toUpperCase())} <span>${dias[k].length}</span></h3><ul class="lista">` +
        dias[k].map(t => `<li class="fila lista-hecha"><button class="check" data-reabrir="${t.id}" aria-label="Volver a pendiente"><i>${ICO.check}</i></button>
          <div class="txt"><b>${esc(t.t)}</b><small>${hora(t.hecha)}</small></div></li>`).join('') + '</ul></section>';
    }
    h += `<button class="enlace" id="bLimpiar">Borrar lo hecho hace más de 30 días</button>`;
  }
  $('vHechas').innerHTML = h;
}

// marcas que traen su propio "inicio automático" (si está apagado, las alarmas no despiertan la app)
const autoinicio = () => { try { return /xiaomi|redmi|poco|oppo|realme|oneplus|vivo|iqoo|huawei|honor|tecno|infinix|itel|asus/.test(N.marca ? N.marca() : ''); } catch (e) { return false; } };
/* ---------- modo oscuro: automático (de 7 pm a 6:30 am), siempre claro o siempre oscuro ---------- */
const AURA_OSC = { hoy: '#2A2420', hechas: '#2A2420', gym: '#3A1F1F', mente: '#2A2440', logros: '#2E2818', ajustes: '#111218' };
const temaElegido = () => localStorage.getItem('tema') || 'auto';
const esOscuro = () => { const t = temaElegido(); if (t !== 'auto') return t === 'oscuro'; const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); return m >= 19 * 60 || m < 6 * 60 + 30; };
function pintaBarras() {
  const o = document.documentElement.dataset.tema === 'oscuro', c = (o ? AURA_OSC : AURA)[vista] || (o ? '#111218' : '#F3F2F0');
  if (N.tema) N.tema(c, o);
  else if (N.barra) N.barra(o ? '#8E8A99' : c);   // app vieja: íconos oscuros fijos, barra intermedia para que se vean
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = c;
}
function aplicaTema() {
  const o = esOscuro(), antes = document.documentElement.dataset.tema === 'oscuro';
  document.documentElement.dataset.tema = o ? 'oscuro' : 'claro';
  if (o !== antes || !aplicaTema.ya) { aplicaTema.ya = 1; pintaBarras(); }
}
aplicaTema(); setInterval(aplicaTema, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) aplicaTema(); });
const tarjetaTema = () => `<div class="tarjeta"><b>Apariencia</b><small class="texto-tenue" style="display:block">El modo oscuro cansa menos la vista de noche.</small>
  <div class="temas">${[['auto', 't-auto', 'Automático', 'oscuro de 7 pm a 6:30 am', 'moon'], ['claro', 't-claro', 'Claro', 'siempre', 'sun'], ['oscuro', 't-osc', 'Oscuro', 'siempre', 'moon']]
    .map(([k, c, t, sub, ic]) => `<button class="${c}${temaElegido() === k ? ' on' : ''}" data-tema="${k}" aria-pressed="${temaElegido() === k}"><i>${typeof icoSvg === 'function' ? icoSvg(ic) : ''}</i>${t}<small>${sub}</small></button>`).join('')}</div></div>`;
document.addEventListener('click', e => { const b = e.target.closest('.temas [data-tema]'); if (!b) return;
  localStorage.setItem('tema', b.dataset.tema); aplicaTema(); if (vista === 'ajustes') pinta(); });

function pintaAjustes() {
  let p = {}; try { p = JSON.parse(N.permisos()); } catch (e) { }
  const aj = D.aj, est = (ok, t, s, perm, b) => `<div class="estado${ok ? '' : ' mal'}"><span class="punto"></span><div>${t}<small>${s}</small></div>${ok ? '' : `<button data-perm="${perm}">${b}</button>`}</div>`;
  $('vAjustes').innerHTML = `
    ${tarjetaCuenta()}
    ${tarjetaTema()}
    ${tarjetaSecciones()}
    <p class="texto-tenue">Revisa que todo esté en verde para que ningún aviso se pierda.</p>
    <div class="tarjeta">
      ${est(p.notis !== false, 'Avisos', p.notis !== false ? 'Activados' : 'Apagados: no te puedo avisar', 'notis', 'Activar')}
      ${est(p.exactas !== false, 'Alarmas a la hora exacta', p.exactas !== false ? 'Permitidas' : 'Sin permiso: pueden llegar tarde', 'exactas', 'Permitir')}
      ${est(p.bateria !== false, 'Batería sin restricciones', p.bateria !== false ? 'El celular no cerrará la app' : 'El celular puede cerrar la app y perder avisos', 'bateria', 'Arreglar')}
      ${autoinicio() ? `<div class="estado${localStorage.getItem('auto-ok') ? '' : ' mal'}"><span class="punto"></span><div>Inicio automático<small>${localStorage.getItem('auto-ok') ? 'Lo activaste' : 'En este celular hay que activarlo para que avise con la app cerrada'}</small></div><button data-perm="auto">${localStorage.getItem('auto-ok') ? 'Ver' : 'Activar'}</button></div>` : ''}
      <button class="enlace" id="bProbar">Probar cómo se ve un aviso</button>
      <button class="enlace" id="bProbarCerrada">Probar con la app cerrada (avisa en 1 minuto)</button>
    </div>
    <div class="tarjeta">
      <div class="interruptor"><div><b>Recordatorio en pantalla completa</b><small>Cuando llega la hora, aparece encima de todo y no se quita hasta que elijas: hecho o posponer</small></div>
        <button class="sw" role="switch" aria-checked="${aj.pantalla !== false}" data-aj="pantalla"></button></div>
      ${aj.pantalla !== false ? `
      ${est(p.encima !== false, 'Encima de otras apps', p.encima !== false ? 'Salta aunque estés usando el celular' : 'Sin permiso: solo verás la notificación', 'encima', 'Permitir')}
      ${est(p.completa !== false, 'Con el celular bloqueado', p.completa !== false ? 'Enciende la pantalla y aparece' : 'Sin permiso: no enciende la pantalla', 'completa', 'Permitir')}
      <button class="enlace" id="bProbarPantalla">Probar la pantalla de recordatorio</button>` : ''}
    </div>
    <div class="tarjeta">
      <div class="interruptor"><div><b>Pendientes siempre a la vista</b><small>Una notificación fija y silenciosa con lo que te falta</small></div>
        <button class="sw indigo" role="switch" aria-checked="${aj.fija}" data-aj="fija"></button></div>
      <div class="interruptor"><div><b>Plan del día y repaso de la noche</b><small>En la mañana: lo que tienes hoy. En la noche: lo que viene y lo que no anotaste</small></div>
        <button class="sw indigo" role="switch" aria-checked="${aj.resumen}" data-aj="resumen"></button></div>
      <div class="fila-hora"><div>Plan del día<small>Cuándo te digo lo que tienes</small></div><input type="time" value="${aj.manana}" data-hora="manana"></div>
      <div class="fila-hora"><div>Repaso de la noche<small>Para dejar todo anotado antes de dormir</small></div><input type="time" value="${aj.noche}" data-hora="noche"></div>
    </div>
    <div class="tarjeta">
      <div class="fila-hora"><div>Silencio desde<small>No te insisto mientras duermes</small></div><input type="time" value="${aj.silIni}" data-hora="silIni"></div>
      <div class="fila-hora"><div>Hasta<small>Lo pendiente vuelve a sonar a esta hora</small></div><input type="time" value="${aj.silFin}" data-hora="silFin"></div>
    </div>
    <div class="tarjeta">
      <button class="enlace" id="bExportar">Guardar una copia de mis pendientes</button>
      <button class="enlace" id="bImportar">Recuperar desde una copia</button>
    </div>
    <p class="texto-tenue">Si algo importante no se puede olvidar, márcalo como importante: suena más fuerte y te insiste cada 5 minutos.</p>
    <p class="texto-tenue">${(() => { try { const v = JSON.parse(N.versiones()); return `Versión ${v.apk}.${v.web}. Se actualiza sola cuando tienes internet.`; } catch (e) { return ''; } })()}</p>`;
}

// ---------- hojas ----------
let hojaAbierta = null;
function abreHoja(html, alAbrir) {
  $('hoja').innerHTML = html; $('hoja').hidden = false; $('velo').hidden = false; hojaAbierta = true;
  $('hoja').scrollTop = 0; if (alAbrir) alAbrir($('hoja'));
}
function cierraHoja() { $('hoja').hidden = true; $('velo').hidden = true; $('hoja').innerHTML = ''; hojaAbierta = null; }
$('velo').onclick = cierraHoja;

function opcionesCuando() {
  const h = new Date().getHours(), o = [['p60', 'En 1 hora', hora(Date.now() + 60 * MIN)]];
  if (h < 14) o.push(['t15', 'Esta tarde', '3 p.m.']);
  if (h < 19) o.push(['t20', 'Esta noche', '8 p.m.']);
  o.push(['m9', 'Mañana', '9 a.m.']);
  if (h >= 19) o.push(['m15', 'Mañana en la tarde', '3 p.m.']);
  o.push(['elegir', 'Elegir día y hora', ''], ['sin', 'Sin hora', 'solo anotarlo']);
  return o;
}
function tiempoDe(op) {
  return { p60: Date.now() + 60 * MIN, t15: enDias(0, '15:00'), t20: enDias(0, '20:00'), m9: enDias(1, '09:00'), m15: enDias(1, '15:00'), sin: 0 }[op];
}

/** hoja para anotar o editar. t = tarea existente o null */
function hojaTarea(t, textoNuevo) {
  const nuevo = !t;
  let det = null;
  if (nuevo) {
    det = entender(textoNuevo);
    t = { id: uid(), t: det ? det.titulo : textoNuevo, n: '', cuando: det && det.cuando ? det.cuando : 0, imp: false, rep: det ? det.rep : '', ins: 'normal', hecha: 0, creada: Date.now(), sig: 0, avisos: 0 };
  }
  const x = Object.assign({}, t);
  let elegido = nuevo ? (det && det.cuando ? 'det' : null) : (x.cuando ? 'elegir' : 'sin');
  const ops = opcionesCuando();
  abreHoja(`
    ${nuevo ? '<h2>¿Cuándo te aviso?</h2><p class="sub">Elige una hora y te recuerdo. Si no lo haces, te insisto.</p>' : '<h2>Editar</h2><p class="sub">Cambia lo que necesites.</p>'}
    <label class="campo"><span>Qué tienes que hacer</span><input id="eT" maxlength="140" value="${esc(x.t)}"></label>
    ${det && det.cuando ? `<div class="detectado">${ICO.reloj}<span>Entendí: ${diaTxt(det.cuando)} a las ${hora(det.cuando)}</span></div>` : ''}
    <div class="chips grandes" id="eOps">
      ${ops.map(o => `<button class="chip" data-op="${o[0]}">${o[1]}${o[2] ? `<small>${o[2]}</small>` : ''}</button>`).join('')}
    </div>
    <div class="dos" id="eFecha" hidden style="margin-top:12px">
      <label class="campo"><span>Día</span><input type="date" id="eDia"></label>
      <label class="campo"><span>Hora</span><input type="time" id="eHora"></label>
    </div>
    <div class="interruptor" style="margin-top:8px"><div><b>Importante</b><small>Suena más fuerte, te insiste cada 5 min y suena aunque sea de noche</small></div>
      <button class="sw" role="switch" id="eImp" aria-checked="${!!x.imp}"></button></div>
    <label class="campo"><span>Se repite</span><select id="eRep">${Object.keys(REP).map(k => `<option value="${k}"${x.rep === k ? ' selected' : ''}>${REP[k]}</option>`).join('')}</select></label>
    <div class="campo"><span>Si no lo marcas como hecho, te vuelvo a avisar</span>
      <div class="chips" id="eIns">${Object.keys(INS).map(k => `<button class="chip${x.ins === k ? ' on' : ''}" data-ins="${k}">${INS[k][0]}<small>${INS[k][1]}</small></button>`).join('')}</div></div>
    <label class="campo"><span>¿Dónde o después de qué lo harás? (opcional)</span><input id="eSi" maxlength="120" value="${esc(x.si || '')}" placeholder="Ej.: apenas llegue a la casa, después de almorzar">
      <small class="ayuda">Decidir el momento exacto hace mucho más probable que lo hagas.</small></label>
    <label class="campo"><span>Nota (opcional)</span><textarea id="eN" maxlength="600" placeholder="Detalles, número, dirección…">${esc(x.n || '')}</textarea></label>
    <div class="pie">
      ${nuevo ? '' : '<button class="btn btn-rojo" id="eBorrar">Borrar</button>'}
      <button class="btn btn-tinta" id="eOk">${nuevo ? 'Guardar' : 'Guardar cambios'}</button>
    </div>`, h => {
    const marcaOp = op => {
      elegido = op;
      h.querySelectorAll('[data-op]').forEach(b => b.classList.toggle('on', b.dataset.op === op));
      $('eFecha').hidden = op !== 'elegir';
      if (op === 'elegir') {
        const base = x.cuando || enDias(0, '18:00') > Date.now() && enDias(0, '18:00') || enDias(1, '09:00');
        if (!$('eDia').value) { $('eDia').value = ymd(base); $('eHora').value = hhmm(base); }
      }
    };
    h.querySelectorAll('[data-op]').forEach(b => b.onclick = () => marcaOp(b.dataset.op));
    if (elegido && elegido !== 'det') marcaOp(elegido);
    if (!nuevo && x.cuando) { $('eDia').value = ymd(x.cuando); $('eHora').value = hhmm(x.cuando); }
    $('eImp').onclick = e => { const v = e.currentTarget.getAttribute('aria-checked') !== 'true'; e.currentTarget.setAttribute('aria-checked', v);
      if (v) h.querySelectorAll('[data-ins]').forEach(b => b.classList.toggle('on', b.dataset.ins === 'fuerte')); };
    h.querySelectorAll('[data-ins]').forEach(b => b.onclick = () => h.querySelectorAll('[data-ins]').forEach(c => c.classList.toggle('on', c === b)));
    if (nuevo && !(det && det.cuando)) setTimeout(() => {}, 0);
    $('eOk').onclick = () => {
      const tit = $('eT').value.trim();
      if (!tit) { $('eT').focus(); return; }
      let cuando = x.cuando;
      if (elegido === 'det') cuando = det.cuando;
      else if (elegido === 'elegir') {
        if (!$('eDia').value || !$('eHora').value) { toast('Elige el día y la hora'); return; }
        const [y, mo, d] = $('eDia').value.split('-'), [hh, mm] = $('eHora').value.split(':');
        cuando = new Date(+y, mo - 1, +d, +hh, +mm).getTime();
      } else if (elegido) cuando = tiempoDe(elegido);
      else if (nuevo) { toast('Elige cuándo te aviso, o "Sin hora"'); h.querySelector('#eOps').scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      const cambioHora = cuando !== t.cuando;
      Object.assign(x, { t: tit, n: $('eN').value.trim(), si: $('eSi').value.trim(), cuando, imp: $('eImp').getAttribute('aria-checked') === 'true', rep: $('eRep').value,
        ins: (h.querySelector('[data-ins].on') || {}).dataset ? h.querySelector('[data-ins].on').dataset.ins : 'normal' });
      if (cambioHora || nuevo) { x.sig = 0; x.avisos = 0; }
      guarda(x); cierraHoja();
      toast(nuevo ? (cuando ? 'Te aviso ' + diaTxt(cuando) + ' a las ' + hora(cuando) : 'Anotado') : 'Cambios guardados');
    };
    if (!nuevo) $('eBorrar').onclick = () => { const copia = Object.assign({}, t); usar(N.borrarTarea(t.id)); cierraHoja();
      toast('Borrado', () => guarda(copia)); };
  });
}

function hojaLuego(t) {
  if (!t.cuando) return hojaTarea(t);
  const h = new Date().getHours();
  const ops = [['p15', 'En 15 min'], ['p60', 'En 1 hora'], ['p180', 'En 3 horas']];
  if (h < 19) ops.push(['noche', 'Esta noche', '8 p.m.']);
  ops.push(['manana', 'Mañana', '9 a.m.'], ['otra', 'Otro día y hora'], ['nohare', 'Ya no lo haré', t.rep ? 'solo esta vez' : 'sale de pendientes']);
  abreHoja(`<h2>${esc(t.t)}</h2><p class="sub">¿Para cuándo lo dejas? Te vuelvo a avisar.</p>
    <div class="chips grandes">${ops.map(o => `<button class="chip" data-p="${o[0]}">${o[1]}${o[2] ? `<small>${o[2]}</small>` : ''}</button>`).join('')}</div>`, hj => {
    hj.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
      if (b.dataset.p === 'otra') { cierraHoja(); return hojaTarea(t); }
      if (b.dataset.p === 'nohare') { const antes = Object.assign({}, t); usar(N.accion(t.id, 'nohare')); cierraHoja(); return toast(t.rep ? 'Saltado esta vez' : 'Quitado de pendientes', () => guarda(antes)); }
      usar(N.accion(t.id, b.dataset.p)); cierraHoja();
      const n = D.tareas.find(x => x.id === t.id); toast('Te aviso ' + diaTxt(n.cuando) + ' a las ' + hora(n.cuando));
    });
  });
}

// ---------- hecho, con deshacer ----------
function hecho(id, el) {
  const antes = Object.assign({}, D.tareas.find(t => t.id === id));
  const fila = el && el.closest('.fila');
  const listo = () => {
    usar(N.accion(id, 'hecho'));
    const n = D.tareas.find(t => t.id === id), u = D.pr && D.pr.ult, g = u && u.id === id ? u.g : 0;
    const gano = g ? ' Ganaste ' + g + ' puntos.' : '';
    toast(n && !n.hecha ? 'Hecho.' + gano + ' Próxima: ' + diaTxt(n.cuando) + ' a las ' + hora(n.cuando) : 'Hecho.' + gano, () => { usar(N.quitarPremio(id)); guarda(antes); });
  };
  if (fila) { fila.classList.add('lista-hecha'); setTimeout(() => fila.classList.add('sale'), 260); setTimeout(listo, 520); }
  else listo();
}

// ---------- aviso corto (toast) ----------
let tt;
function toast(txt, deshacer) {
  const a = $('aviso'); clearTimeout(tt);
  a.innerHTML = '<span></span>' + (deshacer ? '<button>Deshacer</button>' : '');
  a.firstChild.textContent = txt; a.hidden = false;
  if (deshacer) a.querySelector('button').onclick = () => { a.hidden = true; deshacer(); };
  tt = setTimeout(() => a.hidden = true, deshacer ? 5000 : 2600);
}

// ---------- eventos ----------
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const ds = b.dataset, buscar = id => D.tareas.find(t => t.id === id);
  if (ds.hecho) hecho(ds.hecho, b);
  else if (ds.luego) hojaLuego(buscar(ds.luego));
  else if (ds.haciendo) { usar(N.accion(ds.haciendo, 'haciendo')); toast('¡Dale! Te pregunto a las ' + hora(Date.now() + 60 * MIN) + ' cómo vas'); }
  else if (ds.editar) hojaTarea(buscar(ds.editar));
  else if (ds.reabrir) { const t = buscar(ds.reabrir); t.hecha = 0; t.sig = 0; t.avisos = 0; if (t.cuando && t.cuando < Date.now()) t.cuando = 0; guarda(t); toast('Volvió a pendientes'); }
  else if (ds.perm) {
    if (ds.perm === 'notis') N.pedirNotis(); else if (ds.perm === 'exactas') N.abrirExactas();
    else if (ds.perm === 'cuenta') hojaCuenta('crear');
    else if (ds.perm === 'entrar') hojaCuenta('entrar');
    else if (ds.perm === 'apk') instalarApk(b);
    else if (ds.perm === 'encima') N.abrirEncima(); else if (ds.perm === 'completa') N.abrirCompleta();
    else if (ds.perm === 'reabrir-no' || ds.perm === 'instalar-no') { localStorage.setItem(ds.perm, '1'); pinta(); }
    else if (ds.perm === 'instalar') { if (N.abrirInstalar) N.abrirInstalar(); else N.abrirApp(); }
    else if (ds.perm === 'auto') { N.abrirAutoinicio && N.abrirAutoinicio(); localStorage.setItem('auto-ok', '1'); setTimeout(pintaAjustes, 800); }
    else N.abrirBateria();
  } else if (ds.aj) { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', v); usar(N.guardarAjustes(JSON.stringify({ [ds.aj]: v }))); }
});
document.addEventListener('change', e => {
  const i = e.target; if (i.dataset && i.dataset.hora && i.value) usar(N.guardarAjustes(JSON.stringify({ [i.dataset.hora]: i.value })));
});
$('bHechas').onclick = () => ir(vista === 'hechas' ? 'hoy' : 'hechas');
$('bAjustes').onclick = () => ir(vista === 'ajustes' ? 'hoy' : 'ajustes');
// perfil a un toque: sin cuenta abre directo crear/entrar; con cuenta abre la hoja "Mi cuenta"
$('bCuenta').onclick = () => { const c = cuentaDe(); if (c.conectada) abreHoja(`<h2>Mi cuenta</h2>${tarjetaCuenta()}`); else hojaCuenta(c.correo ? 'entrar' : 'crear'); };
$('bPuntos').onclick = () => ir(vista === 'logros' ? 'hoy' : 'logros');
$('bMas').onclick = () => { if (vista === 'gym') { if (!G || !G.perfil) hojaPerfil(); else hojaMas(); } else { if (vista !== 'hoy') ir('hoy'); $('iCaptura').focus(); } };
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => ir(b.dataset.tab));
['click', 'input', 'change'].forEach(t => $('sesion').addEventListener(t, sesEvento));
$('vHechas').addEventListener('click', e => {
  if (e.target.id !== 'bLimpiar') return;
  const lim = Date.now() - 30 * DIA; D.tareas.filter(t => t.hecha && t.hecha < lim).forEach(t => usar(N.borrarTarea(t.id))); toast('Listo');
});
$('vAjustes').addEventListener('click', e => {
  if (e.target.id === 'bProbar') { N.prueba(); toast('Mira tus notificaciones'); }
  if (e.target.id === 'bProbarPantalla') N.pruebaPantalla();
  if (e.target.id === 'bProbarCerrada') { N.pruebaCerrada(); toast('Cierra la app (quítala de recientes) y espera 1 minuto'); }
  if (e.target.id === 'bExportar') N.compartir(JSON.stringify(D));
  if (e.target.id === 'bImportar') abreHoja(`<h2>Recuperar desde una copia</h2><p class="sub">Pega aquí el texto de la copia que guardaste. Reemplaza lo que tienes ahora.</p>
    <label class="campo"><textarea id="iCopia" rows="6"></textarea></label><div class="pie"><button class="btn btn-tinta" id="bRecuperar">Recuperar</button></div>`, () => {
    $('bRecuperar').onclick = () => { const r = (() => { try { return N.importar($('iCopia').value.trim()); } catch (x) { return ''; } })();
      if (!r) return toast('Ese texto no es una copia de Acuérdate'); usar(r); cierraHoja(); toast('Recuperado'); };
  });
});

$('fCaptura').onsubmit = e => {
  e.preventDefault();
  const v = $('iCaptura').value.trim();
  if (!v) { $('iCaptura').focus(); return; }
  $('iCaptura').value = ''; $('iCaptura').blur();
  hojaTarea(null, v);
};
$('bMic').onclick = () => { if (!N.dictar()) toast('Este celular no tiene dictado por voz'); };
window.alDictar = txt => { if (txt) { $('iCaptura').value = txt; $('fCaptura').requestSubmit(); } };

// desde un aviso, la notificación fija o el widget
window.alVolver = que => {
  refrescar(true);
  if (!que) return;
  cierraHoja(); if (vista !== 'hoy') ir('hoy');
  if (que === 'nuevo') setTimeout(() => $('iCaptura').focus(), 250);
  else if (que !== 'hoy') { const t = D.tareas.find(x => x.id === que); if (t && !t.hecha) hojaLuego(t); }
};
window.atras = () => {
  if (hojaAbierta) { cierraHoja(); return true; }
  if (!$('juego').hidden) { cierraJuego(); return true; }
  if (pilaPanel.length) { cierraPanel(); return true; }
  if (!$('sesion').hidden) { minimizaSesion(); return true; }
  if (vista !== 'hoy') { ir('hoy'); return true; }
  return false;
};

// si algo cambió desde un aviso (Hecho / Posponer), se ve al instante
function refrescar(forzar) {
  const v = +N.version();
  if (forzar || v !== ver) { D = JSON.parse(N.datos()); ver = D.ver; if (libre()) pinta(); }
}
setInterval(() => { if (!document.hidden) refrescar(); }, 1500);
const libre = () => !hojaAbierta && $('juego').hidden && $('panel').hidden && $('sesion').hidden;
setInterval(() => { if (!document.hidden && libre()) pinta(); }, 30000);
setInterval(() => { if (!document.hidden && vista === 'gym' && libre()) gRefrescarPasos(); }, 4000);   // pasos en vivo   // "en 5 min" se mantiene al día
document.addEventListener('visibilitychange', () => { if (!document.hidden) refrescar(true); });

// ---------- cuenta: copia en la nube para no perder nada ----------
const cuentaDe = () => { try { return JSON.parse(N.cuenta ? N.cuenta() : '{}'); } catch (e) { return {}; } };
function haceCuanto(t) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'long' });
}
function tarjetaCuenta() {
  const c = cuentaDe();
  if (!c.conectada && c.vencio && c.correo) return `<div class="tarjeta cuenta"><b>Tu cuenta</b><p>${esc(c.correo)}<small class="mal">La sesión terminó en este celular. Entra otra vez para seguir guardando en la nube.</small></p>
    <div class="pie"><button class="btn btn-tinta" data-cta="entrar">Entrar</button></div></div>`;
  if (!c.conectada) return `<div class="tarjeta cuenta"><b>Tu cuenta</b><p>Crea una cuenta y tus pendientes, entrenamientos, puntos y pasos se guardan solos en la nube. Si desinstalas o cambias de celular, entras y vuelve todo.</p>
    <div class="pie"><button class="btn btn-claro" data-cta="entrar">Ya tengo cuenta</button><button class="btn btn-tinta" data-cta="crear">Crear</button></div></div>`;
  return `<div class="tarjeta cuenta"><b>Tu cuenta</b><p>${esc(c.correo)}<small>${c.error ? 'No se pudo guardar la última vez: ' + esc(c.error) + '. Lo intento de nuevo solo.' : c.ult ? 'Guardado en la nube ' + haceCuanto(c.ult) : 'Conectada'}</small></p>
    <div class="pie"><button class="btn btn-claro" data-cta="salir">Cerrar sesión</button><button class="btn btn-tinta" data-cta="sync">Guardar ahora</button></div>
    <div class="c-filas">
      <button data-cta="celulares"><b>Tus celulares</b><small>${c.confianza === false ? 'Este celular no se recuerda: pide entrar cada 24 h' : 'Este celular se recuerda'}</small></button>
      <button data-cta="rescate"><b>Código de rescate</b><small>Para poner una clave nueva si la olvidas</small></button>
    </div>
    <button class="enlace peligro" data-cta="borrar">Borrar mi cuenta y lo que hay en la nube</button></div>`;
}
const SW_RECORDAR = `<label class="c-recordar"><input type="checkbox" id="cRecordar" checked><span><b>Recordar este celular</b><small>No te vuelve a pedir la clave aquí. Desmárcalo si el celular no es tuyo.</small></span></label>`;
function hojaCuenta(modo) {
  const crear = modo === 'crear', rec = modo === 'recuperar', previo = cuentaDe().correo || '';
  const tit = crear ? 'Crear tu cuenta' : rec ? 'Recuperar tu cuenta' : 'Entrar a tu cuenta';
  const sub = crear ? 'Con tu correo y una clave. Lo que tienes en este celular se guarda en tu cuenta.' : rec ? 'Escribe el código de rescate que guardaste al crear la cuenta y elige una clave nueva.' : 'Con el correo y la clave que usaste al crearla.';
  abreHoja(`<h2>${tit}</h2><p class="sub">${sub}</p>
    <label class="campo"><span>Correo</span><input id="cCorreo" type="email" autocomplete="email" inputmode="email" autocapitalize="off" value="${esc(previo)}"></label>
    ${rec ? `<label class="campo"><span>Código de rescate</span><input id="cCodigo" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" maxlength="19" class="c-codigo"></label>` : ''}
    <label class="campo"><span>${rec ? 'Clave nueva' : 'Clave'}</span><input id="cClave" type="password" autocomplete="${crear || rec ? 'new-password' : 'current-password'}" minlength="6"></label>
    ${crear || rec ? '<p class="texto-tenue">Al menos 6 caracteres.</p>' : ''}
    ${SW_RECORDAR}
    <p class="c-error" id="cError" role="alert"></p>
    <div class="pie"><button class="btn btn-claro" id="cOtro">${crear ? 'Ya tengo cuenta' : rec ? 'Volver' : 'Crear una nueva'}</button><button class="btn btn-tinta" id="cOk">${crear ? 'Crear cuenta' : rec ? 'Cambiar clave' : 'Entrar'}</button></div>
    ${modo === 'entrar' ? '<button class="enlace c-olvide" id="cOlvide">Olvidé mi clave</button>' : ''}`, h => {
    $('cOtro').onclick = () => hojaCuenta(crear ? 'entrar' : rec ? 'entrar' : 'crear');
    if ($('cOlvide')) $('cOlvide').onclick = () => { const v = $('cCorreo').value; hojaCuenta('recuperar'); $('cCorreo').value = v; };
    if (rec) $('cCodigo').oninput = e => { const p = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16); e.target.value = p.replace(/(.{4})(?=.)/g, '$1-'); };
    const ir = () => {
      const correo = $('cCorreo').value.trim(), clave = $('cClave').value, codigo = rec ? $('cCodigo').value : '';
      if (!/^\S+@\S+\.\S+$/.test(correo)) return $('cError').textContent = 'Escribe un correo válido.';
      if (rec && codigo.replace(/-/g, '').length !== 16) return $('cError').textContent = 'El código de rescate tiene 16 letras y números.';
      if (clave.length < 6) return $('cError').textContent = 'La clave necesita al menos 6 caracteres.';
      $('cError').textContent = ''; $('cOk').disabled = true; $('cOk').textContent = 'Un momento…';
      N.cuentaEntrar(modo, correo, clave, codigo, $('cRecordar').checked);
    };
    $('cOk').onclick = ir; $('cClave').onkeydown = e => { if (e.key === 'Enter') ir(); };
    setTimeout(() => (previo && !rec ? $('cClave') : $('cCorreo')).focus(), 50);
  });
}
/* muestra el código de rescate una sola vez; "después" sigue con lo que tocaba */
function hojaRescate(codigo, despues) {
  abreHoja(`<h2>Tu código de rescate</h2>
    <p class="sub">Si olvidas la clave, con este código pones una nueva. Guárdalo fuera del celular: una foto en otro lado, un papel o tu gestor de claves. No te lo vuelvo a mostrar.</p>
    <p class="c-rescate" id="cCod">${esc(codigo)}</p>
    <div class="pie"><button class="btn btn-claro" id="cCopiar">Copiar</button><button class="btn btn-tinta" id="cGuarde">Ya lo guardé</button></div>`, () => {
    $('cCopiar').onclick = () => { try { navigator.clipboard.writeText(codigo); toast('Copiado'); } catch (e) { toast('Mantén presionado el código para copiarlo'); } };
    $('cGuarde').onclick = () => { cierraHoja(); if (despues) despues(); };
  });
}
window.alCuenta = r => {
  if (r.error) { if ($('cError')) { $('cError').textContent = r.error; $('cOk').disabled = false; $('cOk').textContent = 'Intentar otra vez'; } else toast(r.error); return; }
  if (r.preguntar) return abreHoja(`<h2>Esta cuenta ya tiene cosas guardadas</h2>
    <p class="sub">Y este celular también. ¿Con cuáles te quedas? Las otras se reemplazan.</p>
    <div class="chips grandes"><button class="chip" data-eleg="nube">Las de mi cuenta<small>lo que guardaste antes</small></button>
    <button class="chip" data-eleg="celular">Las de este celular<small>se suben y reemplazan las de la cuenta</small></button></div>`, h => {
      h.onclick = e => { const b = e.target.closest('[data-eleg]'); if (!b) return; h.querySelectorAll('button').forEach(x => x.disabled = true); N.cuentaElegir(b.dataset.eleg); };
    });
  cierraHoja();
  if (r.borrada) { toast('Cuenta borrada. Lo que hay en este celular sigue aquí.'); return pinta(); }
  const seguir = () => {
    if (r.llego) { sessionStorage.setItem('nota-act', 'volvieron tus cosas de la nube'); return location.reload(); }
    toast('Listo, tu cuenta guarda todo sola'); pinta();
  };
  if (r.rescate) hojaRescate(r.rescate, seguir); else seguir();
};
window.alRescate = r => {
  if (r.error) { if ($('cError')) { $('cError').textContent = r.error; $('cOk').disabled = false; $('cOk').textContent = 'Intentar otra vez'; } else toast(r.error); return; }
  hojaRescate(r.rescate);
};
window.alCelulares = r => {
  if (r.error) { toast(r.error); if (hojaAbierta) cierraHoja(); return pinta(); }
  const fila = d => { const este = d.id === r.este;
    return `<li><div class="c-cel"><b>${esc(d.nombre || 'Celular')}${este ? ' <em>Este celular</em>' : ''}</b>
      <small>${este ? 'Abierto ahora' : 'Último uso ' + haceCuanto(new Date(d.ultimo).getTime())}</small></div>
      <div class="interruptor chico"><div><b>Recordar</b><small>${d.confianza ? 'no pide la clave' : 'pide entrar cada 24 h'}</small></div>
        <button class="sw" role="switch" aria-checked="${d.confianza}" aria-label="Recordar ${esc(d.nombre || 'celular')}" data-conf="${esc(d.id)}"></button></div>
      ${este ? '' : `<button class="enlace peligro" data-quitar="${esc(d.id)}">Quitar este celular</button>`}</li>`; };
  const html = `<h2>Tus celulares</h2><p class="sub">Donde tu cuenta está abierta. Si perdiste uno o ya no es tuyo, quítalo: tendrá que volver a entrar con la clave.</p>
    <ul class="c-lista">${r.lista.map(fila).join('')}</ul>
    <div class="pie"><button class="btn btn-tinta" id="cListo">Listo</button></div>`;
  const montar = h => {
    $('cListo').onclick = () => { cierraHoja(); pinta(); };
    h.onclick = e => {
      const q = e.target.closest('[data-quitar]'), s = e.target.closest('[data-conf]');
      if (q) { q.disabled = true; q.textContent = 'Quitando…'; N.cuentaQuitar(q.dataset.quitar); }
      if (s) { const v = s.getAttribute('aria-checked') !== 'true'; s.setAttribute('aria-checked', v); N.cuentaConfiar(s.dataset.conf, v); }
    };
  };
  if (hojaAbierta && $('cListo')) { $('hoja').innerHTML = html; montar($('hoja')); } else abreHoja(html, montar);
};
window.alNube = r => {
  if (r.llego) { recargar = true; sessionStorage.setItem('nota-act', 'llegaron cambios de tu cuenta'); }
  else if (vista === 'ajustes' && libre()) pinta();
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-cta]'); if (!b) return;
  const a = b.dataset.cta;
  if (a === 'crear' || a === 'entrar') hojaCuenta(a);
  else if (a === 'celulares') { abreHoja('<h2>Tus celulares</h2><p class="sub">Cargando…</p>'); N.cuentaCelulares(); }
  else if (a === 'rescate') abreHoja(`<h2>Código de rescate nuevo</h2><p class="sub">Si perdiste el que tenías, crea uno nuevo. El anterior deja de servir.</p>
    <label class="campo"><span>Tu clave, para confirmar</span><input id="cClave" type="password" autocomplete="current-password"></label><p class="c-error" id="cError" role="alert"></p>
    <div class="pie"><button class="btn btn-claro" id="sNo">Cancelar</button><button class="btn btn-tinta" id="cOk">Crear código</button></div>`, () => {
      $('sNo').onclick = cierraHoja; $('cOk').onclick = () => { $('cOk').disabled = true; $('cOk').textContent = 'Un momento…'; N.cuentaRescate($('cClave').value); }; });
  else if (a === 'sync') { N.cuentaSync(); toast('Guardando…'); }
  else if (a === 'salir') abreHoja(`<h2>¿Cerrar sesión?</h2><p class="sub">Tus cosas se quedan en este celular, pero los cambios nuevos ya no se guardan en la nube hasta que vuelvas a entrar.</p>
    <div class="pie"><button class="btn btn-claro" id="sNo">Cancelar</button><button class="btn btn-tinta" id="sSi">Cerrar sesión</button></div>`, () => {
      $('sNo').onclick = cierraHoja; $('sSi').onclick = () => { N.cuentaSalir(); cierraHoja(); pinta(); toast('Sesión cerrada'); }; });
  else if (a === 'borrar') abreHoja(`<h2>Borrar tu cuenta</h2><p class="sub">Se borra todo lo guardado en la nube y no se puede deshacer. Lo de este celular se queda.</p>
    <label class="campo"><span>Tu clave, para confirmar</span><input id="cClave" type="password" autocomplete="current-password"></label><p class="c-error" id="cError" role="alert"></p>
    <div class="pie"><button class="btn btn-claro" id="sNo">Cancelar</button><button class="btn btn-rojo-lleno" id="cOk">Borrar cuenta</button></div>`, () => {
      $('sNo').onclick = cierraHoja; $('cOk').onclick = () => { $('cOk').disabled = true; N.cuentaBorrar($('cClave').value); }; });
});
setInterval(() => { if (N.cuentaLlego && !document.hidden && N.cuentaLlego()) alNube({ llego: true }); }, 3000);

// ---------- actualizaciones: la app se pone al día sola desde el servidor ----------
// Lo nuevo se baja por detrás mientras se usa la app:
//  - pantalla (www): entra sola, sin cerrar la app, apenas la persona lleva 3 s quieta (o al salir de la app). Vuelve al mismo lugar.
//  - APK: se baja con la barrita de arriba y se instala al abrir la app (o al volver tras 2 min fuera): eso sí la cierra y reabre.
let apkNueva = 0, recargar = false, webLista = false, bajandoApk = false, ultRevision = 0;
function revisarNube() { if (N.actualizar && !recargar && Date.now() - ultRevision > 20000) { ultRevision = Date.now(); N.actualizar(); } }
// con la app abierta: cada toque revisa si hay algo nuevo (como mucho cada 20 s)
document.addEventListener('pointerdown', revisarNube, { passive: true, capture: true });
// barrita de arriba mientras baja una actualización
const barraAct = (pct, txt) => { const b = $('barraAct'); b.hidden = false; b.querySelector('i').style.width = pct + '%'; if (txt) b.querySelector('span').textContent = txt; };
const quitaBarra = () => { $('barraAct').hidden = true; };
const arranque = $('arranque');
let arrTope = 0;
function entra() { clearTimeout(arrTope); if (arranque.hidden || arranque.classList.contains('fuera')) return; arranque.classList.add('fuera'); setTimeout(() => arranque.hidden = true, 300); }
window.alProgreso = (i, n) => barraAct(Math.round(100 * i / n), 'Actualizando…');
window.alActualizar = r => {
  if (r.apk) {
    if (N.bajarApk) { if (+N.apkLista() !== r.apk && !bajandoApk) { bajandoApk = true; barraAct(0, 'Actualizando… 0%'); N.bajarApk(r.apk); } }
    else if (r.apk !== apkNueva) { apkNueva = r.apk; if (libre()) pinta(); }   // APK vieja sin descarga por detrás: botón "Instalar"
  }
  if (r.web) { webLista = true; sessionStorage.setItem('nota-act', r.nota || 'Ya tienes lo último'); }
  if (!bajandoApk) quitaBarra();
};
window.alBajarApk = p => barraAct(p, `Actualizando… ${p}%`);
window.alApkLista = ok => { bajandoApk = false; quitaBarra(); if (ok) toast('Actualización lista: se instala la próxima vez que abras la app'); };
// Instala la APK que ya se bajó (al abrir o al volver tras 2 min fuera). Si falló hace poco, no insiste: queda el botón.
function instalarLista() {
  const v = N.apkLista ? +N.apkLista() : 0;
  if (!v) return false;
  if (puedeInstalar() !== true) { apkNueva = v; return false; }
  const intento = JSON.parse(localStorage.getItem('apk-intento') || '{}');
  if (intento.v === v && Date.now() - intento.t < 10 * 60000) { apkNueva = v; return false; }
  localStorage.setItem('apk-intento', JSON.stringify({ v, t: Date.now() }));
  arranque.hidden = false; arranque.classList.remove('fuera'); arranque.classList.add('con-progreso');
  $('arrTxt').textContent = 'Instalando la versión nueva…'; $('arrBar').style.width = '100%';
  clearTimeout(arrTope); arrTope = setTimeout(entra, 15000);
  N.instalarApk();
  return true;
}
window.alInstalar = r => { if (r === 'permiso') { entra(); abrirPermisoInstalar(); } else if (r !== 'ok') { toast(r); entra(); } pinta(); };
// Android rechaza la actualización si Acuérdate no puede "instalar apps desconocidas": se pide antes
const puedeInstalar = () => { try { return JSON.parse(N.permisos()).instalar; } catch (e) { return undefined; } };   // undefined: APK vieja, no sabe
// sin el permiso, al tocar Instalar se abre directo el ajuste; al volver a la app se instala sola
let instalarAlVolver = false;
function abrirPermisoInstalar() {
  instalarAlVolver = true; localStorage.setItem('instalar-ok', Date.now());
  toast('Activa "Instalar apps desconocidas" para Acuérdate y vuelve');
  if (N.abrirInstalar) N.abrirInstalar(); else N.abrirApp();   // (llamarlas sueltas no funciona en Android)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !instalarAlVolver) return;
  instalarAlVolver = false;
  setTimeout(() => { if (puedeInstalar() !== false) N.instalarApk(); else toast('Sigue faltando el permiso para instalar'); }, 400);
});
function instalarApk(b) {
  const p = puedeInstalar();
  // APK vieja (no sabe si hay permiso): la primera vez abre el ajuste; si en 3 min no se instaló, lo vuelve a abrir
  if (p === false || (p === undefined && !(Date.now() - (+localStorage.getItem('instalar-ok') || 0) < 3 * 60000))) return abrirPermisoInstalar();
  if (b) { b.disabled = true; b.textContent = 'Bajando…'; }
  N.instalarApk();
}
setInterval(() => { if (recargar && libre() && !document.hidden) location.reload(); }, 2000);   // cambios que llegaron de la cuenta
// pantalla nueva con la app abierta: no interrumpe si está tocando, escribiendo, en un descanso, con un aviso a la vista o bajando la APK
let ultToque = Date.now();
['pointerdown', 'scroll', 'input'].forEach(t => document.addEventListener(t, () => { ultToque = Date.now(); }, { passive: true, capture: true }));
const quieto = () => Date.now() - ultToque > 3000 && !$('iCaptura').value.trim() && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')
  && $('aviso').hidden && !bajandoApk && !(typeof descanso !== 'undefined' && descanso);
setInterval(() => { if (webLista && !document.hidden && libre() && quieto()) location.reload(); }, 1000);
let ocultaDesde = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { ocultaDesde = Date.now(); if ((recargar || webLista) && libre()) location.reload(); return; }
  const tras = ocultaDesde && Date.now() - ocultaDesde >= 2 * 60000;
  ocultaDesde = 0;
  if (!(tras && libre() && instalarLista())) revisarNube();
});
// al abrir no se espera a internet: si hay una APK ya bajada se instala; si no, se entra de una y se revisa por detrás
if (!instalarLista()) {
  entra();
  if (N.actualizar && !sessionStorage.getItem('nota-act')) { ultRevision = Date.now(); N.actualizar(); }
}
if (sessionStorage.getItem('nota-act')) { const n = sessionStorage.getItem('nota-act'); sessionStorage.removeItem('nota-act'); setTimeout(() => toast('App actualizada: ' + n), 600); }

// al recargarse por una actualización vuelve a la misma sección y al mismo punto de la pantalla, no al inicio
addEventListener('pagehide', () => { try { sessionStorage.setItem('lugar', JSON.stringify({ v: vista, y: scrollY })); } catch (e) { } });
{ let l = null; try { l = JSON.parse(sessionStorage.getItem('lugar') || 'null'); } catch (e) { }
  sessionStorage.removeItem('lugar');
  aplicaSecciones(); ir(l && VISTAS[l.v] ? l.v : 'hoy');
  if (l && l.y) requestAnimationFrame(() => requestAnimationFrame(() => scrollTo(0, l.y))); }
if (!localStorage.getItem('pidio')) { localStorage.setItem('pidio', '1'); try { if (JSON.parse(N.permisos()).notis === false) N.pedirNotis(); } catch (e) { } }
