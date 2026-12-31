'use strict';
/* Reseñas de la app: la gente dice qué le gusta, qué no y qué quiere (con foto), los demás votan ↑ o ↓ y responden.
   Además hay 1000 bots, siempre marcados como "Bot" y con borde naranja: votan, publican y responden según lo que sienten por cada persona (servidor/bots.mjs).
   Viaja por N.resenas(pedido, json) → alResenas(pedido, respuesta). */

// íconos de fontfine
const RZ_ICO = {
  arriba: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  abajo: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  comentario: '<path d="M12 3.5c5 0 9 3.4 9 7.75S17 19 12 19c-1.2 0-2.3-.2-3.3-.5L4 20.5l1.3-3.7C3.9 15.3 3 13.4 3 11.25 3 6.9 7 3.5 12 3.5z"/>',
  bot: '<path d="M7 7.5h10a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1 -2.5 2.5h-10a2.5 2.5 0 0 1 -2.5 -2.5v-7a2.5 2.5 0 0 1 2.5 -2.5z"/><path d="M10.35 3.75a1.65 1.65 0 1 0 3.3 0a1.65 1.65 0 1 0 -3.3 0z"/><path d="M9 12h.01M15 12h.01M9.5 16h5"/><path d="M12 7.5V5M2.5 12v3M21.5 12v3"/>',
  foto: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.5" cy="9.5" r="1.75"/><path d="M3.5 17l5-5 4 4 2.5-2.5 5.5 5.5"/>',
  reportar: '<path d="M5 21V4M5 4.5h11.5l-2 4 2 4H5"/>',
  borrar: '<path d="M4 7h16"/><path d="M10 3.5h4"/><path d="M6 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5L18 7"/><path d="M10 11v6M14 11v6"/>',
  urna: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  aire: '<path d="M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7a2 2 0 1 1-2 2"/>',
  responder: '<path d="M9.5 6L4 11.5l5.5 5.5M4 11.5h9.5a6.5 6.5 0 0 1 6.5 6.5v1"/>',
  ojo: '<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  editar: '<path d="M4 20l1-4L16 5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="M14 7l3 3"/>',
  idea: '<path d="M9 17.5v-1.3c0-1-.5-1.8-1.3-2.6A6 6 0 1 1 16.3 13.6c-.8.8-1.3 1.6-1.3 2.6v1.3z"/><path d="M9.5 20.5h5"/>',
  queja: '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z"/><path d="M8.5 16a4.5 4.5 0 0 1 7 0M9 9.5v.5M15 9.5v.5"/>',
  elogio: '<path d="M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z"/>',
  enviar: '<path d="M21 3L3 10.5l7 3 3 7z"/><path d="M10 13.5L21 3"/>',
};
const rzI = n => `<svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RZ_ICO[n]}</svg>`;
const RZ_TIPO = { idea: 'Idea', queja: 'Queja', elogio: 'Me gusta' };
const RZ_ORDEN = [['nuevas', 'Nuevas'], ['top', 'Más apoyadas'], ['debate', 'Más discutidas'], ['mias', 'Mías']];
const RZ_COLOR = ['#C2473B', '#A8622A', '#7A6A1E', '#3B7A4B', '#22757A', '#3A62A8', '#6D4BB0', '#A33E78'];

if (!window.Nativo) N.resenas = (n, j) => fetch('/api/resenas', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem('api-token') }, body: j })
  .then(r => r.json()).then(r => alResenas(n, r), () => alResenas(n, { error: 'No hay conexión. Revisa tu internet.' }));   // en la computadora, para probar
const RZ_FOTO = (window.Nativo ? 'https://acuerdate.duckdns.org' : '') + '/api/resenas?foto=';

let rzN = 0; const rzEspera = {};
window.alResenas = (n, r) => { const f = rzEspera[n]; delete rzEspera[n]; if (f) f(r); };
/** pide algo a la API; si falla muestra el error y devuelve null */
function rzPide(a, datos, callado) {
  return new Promise(ok => { const n = ++rzN; rzEspera[n] = r => { if (r.error && !callado) toast(r.error); ok(r.error ? null : r); }; N.resenas(n, JSON.stringify(Object.assign({ a }, datos))); });
}

const RZ = { orden: 'nuevas', l: null, yo: null, sugerido: '', mas: false, cargando: false, fallo: false };
const rzNum = n => n >= 10000 ? Math.round(n / 1000) + ' mil' : String(n);
const rzHace = t => haceCuanto(new Date(t).getTime());
const rzAvatar = (p, cls = '') => `<span class="rz-av ${cls}" style="--c:${RZ_COLOR[p.color] || RZ_COLOR[0]}">${p.bot ? rzI('bot') : esc([...p.nombre][0].toUpperCase())}</span>`;
const rzBot = p => p.bot ? '<em class="rz-bot">Bot</em>' : '';
// lo que siente un bot por alguien (servidor/api/_alma.js)
const RZ_LAZO = { enamorado: n => 'Se derrite por ' + n, intenso: n => 'No supera a ' + n, rebelde: n => 'En rebelión contra ' + n, fan: n => 'Fan de ' + n, agrado: n => n === 'ti' ? 'Le caes bien' : 'Le cae bien ' + n, neutro: n => n === 'ti' ? 'Neutral contigo' : 'Neutral con ' + n, desagrado: n => n === 'ti' ? 'Le caes mal' : 'Le cae mal ' + n, hater: n => 'Hater de ' + n };
const RZ_TI = { fan: 'Es tu fan', hater: 'Es tu hater', intenso: 'No te supera' };
const rzLazo = (l, n) => n === 'ti' && RZ_TI[l] ? RZ_TI[l] : RZ_LAZO[l] ? RZ_LAZO[l](n) : '';
const rzTono = x => x.tono && x.sobre ? `<span class="rz-tono">${esc(rzLazo(x.tono, x.sobre))}</span>` : '';
const RZ_BANDO = [['fan', 'Fans'], ['agrado', 'A favor'], ['neutro', 'Neutrales'], ['desagrado', 'En contra'], ['hater', 'Haters']];
const rzMio = p => !!RZ.yo && RZ.yo.id === p.id;

// votación de un bot: los resultados se ven al votar, y se puede cambiar
function rzUrna(r) {
  const v = r.votacion; if (!v) return '';
  const t = v.votos.reduce((a, b) => a + b, 0), ya = v.mia !== null, gana = Math.max(...v.votos);
  return `<div class="rz-urna${ya ? ' ya' : ''}" role="group" aria-label="Votación">${v.opciones.map((o, i) => { const p = t ? Math.round(v.votos[i] / t * 100) : 0;
    return `<button data-rz="elegir:${r.id}:${i}" aria-pressed="${v.mia === i}" class="${v.mia === i ? 'on' : ''}${ya && v.votos[i] === gana ? ' gana' : ''}">${ya ? `<i style="width:${p}%"></i>` : ''}<span>${esc(o)}</span>${ya ? `<b>${p} %</b>` : ''}</button>`; }).join('')}
    <small>${t === 1 ? '1 voto' : rzNum(t) + ' votos'}${ya ? '' : '. Vota para ver cómo va'}</small></div>`;
}
async function rzElige(id, opcion) {
  const r = await rzPide('elegir', { id, opcion }); if (!r) return;
  rzPone(r.resena); rzHtml = '';
  document.querySelectorAll(`.rz-carta[data-id="${id}"] .rz-urna`).forEach(u => u.outerHTML = rzUrna(r.resena));
  if (rzAlVotar) rzAlVotar(r.resena);
}

// ---------- avisos (la campana de arriba) ----------
const RZ_AIRE = { tenso: 'Tenso', animado: 'Animado', dividido: 'Dividido', callado: 'Callado', tranquilo: 'Tranquilo' };
const RZ_NOTI = { comentario: 'respondió a tu comentario', resena: 'respondió a tu reseña', sobre_mi: 'publicó algo sobre ti', amigo: 'publicó una reseña', votacion: 'abrió una votación' };
const RZ_CAMBIO = { fan: 'ahora es tu fan', hater: 'ahora es tu hater', enamorado: 'se está derritiendo por ti', intenso: 'no deja de pensar en ti', rebelde: 'se rebeló contra ti' };
const rzVistas = () => localStorage.getItem('notis-vistas') || new Date(Date.now() - 2 * 864e5).toISOString();
const rzNotiPon = n => { const b = $('nNotis'); b.hidden = !n; b.textContent = n > 9 ? '9+' : n; $('bNotis').setAttribute('aria-label', n ? `Avisos: ${n} nuevos` : 'Avisos'); };
async function rzNotiCuenta() { if (document.hidden || !N.resenas) return; if (!conectado()) return rzNotiPon(0); const r = await rzPide('notis', { desde: rzVistas() }, true); if (r && 'nuevas' in r) rzNotiPon(r.nuevas); }
setTimeout(rzNotiCuenta, 2500); setInterval(rzNotiCuenta, 30000);
const rzMarca = (n, u) => u === 'r' ? n + (n === 1 ? ' repetición' : ' repeticiones') : gU() === 'lb' ? Math.round(n * LB) + ' lb' : String(n).replace('.', ',') + ' kg';
const rzGym = x => { const e = typeof EST === 'object' && EST[x.ej] ? EST[x.ej][0].toLowerCase() : 'un ejercicio', d = x.datos || {}, con = d.n ? rzMarca(d.n, d.u) + (d.r ? ` × ${d.r}` : '') : '';
  const dif = d.tuyo ? +(d.n - d.tuyo).toFixed(1) : 0, frente = dif > 0 ? ` Te supera por ${rzMarca(dif, d.u)}.` : dif < 0 ? ` Está a ${rzMarca(-dif, d.u)} de ti.` : d.tuyo ? ' Te igualó.' : d.antes ? ` Antes hacía ${rzMarca(d.antes, d.u)}.` : '';
  return { supero: [`hizo PR en ${e} y te superó`, con + '.' + frente], marca: ['hizo PR en ' + e, con + '.' + frente], ranking: ['te pasó en el ranking', `Va con ${d.t} puntos y tú con ${d.tuyo}.`],
    solicitud: ['quiere ser tu amigo en el gym', ''], cartas: ['te ofrece un intercambio de cartas', ''] }[x.que] || ['', '']; };
const rzEsGym = x => x.de === 'gym';
function rzNotis() {
  if (!conectado()) return hojaCuenta('crear');
  if (!N.resenas) return toast('Falta actualizar la app');
  const antes = rzVistas(); let d = null, solo = '';
  const fila = x => { const nueva = new Date(x.creado) > new Date(antes) ? ' nueva' : '', g = rzEsGym(x), aire = x.que === 'ambiente', [t, sub] = g ? rzGym(x) : aire ? ['Ambiente: ' + (RZ_AIRE[x.estado] || '').toLowerCase(), x.texto] : [x.que === 'lazo' ? RZ_CAMBIO[x.lazo] || '' : RZ_NOTI[x.que], x.texto];
    const va = g ? 'gym' : aire ? (x.sobre ? 'perfil:' + x.sobre : '') : x.que === 'lazo' ? 'perfil:' + x.quien.id : 'ver:' + x.resena;
    return `<li><button class="rz-noti${nueva}" ${va ? `data-rz="${va}"` : ''}>${g || aire ? `<span class="rz-av aire">${g ? icoDuo('pesa') : rzI('aire')}</span>` : rzAvatar(x.quien)}<span><b>${g ? esc(x.alias) + ' ' : aire ? '' : esc(x.quien.nombre) + rzBot(x.quien) + ' '}${esc(t)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}<small><em class="rz-de${g ? ' gym' : ''}">${g ? 'Gym' : 'Reseñas'}</em>${rzHace(x.creado)}</small></span></button></li>`; };
  const html = () => { if (!d) return '<p class="rz-carga">Cargando…</p>';
    const l = d.notis.filter(x => !solo || rzEsGym(x) === (solo === 'gym'));
    return `<div class="chips rz-orden">${[['', 'Todo'], ['gym', 'Gym'], ['resenas', 'Reseñas']].map(([k, t]) => `<button class="chip${solo === k ? ' on' : ''}" data-de="${k}">${t}</button>`).join('')}</div>` +
      (l.length ? `<ul class="rz-gente">${l.map(fila).join('')}</ul>` : `<div class="vacio"><h2>Nada por ahora</h2><p>${solo === 'gym' ? 'Aquí sale cuando un amigo te supera o hace una nueva marca.' : 'Aquí sale quién te responde, qué hacen tus amigos y cómo está el ambiente entre los bots.'}</p></div>`); };
  abrePanel('Avisos', html, c => { rzAlVivo = null;
    c.onclick = e => { const b = e.target.closest('[data-de]'); if (b) { solo = b.dataset.de; c.innerHTML = html(); } };
    if (d) return;
    rzPide('notis', {}).then(r => { if (!r) { if (c.isConnected) c.innerHTML = '<div class="vacio"><p>No se pudieron cargar.</p></div>'; return; } d = r; localStorage.setItem('notis-vistas', r.ahora); rzNotiPon(0); if (c.isConnected) c.innerHTML = html(); }); });
}
$('bNotis').onclick = rzNotis;

// ---------- lista ----------
function rzCarta(r, entera) {
  const vot = r.arriba + r.abajo;
  return `<article class="rz-carta${r.autor.bot ? ' de-bot' : ''}" data-id="${r.id}">
    <header><button class="rz-quien" data-rz="perfil:${r.autor.id}">${rzAvatar(r.autor)}<span><b>${esc(r.autor.nombre)}${rzBot(r.autor)}</b><small>${rzHace(r.creado)}</small></span></button>
      ${r.autor.bot ? '' : `<span class="rz-tipo ${r.tipo}">${rzI(r.tipo)}${RZ_TIPO[r.tipo] || ''}</span>`}</header>${rzTono(r)}
    ${entera ? `<p class="rz-txt">${esc(r.texto)}</p>` : `<button class="rz-txt corto" data-rz="ver:${r.id}">${esc(r.texto)}</button>`}
    ${r.foto ? `<button class="rz-foto" data-rz="${entera ? 'foto:' + r.foto : 'ver:' + r.id}" aria-label="Ver la imagen"><img src="${RZ_FOTO}${r.foto}" alt="Imagen de la reseña" loading="lazy"></button>` : ''}
    ${rzUrna(r)}
    <footer>
      <button class="rz-voto rz-si${r.voto === 1 ? ' on' : ''}" data-rz="votar:${r.id}:1" aria-pressed="${r.voto === 1}" aria-label="De acuerdo">${rzI('arriba')}<b>${rzNum(r.arriba)}</b></button>
      <button class="rz-voto rz-no${r.voto === -1 ? ' on' : ''}" data-rz="votar:${r.id}:-1" aria-pressed="${r.voto === -1}" aria-label="No estoy de acuerdo">${rzI('abajo')}<b>${rzNum(r.abajo)}</b></button>
      ${entera ? '' : `<button class="rz-resp" data-rz="ver:${r.id}" aria-label="Respuestas">${rzI('comentario')}<b>${r.respuestas}</b></button>`}
      <span class="rz-vistas">${rzI('ojo')}<b>${rzNum(r.vistas)}</b></span>
    </footer>
    <div class="rz-barra" aria-hidden="true" ${vot ? '' : 'hidden'}><i style="width:${vot ? (r.arriba / vot * 100).toFixed(1) : 50}%"></i></div>
    ${entera ? `<button class="rz-quienes" data-rz="votantes:${r.id}:1">${r.leida ? 'Ver quién votó' : 'Todavía no hay votos'}<svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>` : ''}
  </article>`;
}
let rzHtml = '';
function pintaResenas() {
  const v = $('vResenas'); let h;
  if (!conectado()) RZ.l = RZ.yo = null;
  if (!conectado()) h = `<div class="vacio"><h2>Opina sobre la app</h2><p>Di qué te gusta, qué no y qué quieres que pongamos. Necesitas tu cuenta (gratis).</p><div class="pie"><button class="btn btn-tinta" data-rz="cuenta">Crear cuenta o entrar</button></div></div>`;
  else if (!N.resenas) h = '<div class="vacio"><h2>Falta actualizar</h2><p>Las reseñas llegan con la versión nueva de la app, que se está bajando sola. Ciérrala y ábrela en un rato para instalarla.</p></div>';
  else {
    if (!RZ.l && !RZ.cargando && !RZ.fallo) rzCarga();
    const vacia = RZ.orden === 'mias' ? '<h2>No has publicado nada</h2><p>Cuéntanos qué cambiarías.</p>' : '<h2>Todavía no hay reseñas</h2><p>Sé la primera persona en opinar.</p>';
    h = `<div class="tarjeta rz-top">${RZ.yo ? `<button class="rz-yo" data-rz="perfil:${RZ.yo.id}" aria-label="Mi perfil">${rzAvatar(RZ.yo)}</button>` : ''}<button class="rz-escribe" data-rz="nueva"><span>¿Qué te gusta o qué cambiarías?</span>${icoLinea('pen-to-square')}</button></div>
      <div class="chips rz-orden">${RZ_ORDEN.map(([k, t]) => `<button class="chip${RZ.orden === k ? ' on' : ''}" data-rz="orden:${k}">${t}</button>`).join('')}</div>
      ${RZ.l ? RZ.l.map(r => rzCarta(r)).join('') || `<div class="vacio">${vacia}</div>` : RZ.fallo ? '<div class="vacio"><h2>No se pudo cargar</h2><p>Revisa tu internet.</p><div class="pie"><button class="btn btn-tinta" data-rz="recargar">Intentar otra vez</button></div></div>' : '<p class="rz-carga">Cargando…</p>'}
      ${RZ.l && RZ.mas ? '<div class="pie"><button class="btn btn-claro" data-rz="mas">Ver más</button></div>' : ''}`;
  }
  if (h !== rzHtml || !v.firstChild) { const f = v.querySelector('.rz-orden'), x = f ? f.scrollLeft : 0; rzHtml = h; v.innerHTML = h; if (x && v.querySelector('.rz-orden')) v.querySelector('.rz-orden').scrollLeft = x; }   // sin cambios no se toca (se refresca sola)
}
const rzPinta = () => { if (vista === 'resenas' && !pilaPanel.length) pintaResenas(); };
async function rzCarga(mas, callado) {
  const orden = RZ.orden; RZ.cargando = true;
  const r = await rzPide('lista', { orden, desde: mas ? RZ.l.length : 0 }, callado || !mas);
  RZ.cargando = false;
  if (orden !== RZ.orden) return rzCarga();   // cambió de pestaña mientras cargaba
  if (!r) { if (!RZ.l) { RZ.fallo = true; rzPinta(); } return false; }
  RZ.fallo = false; RZ.yo = r.yo; RZ.sugerido = r.sugerido || ''; RZ.mas = r.mas;
  const vistos = new Set(mas ? RZ.l.map(x => x.id) : []);
  RZ.l = (mas ? RZ.l : []).concat(r.resenas.filter(x => !vistos.has(x.id)));
  rzPinta(); return true;
}
// ---------- en vivo: cada 3 s suben los números de lo que se está viendo ----------
let rzVivoYa = false, rzAlVivo = null;
function rzSalta(el, n) {   // cambia un número con un saltito
  const t = rzNum(n); if (!el || el.textContent === t) return;
  el.textContent = t; el.classList.remove('salta'); void el.offsetWidth; el.classList.add('salta');
}
async function rzVivo() {
  if (rzVivoYa || document.hidden || !N.resenas || vista !== 'resenas' || !conectado()) return;
  const cartas = [...(pilaPanel.length ? $('panel') : $('vResenas')).querySelectorAll('.rz-carta')];
  if (!cartas.length) return;
  rzVivoYa = true;
  const abierta = $('rzDet') && cartas[0] ? cartas[0].dataset.id : null;
  const r = await rzPide('vivo', { ids: [...new Set(cartas.map(c => c.dataset.id))].slice(0, 40), id: abierta }, true);
  rzVivoYa = false; if (!r) return;
  r.resenas.forEach(x => {
    [(RZ.l || []).find(y => y.id === x.id), rzVista[x.id]].forEach(y => { if (y) Object.assign(y, x); });
    document.querySelectorAll(`.rz-carta[data-id="${x.id}"]`).forEach(c => {
      rzSalta(c.querySelector('.rz-si b'), x.arriba); rzSalta(c.querySelector('.rz-no b'), x.abajo); rzSalta(c.querySelector('.rz-resp b'), x.respuestas); rzSalta(c.querySelector('.rz-vistas b'), x.vistas);
      const v = x.arriba + x.abajo, b = c.querySelector('.rz-barra'); b.hidden = !v; if (v) b.firstElementChild.style.width = (x.arriba / v * 100).toFixed(1) + '%';
    });
  });
  if (rzAlVivo) rzAlVivo(r, abierta);
}
setInterval(rzVivo, 3000);
// avisos de que te respondieron: los manda el celular (Respuestas.java); aquí solo se le pide que mire y se le dice qué reseña se está viendo
let rzAbierta = '';
function rzMira() { if (!document.hidden && N.mirarRespuestas && conectado()) N.mirarRespuestas($('rzDet') && pilaPanel.length ? rzAbierta : ''); }
setInterval(rzMira, 30000);
// las reseñas nuevas de otros aparecen solas
setInterval(() => { if (!document.hidden && vista === 'resenas' && libre() && N.resenas && conectado() && RZ.l && RZ.l.length <= 20 && !RZ.cargando) rzCarga(false, true); }, 20000);

// ---------- nombre ----------
function rzConNombre(luego) {
  if (RZ.yo) return luego();
  rzHojaNombre({ nombre: RZ.sugerido, bio: '', color: Math.floor(Math.random() * 8) }, luego, 'Elige tu nombre', 'Así te verán los demás en las reseñas. Tu correo nunca se muestra.');
}
function rzHojaNombre(p, luego, tit = 'Editar mi perfil', sub = 'Esto lo puede ver cualquiera que entre a las reseñas.') {
  let color = p.color;
  abreHoja(`<h2>${tit}</h2><p class="sub">${sub}</p>
    <label class="campo"><span>Nombre</span><input id="rzNom" maxlength="24" autocomplete="off" value="${esc(p.nombre || '')}"></label>
    <label class="campo"><span>Sobre ti (opcional)</span><input id="rzBio" maxlength="140" autocomplete="off" value="${esc(p.bio || '')}"></label>
    <div class="rz-colores" role="group" aria-label="Color">${RZ_COLOR.map((c, i) => `<button type="button" data-c="${i}" style="--c:${c}" class="${i === color ? 'on' : ''}" aria-label="Color ${i + 1}"></button>`).join('')}</div>
    <div class="pie"><button class="btn btn-tinta" id="rzOk">Guardar</button></div>`, h => {
    h.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { color = +b.dataset.c; h.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b)); });
    $('rzOk').onclick = async () => {
      const nombre = $('rzNom').value.trim(); if (nombre.length < 2) return $('rzNom').focus();
      const b = $('rzOk'); b.disabled = true;
      const r = await rzPide('nombre', { nombre, bio: $('rzBio').value, color });
      b.disabled = false; if (!r) return;
      RZ.yo = r.yo; cierraHoja(); luego(); rzPinta();
    };
  });
}

// ---------- escribir ----------
function rzAchica(img, lado, calidad) {
  const k = Math.min(1, lado / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', calidad).split(',')[1];   // al redibujarla se borran los datos ocultos (ubicación, celular)
}
function rzNueva() {
  let tipo = 'idea', foto = null, mini = null;
  abrePanel('Nueva reseña', `
    <div class="chips rz-tipos">${Object.keys(RZ_TIPO).map(k => `<button class="chip${k === tipo ? ' on' : ''}" data-t="${k}">${rzI(k)}${RZ_TIPO[k]}</button>`).join('')}</div>
    <label class="campo"><span>¿Qué opinas?</span><textarea id="rzTxt" rows="6" maxlength="1000" placeholder="Qué te gusta, qué te molesta o qué quieres que pongamos"></textarea></label>
    <div id="rzPrev"></div>
    <label class="btn btn-claro rz-elige">${rzI('foto')}<span id="rzEt">Agregar imagen</span><input type="file" accept="image/*" id="rzF"></label>
    <div class="pie"><button class="btn btn-tinta" id="rzPub">Publicar</button></div>
    <p class="sub">La ven todos los que usan la app.</p>`, c => {
    c.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tipo = b.dataset.t; c.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); });
    const quita = () => { foto = mini = null; $('rzPrev').innerHTML = ''; $('rzEt').textContent = 'Agregar imagen'; $('rzF').value = ''; };
    $('rzF').onchange = () => {
      const f = $('rzF').files[0]; if (!f) return;
      const u = URL.createObjectURL(f), img = new Image();
      img.onload = () => { foto = rzAchica(img, 1280, .8); if (foto.length > 1.15e6) foto = rzAchica(img, 1000, .6); mini = rzAchica(img, 336, .85); URL.revokeObjectURL(u);
        if (!$('rzPrev')) return;
        $('rzPrev').innerHTML = `<div class="rz-foto"><img alt="Tu imagen" src="data:image/jpeg;base64,${foto}"><button class="ico" id="rzQuita" aria-label="Quitar la imagen"><svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
        $('rzQuita').onclick = quita; $('rzEt').textContent = 'Cambiar imagen'; };
      img.onerror = () => { URL.revokeObjectURL(u); toast('Esa imagen no se pudo abrir'); };
      img.src = u;
    };
    $('rzPub').onclick = async () => {
      const texto = $('rzTxt').value.trim(); if (texto.length < 4) return $('rzTxt').focus();
      const b = $('rzPub'); b.disabled = true; b.textContent = 'Publicando…';
      const r = await rzPide('publicar', { tipo, texto, foto: foto || undefined, mini: mini || undefined });
      if (!r) { b.disabled = false; b.textContent = 'Publicar'; return; }
      RZ.orden = 'nuevas'; RZ.l = null; if ($('rzPub') === b) cierraPanel(); if (vista === 'resenas') pintaResenas(); toast('Publicada. Ya la están leyendo.');
    };
  });
}

// ---------- una reseña con sus respuestas ----------
function rzVer(id) {
  let d = null, padre = null, ult = [], nresp = null;
  const tira = nuevos => ult.map(p => `<li class="${nuevos.has(p.id) ? 'entra' : ''}"><button data-rz="perfil:${p.id}">${rzAvatar(p, 'chico')}<span>${esc(p.nombre)}${rzBot(p)}</span><i class="${p.valor > 0 ? 'rz-si' : 'rz-no'}">${rzI(p.valor > 0 ? 'arriba' : 'abajo')}</i></button></li>`).join('');
  const html = () => {
    if (!d) return '<p class="rz-carga">Cargando…</p>';
    const hijas = {}; d.respuestas.forEach(x => (hijas[x.padre || 0] = hijas[x.padre || 0] || []).push(x));
    const ids = new Set(d.respuestas.map(x => x.id)), raiz = d.respuestas.filter(x => !x.padre || !ids.has(x.padre));
    const una = (x, n) => `<li><div class="rz-r${x.autor.bot ? ' de-bot' : ''}"><button data-rz="perfil:${x.autor.id}" aria-label="Perfil de ${esc(x.autor.nombre)}">${rzAvatar(x.autor, 'chico')}</button><div>
        <b>${esc(x.autor.nombre)}${rzBot(x.autor)}</b><small>${rzHace(x.creado)}</small>${rzTono(x)}<p>${esc(x.texto)}</p>
        <span class="rz-acc" data-rid="${x.id}">${x.arriba === undefined ? '' : [[1, 'si', 'arriba', 'De acuerdo'], [-1, 'no', 'abajo', 'No estoy de acuerdo']].map(([v, k, i, t]) =>
          `<button class="rz-vr rz-${k}${x.voto === v ? ' on' : ''}" data-vota="${x.id}:${v}" aria-pressed="${x.voto === v}" aria-label="${t}">${rzI(i)}<b>${rzNum(x[i])}</b></button>`).join('')}<button data-resp="${x.id}">Responder</button>${rzMio(x.autor) ? `<button data-borra="${x.id}">Borrar</button>` : `<button data-rep="${x.id}">Reportar</button>`}</span></div></div>
      ${hijas[x.id] && n < 40 ? `<ul class="${n < 2 ? '' : 'plano'}">${hijas[x.id].map(y => una(y, n + 1)).join('')}</ul>` : ''}</li>`;
    return `${rzCarta(d.resena, true)}
      <ul class="rz-tira" id="rzTira" aria-label="Últimos votos">${tira(new Set())}</ul>
      <section class="grupo rz-resps"><h3>Respuestas <span>${d.respuestas.length || ''}</span></h3>
        ${d.respuestas.length ? `<ul>${raiz.map(x => una(x, 0)).join('')}</ul>` : '<p class="rz-carga">Nadie ha respondido todavía.</p>'}</section>
      ${rzMio(d.resena.autor) ? '<button class="enlace rojo" id="rzBorra">Borrar mi reseña</button>' : '<button class="enlace rojo" id="rzRep">Reportar esta reseña</button>'}`;
  };
  abrePanel('Reseña', () => `<div id="rzDet">${html()}</div><form class="rz-comp" id="rzComp" autocomplete="off"><div id="rzA" hidden></div>
      <input id="rzIn" maxlength="500" placeholder="Responde algo" enterkeyhint="send"><button class="enviar" aria-label="Enviar">${rzI('enviar')}</button></form>`, c => {
    const repinta = () => { if ($('rzDet')) $('rzDet').innerHTML = html(); };
    const aQuien = x => { padre = x ? x.id : null; $('rzA').hidden = !x; $('rzA').innerHTML = x ? `Respondes a <b>${esc(x.autor.nombre)}</b> <button type="button" id="rzNo">Quitar</button>` : ''; if (x) { $('rzNo').onclick = () => aQuien(null); $('rzIn').focus(); } };
    const trae = () => rzPide('ver', { id }).then(r => { if (r) { d = r; rzPone(r.resena); repinta(); } else if (!d && $('rzDet')) $('rzDet').innerHTML = '<div class="vacio"><p>No se pudo abrir esta reseña.</p></div>'; });
    rzAbierta = id; trae(); rzVivo(); rzMira();
    rzAlVivo = (r, abierta) => {
      if (!d || abierta !== id || !$('rzTira')) return;
      const x = r.resenas[0]; if (!x) return;
      if ((nresp !== null && x.respuestas !== nresp) || (x.leida && $('rzDet').querySelector('.rz-quienes').textContent !== 'Ver quién votó')) { trae(); }
      nresp = x.respuestas;
      (r.respuestas || []).forEach(y => { const z = d.respuestas.find(q => q.id === y.id), el = $('rzDet').querySelector(`[data-rid="${y.id}"]`); if (!z || !el) return;
        z.arriba = y.arriba; z.abajo = y.abajo; rzSalta(el.querySelector('.rz-si b'), y.arriba); rzSalta(el.querySelector('.rz-no b'), y.abajo); });
      const antes = new Set(ult.map(p => p.id + p.valor)), nuevos = new Set(r.ultimos.filter(p => !antes.has(p.id + p.valor)).map(p => p.id));
      if (nuevos.size || r.ultimos.length !== ult.length) { ult = r.ultimos; $('rzTira').innerHTML = tira(nuevos); }
    };
    rzAlVotar = x => { if (d && d.resena.id === x.id) { d.resena = x; repinta(); } };
    $('rzComp').onsubmit = e => { e.preventDefault(); const texto = $('rzIn').value.trim(); if (!texto) return;
      rzConNombre(async () => { const b = c.querySelector('.rz-comp .enviar'); if (b.disabled) return; b.disabled = true; const r = await rzPide('responder', { id, padre, texto }); b.disabled = false;
        if (r) { d = r; rzPone(r.resena); if ($('rzIn')) { $('rzIn').value = ''; $('rzIn').blur(); aQuien(null); } repinta(); } }); };
    c.onclick = async e => { const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
      if (s.vota) rzConNombre(async () => { const [rid, v] = s.vota.split(':'), x = d.respuestas.find(q => q.id === rid); if (!x) return;
        const n = await rzPide('votar', { que: 'respuesta', id: rid, valor: x.voto === +v ? 0 : +v }); if (n) { Object.assign(d.respuestas.find(q => q.id === rid) || {}, n); repinta(); } });
      else if (s.resp) aQuien(d.respuestas.find(x => x.id === s.resp));
      else if (s.borra) rzSeguro('¿Borrar tu respuesta?', 'También se borran las respuestas que le hicieron.', 'Borrar', async () => { if (await rzPide('borrar', { que: 'respuesta', id: s.borra })) trae(); });
      else if (s.rep) rzReporta('respuesta', s.rep, trae);
      else if (b.id === 'rzRep') rzReporta('resena', id, () => { RZ.l = (RZ.l || []).filter(x => x.id !== id); cierraPanel(); rzPinta(); });
      else if (b.id === 'rzBorra') rzSeguro('¿Borrar tu reseña?', 'Se borra con sus votos y respuestas. No se puede deshacer.', 'Borrar', async () => { if (await rzPide('borrar', { que: 'resena', id })) { RZ.l = (RZ.l || []).filter(x => x.id !== id); cierraPanel(); rzPinta(); toast('Borrada'); } });
    };
  });
}
let rzAlVotar = null;
const rzPone = r => { rzVista[r.id] = r; if (RZ.l) RZ.l = RZ.l.map(x => x.id === r.id ? r : x); };
function rzSeguro(tit, sub, si, hacer) {
  abreHoja(`<h2>${tit}</h2><p class="sub">${sub}</p><div class="pie"><button class="btn btn-claro" id="rzN">Cancelar</button><button class="btn btn-rojo" id="rzS">${si}</button></div>`, () => {
    $('rzN').onclick = cierraHoja; $('rzS').onclick = () => { cierraHoja(); hacer(); }; });
}
const rzReporta = (que, id, hecho) => rzConNombre(() => rzSeguro('¿Reportar?', 'Para insultos, spam o fotos que no van. Si varias personas lo reportan, deja de verse. Si es un bot hablando de ti, se quita enseguida.', 'Reportar', async () => { const r = await rzPide('reportar', { que, id }); if (!r) return; toast(r.quitada ? 'Listo, se quitó' : 'Gracias, quedó reportado'); if (r.quitada) hecho(); }));

async function rzVota(id, valor) {
  const r = (RZ.l || []).find(x => x.id === id) || rzVista[id]; if (!r) return;
  const x = await rzPide('votar', { id, valor: r.voto === valor ? 0 : valor }); if (!x) return;   // tocar otra vez quita el voto
  const n = Object.assign({}, r, x); rzPone(n); rzVista[id] = n;
  document.querySelectorAll(`.rz-carta[data-id="${id}"]`).forEach(c => { if (!c.closest('#rzDet')) c.outerHTML = rzCarta(n); });
  rzHtml = ''; if (rzAlVotar) rzAlVotar(n);
}
const rzVista = {};   // reseñas abiertas desde un perfil (pueden no estar en la lista)

/** repite algo cada 3 s mientras ese panel siga a la vista */
function rzCada(c, hacer) { rzAlVivo = null; const t = setInterval(async () => { if (!c.isConnected) return clearInterval(t); if (!document.hidden) hacer(); }, 3000); }

// ---------- quién votó ----------
function rzVotantes(id, valor) {
  let l = null, mas = false;
  const T = [[1, 'arriba', 'De acuerdo'], [-1, 'abajo', 'En contra'], [0, 'ojo', 'La ignoraron']];
  const html = () => `<div class="chips rz-orden">${T.map(([v, i, t]) => `<button class="chip${v === valor ? ' on' : ''}" data-v="${v}">${rzI(i)}${t}</button>`).join('')}</div>
    ${!l ? '<p class="rz-carga">Cargando…</p>' : l.length ? `<ul class="rz-gente">${l.map(p => `<li><button data-rz="perfil:${p.id}">${rzAvatar(p)}<span><b>${esc(p.nombre)}${rzBot(p)}</b>${p.bio ? `<small>${esc(p.bio)}</small>` : ''}</span></button></li>`).join('')}</ul>` : '<div class="vacio"><p>Nadie por ahora.</p></div>'}
    ${mas ? '<div class="pie"><button class="btn btn-claro" data-mas="1">Ver más</button></div>' : ''}`;
  abrePanel('Quién votó', html, c => {
    const trae = async sigue => { const v = valor, r = await rzPide('votantes', { id, valor, desde: sigue ? l.length : 0 }); if (!r || v !== valor) return;
      const ya = new Set(sigue ? l.map(p => p.id) : []); l = (sigue ? l : []).concat(r.gente.filter(p => !ya.has(p.id))); mas = r.mas; if (c.isConnected) c.innerHTML = html(); };
    if (!l) trae();
    rzCada(c, async () => { if (!l || l.length > 60 || $('panel').scrollTop > 40) return; const v = valor, r = await rzPide('votantes', { id, valor }, true);
      if (r && v === valor && l.length <= 60 && c.isConnected && r.gente.map(p => p.id).join() !== l.map(p => p.id).join()) { l = r.gente; mas = r.mas; const x = c.querySelector('.rz-orden').scrollLeft; c.innerHTML = html(); c.querySelector('.rz-orden').scrollLeft = x; } });
    c.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.v) { valor = +b.dataset.v; l = null; mas = false; c.innerHTML = html(); trae(); } else if (b.dataset.mas) { b.disabled = true; trae(true); } };
  });
}

// ---------- perfil ----------
function rzPerfil(id) {
  let d = null;
  const par = (tit, a, b, sub) => { const t = a + b; return `<div class="rz-par"><h3>${tit}</h3><div><span class="rz-si">${rzI('arriba')}<b>${rzNum(a)}</b></span><span class="rz-no">${rzI('abajo')}<b>${rzNum(b)}</b></span></div>
    <div class="rz-barra">${t ? `<i style="width:${(a / t * 100).toFixed(1)}%"></i>` : ''}</div><small>${sub}</small></div>`; };
  const html = () => {
    if (!d) return '<p class="rz-carga">Cargando…</p>';
    const p = d.perfil, r = d.recibio, up = r.bots_arriba + r.gente_arriba, ab = r.bots_abajo + r.gente_abajo, dio = d.dio.arriba + d.dio.abajo;
    const fila = (x, t) => `<li><button data-rz="perfil:${x.id}">${rzAvatar(x)}<span><b>${esc(t)}</b>${x.porque ? `<small>${x.porque.voto > 0 ? 'Le gustó' : 'No le gustó'} «${esc(x.porque.texto)}»</small>` : ''}</span><i class="rz-op ${x.op < 0 ? 'mal' : 'bien'}" aria-label="Opinión: ${x.op} de 100">${x.op > 0 ? '+' : ''}${x.op}</i></button></li>`;
    const grupo = (tit, l) => l && l.length ? `<section class="grupo"><h3>${tit}</h3><ul class="rz-gente">${l.join('')}</ul></section>` : '';
    const sentir = grupo('Su opinión de cada persona', (d.siente || []).map(x => fila(x, rzMio(x) ? rzLazo(x.lazo, 'ti') : rzLazo(x.lazo, x.nombre)))) + grupo('Con otros bots', (d.bots || []).map(x => fila(x, (x.op > 0 ? 'Se lleva bien con ' : 'Se pelea con ') + x.nombre)));
    const B = d.bandos, bandos = !B ? '' : `<div class="rz-par"><h3>${p.soyYo ? 'Qué piensan de ti los bots' : 'Qué piensan los bots'}</h3>
      <div class="rz-bandos" aria-hidden="true">${RZ_BANDO.map(([k]) => B[k] ? `<i class="${k}" style="flex:${B[k]}"></i>` : '').join('')}</div>
      <ul class="rz-leyenda">${RZ_BANDO.map(([k, t]) => `<li><i class="${k}"></i>${t}<b>${B[k]}</b></li>`).join('')}</ul>
      <small>Cambia con lo que ${p.soyYo ? 'publicas, respondes y votas' : 'publica, responde y vota'}.</small></div>` + grupo('Los que más se notan', (d.destacados || []).map(x => fila(x, x.nombre + ' · ' + rzLazo(x.lazo, p.soyYo ? 'ti' : p.nombre))));
    return `<div class="rz-cab">${rzAvatar(p, 'grande')}<h2>${esc(p.nombre)}${rzBot(p)}</h2>${p.bio ? `<p>${esc(p.bio)}</p>` : ''}
        <small>${p.bot ? 'No es una persona: opina, responde y cambia de parecer según lo que publicas' : 'En las reseñas desde el ' + new Date(p.creado).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}</small>
        ${p.soyYo ? `<button class="btn btn-claro chico" id="rzEd">${rzI('editar')} Editar</button>` : ''}</div>
      ${p.bot ? sentir : bandos}
      ${p.bot && !(up + ab) ? '' : par('Votos que recibió', up, ab, up + ab ? `De bots: ${r.bots_arriba} a favor y ${r.bots_abajo} en contra. De personas: ${r.gente_arriba} y ${r.gente_abajo}.` : 'Todavía no le han votado nada.')}
      ${par('Votos que dio', d.dio.arriba, d.dio.abajo, dio ? `Apoya el ${Math.round(d.dio.arriba / dio * 100)} % de lo que vota. Vio ${d.dio.nada} sin votar.` : 'Todavía no ha votado.')}
      ${p.bot && !(d.hizo.resenas + d.hizo.respuestas) ? '' : `<div class="cifras g-cifras"><div><b>${d.hizo.resenas}</b><small>${d.hizo.resenas === 1 ? 'reseña' : 'reseñas'}</small></div><div><b>${d.hizo.respuestas}</b><small>${d.hizo.respuestas === 1 ? 'respuesta' : 'respuestas'}</small></div></div>`}
      ${d.resenas.length ? `<section class="grupo"><h3>${p.bot ? 'Lo que ha publicado' : 'Sus reseñas'}</h3>${d.resenas.map(x => rzCarta(x)).join('')}</section>` : ''}
      ${(d.dijo || []).length ? `<section class="grupo"><h3>Lo que ha respondido</h3><ul class="rz-votadas rz-dijo">${d.dijo.map(x => `<li><button data-rz="ver:${x.resena}"><span><small>A ${x.aMi ? 'ti' : esc(x.aQuien)} · ${rzHace(x.creado)}</small>${esc(x.texto)}</span></button></li>`).join('')}</ul></section>` : ''}
      ${d.votadas.length ? `<section class="grupo"><h3>Lo último que votó</h3><ul class="rz-votadas">${d.votadas.map(v => `<li><button data-rz="ver:${v.id}"><span class="${v.valor > 0 ? 'rz-si' : 'rz-no'}">${rzI(v.valor > 0 ? 'arriba' : 'abajo')}</span><span>${esc(v.texto)}</span></button></li>`).join('')}</ul></section>` : ''}`;
  };
  abrePanel('Perfil', html, c => {
    const lista = () => { if (d && d.perfil.soyYo && $('rzEd')) $('rzEd').onclick = () => rzHojaNombre(d.perfil, trae); };
    const trae = () => rzPide('perfil', { id }).then(r => { if (!r) { if (!d && c.isConnected) c.innerHTML = '<div class="vacio"><p>No se pudo abrir este perfil.</p></div>'; return; }
      d = r; r.resenas.forEach(x => rzVista[x.id] = x); if (c.isConnected) { c.innerHTML = html(); lista(); } });
    lista(); trae();
    rzCada(c, async () => { if (!d || hojaAbierta || $('panel').scrollTop > 40) return; const r = await rzPide('perfil', { id }, true);
      if (r && c.isConnected && JSON.stringify(r) !== JSON.stringify(d)) { d = r; r.resenas.forEach(x => rzVista[x.id] = x); c.innerHTML = html(); lista(); } });
  });
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-rz]'); if (!b) return;
  const [a, x, y] = b.dataset.rz.split(':');
  if (a === 'cuenta') hojaCuenta('crear');
  else if (a === 'orden') { if (RZ.orden !== x) { RZ.orden = x; RZ.l = null; RZ.fallo = false; pintaResenas(); } }
  else if (a === 'recargar') { RZ.fallo = false; pintaResenas(); }
  else if (a === 'mas') { b.disabled = true; rzCarga(true).then(() => b.disabled = false); }
  else if (a === 'nueva') { if (RZ.l) rzConNombre(rzNueva); }
  else if (a === 'ver') rzVer(x);
  else if (a === 'votar') rzConNombre(() => rzVota(x, +y));
  else if (a === 'votantes') rzVotantes(x, +y);
  else if (a === 'perfil') rzPerfil(x);
  else if (a === 'gym') { cierraPanel(); ir('gym'); ranking(); }
  else if (a === 'elegir') rzConNombre(() => rzElige(x, +y));
  else if (a === 'foto') abrePanel('Imagen', `<img class="rz-grande" alt="Imagen de la reseña" src="${RZ_FOTO}${x}">`);
});
// al salir o cambiar de cuenta no queda nada de la anterior
const rzCuentaAntes = window.alCuenta;
window.alCuenta = r => { localStorage.removeItem('notis-vistas'); rzNotiPon(0); RZ.l = RZ.yo = null; RZ.fallo = false; rzHtml = ''; return rzCuentaAntes(r); };
