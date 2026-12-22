'use strict';
/* Ideas de Kevin para el gym. Archivo aparte: no cambia lo que ya existe; sus tarjetas van debajo del ranking de amigos
   (Mis días de entreno, Mis marcas y Ranking de marcas).
   - Gym: qué ver (en Ajustes): apagar las tarjetas del gym que no te interesan. Se guarda en G.gymOculto.
   - Mis días de entreno: días por músculo (pierna, pecho…) sin atarlos a la semana; "Hoy hice esto" lo marca en el calendario.
   - Mis marcas: por ejercicio, solo la marca (peso) y las repeticiones; sin fechas ni series. Salen solas de los entrenamientos y también se anotan a mano (G.prs, en kg).
   - Ranking de marcas: cerrada muestra el top 3 del último ejercicio en que alguien mejoró su marca; adentro, por ejercicio, gana el peso más alto y si empatan, más repeticiones.
     Toma lo anotado a mano y también las series de los entrenamientos: vale la mejor de las dos.
     Viaja con el resumen público de amigos (stats.pr), por el mismo camino que el ranking de siempre.
   - Peso entre amigos (dentro de Mi peso): cada uno decide si comparte su peso (G.pesoAmigos, apagado de fábrica). Viaja en stats.ps = [[fecha, kg], …]. */

const misPRs = () => (G && G.prs) || {};
const ganaPR = (a, b) => !b || a.kg > b.kg || (a.kg === b.kg && a.r > b.r);
/* la mejor marca de cada ejercicio: lo anotado a mano o la mejor serie de los entrenamientos, lo que sea más alto */
function mejoresPRs() {
  const out = Object.assign({}, misPRs()); let n = 0;
  for (const s of (G && G.ses) || []) for (const e of s.ej || []) {
    const j = EJI[e.id]; if (!j || j.c === 'estira' || j.c === 'cardio') continue;
    for (const x of e.s || []) { if (!x.ok || !(x.r > 0)) continue;
      const m = { kg: x.kg || 0, r: x.r, t: s.ini }, o = out[e.id];
      if (!out[e.id] && ++n > 150) break;   // el resumen público tiene un tope de tamaño
      if (ganaPR(m, o)) out[e.id] = m;
      else if (o.kg === m.kg && o.r === m.r && !(o.t <= m.t)) out[e.id] = m; }   // repetir la misma marca no cuenta como nueva
  }
  return out;
}
const nombreEj = id => (EJI[id] && EJI[id].n) || id;
const textoPR = p => p.kg > 0 ? `${gPeso(p.kg)} × ${p.r}` : `${p.r} reps sin peso`;
const FLECHA = '<svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

// mis marcas van en el resumen que ven mis amigos
const misStatsBase = misStats;
misStats = () => { const s = misStatsBase(), p = mejoresPRs(), pr = {};
  for (const id in p) pr[id] = { kg: Math.round(p[id].kg * 10) / 10, r: p[id].r, t: p[id].t || 0 };
  if (Object.keys(pr).length) s.pr = pr;
  if (G.pesoAmigos) s.ps = pesoPublico();
  return s; };

// si cambió una marca o el peso compartido (al terminar un entrenamiento, anotar, borrar…), se publica
let ultimoPub = null;
function publicaSiCambio() {
  const x = JSON.stringify([mejoresPRs(), G.pesoAmigos ? pesoPublico() : null]);
  if (x !== ultimoPub) programaPublicar();   // la primera vez también: trae lo último de los amigos
  ultimoPub = x;
}

// mis tarjetas van justo debajo del ranking de amigos
const pintaGymBase = pintaGym;
pintaGym = function () {
  pintaGymBase();
  const a = $('hAmigos'); if (!a || !G || !G.perfil) return;
  a.insertAdjacentHTML('afterend', `<div id="hKevin">${tarjetaDiasK()}${tarjetaMarcas()}${tarjetaRankMarcas()}</div>`);
  aplicaOcultos();
  publicaSiCambio();
};

// ---------- gym: qué ver (Ajustes) ----------
const PARTES_GYM = [
  ['hoy', 'Mi día (registro de hoy)', '#vGym > .h-hoy'], ['regalo', 'Regalo de cartas', '#vGym > .k-regalo'], ['pase', 'Pase de cartas', '#vGym > .pz-card'],
  ['semana', 'Mi semana', '#vGym > .h-semana'], ['comida', 'Alimentación', '#vGym > .c-comida'], ['objetivo', 'Mi objetivo', '#vGym > .c-obj'],
  ['meta', 'Meta de peso', '#vGym > .h-meta'], ['peso', 'Mi peso', '#vGym > .c-peso'], ['musculos', 'Mis músculos', '#vGym > .h-mus'],
  ['amigos', 'Ranking de amigos', '#hAmigos'], ['album', 'Mi álbum', '#vGym > .k-card'], ['plan', 'Mi rutina', '#vGym > .h-plan-card'],
  ['pasos', 'Pasos', '#gPasosCard'], ['menu', 'Menú (ejercicios, progreso, calculadoras…)', '#vGym > .g-menu'],
  ['diasK', 'Mis días de entreno', '#hKevin > .h-diask'], ['marcas', 'Mis marcas', '#hKevin > .h-marcas'], ['rankMarcas', 'Ranking de marcas', '#hKevin > .h-rank-marcas'],
];
const ocultos = () => (G && G.gymOculto) || [];
function aplicaOcultos() {
  const o = ocultos();
  PARTES_GYM.forEach(([k, , sel]) => document.querySelectorAll(sel).forEach(el => { el.style.display = o.includes(k) ? 'none' : ''; }));
}
const pintaAjustesBase = pintaAjustes;
pintaAjustes = function () {
  pintaAjustesBase();
  if (!G) gLeer();
  if (!G.perfil) return;
  const o = ocultos();
  $('vAjustes').insertAdjacentHTML('beforeend', `<div class="tarjeta aj-gym"><div class="h-fila-tit"><b>Gym: qué ver</b></div>
    <p class="texto-tenue">Apaga lo que no te interesa y deja de salir en el gym. Lo puedes volver a prender cuando quieras.</p>
    ${PARTES_GYM.map(([k, t]) => `<div class="interruptor"><div><b>${t}</b></div><button class="sw" role="switch" aria-checked="${!o.includes(k)}" data-gv="${k}"></button></div>`).join('')}</div>`);
};

// ---------- mis días de entreno (sin días de la semana) ----------
const diasK = () => (G.diasK = G.diasK || []);
const ultimaVez = id => Math.max(0, ...G.ses.filter(s => (s.diasK || []).includes(id)).map(s => s.ini));
const haceCuantoDia = t => { if (!t) return 'todavía no'; const d = Math.round((new Date(hoyF() + 'T12:00') - new Date(ymd(t) + 'T12:00')) / DIA);
  return d === 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`; };
function tarjetaDiasK() {
  const l = diasK();
  if (!l.length) return `<article class="tarjeta h-diask"><div class="h-fila-tit"><b>${icoSvg('calendario')} Mis días de entreno</b></div>
    <p class="sub">Arma tus días (pierna, pecho, espalda…) sin atarlos a la semana. Cuando vayas, marcas cuál hiciste y listo.</p>
    <div class="pie"><button class="btn btn-tinta" data-dk="+">Crear mis días</button></div></article>`;
  const toca = l.slice().sort((a, b) => ultimaVez(a.id) - ultimaVez(b.id))[0];
  return `<article class="tarjeta h-diask"><div class="h-fila-tit"><b>${icoSvg('calendario')} Mis días de entreno</b></div>
    <ul class="dk-lista">${l.map(d => { const u = ultimaVez(d.id), hoy = u && ymd(u) === hoyF();
      return `<li class="${d === toca && !hoy ? 'toca' : ''}"><button class="dk-nom" data-dk="${esc(d.id)}"><b>${esc(d.nom)}</b><small>${d === toca && !hoy ? 'Te toca · ' : ''}${haceCuantoDia(u)}</small></button>
        <button class="btn ${hoy ? 'btn-claro' : 'btn-tinta'} dk-hice" data-dkh="${esc(d.id)}">${hoy ? 'Hecho hoy' : 'Hoy hice esto'}</button></li>`; }).join('')}</ul>
    <div class="pie"><button class="btn btn-claro" data-dk="+">Agregar un día</button></div></article>`;
}
function hojaDiaK(id) {
  const d = diasK().find(x => x.id === id); let sel = d ? d.gr.slice() : [];
  abreHoja(`<h2>${d ? 'Editar día' : 'Nuevo día de entreno'}</h2><p class="sub">Ponle nombre y elige los músculos. No va atado a ningún día de la semana.</p>
    <label class="campo"><span>Nombre</span><input id="dkN" maxlength="30" placeholder="Ej: Día de pierna" value="${d ? esc(d.nom) : ''}"></label>
    <div class="chips grandes" id="dkG">${GR.map(g => `<button class="chip${sel.includes(g[0]) ? ' on' : ''}" data-gr="${g[0]}">${icoG(g[0])} ${g[1]}</button>`).join('')}</div>
    <p class="c-error" id="dkErr" role="alert"></p>
    <div class="pie">${d ? '<button class="btn btn-claro" id="dkBorrar">Borrar</button>' : ''}<button class="btn btn-tinta" id="dkOk">Guardar</button></div>`, () => {
    $('dkG').onclick = ev => { const b = ev.target.closest('[data-gr]'); if (!b) return; const g = b.dataset.gr;
      sel = sel.includes(g) ? sel.filter(z => z !== g) : sel.concat(g); b.classList.toggle('on');
      if (!$('dkN').value.trim() && sel.length === 1) $('dkN').placeholder = 'Día de ' + GRI[g][1].toLowerCase(); };
    $('dkOk').onclick = () => {
      const nom = $('dkN').value.replace(/[<>]/g, '').trim() || (sel.length === 1 ? 'Día de ' + GRI[sel[0]][1].toLowerCase() : '');
      if (!nom) return $('dkErr').textContent = 'Ponle un nombre.';
      if (!sel.length) return $('dkErr').textContent = 'Elige al menos un músculo.';
      if (d) Object.assign(d, { nom, gr: sel }); else diasK().push({ id: gUid(), nom, gr: sel });
      gGuardar(); cierraHoja(); pinta();
    };
    if ($('dkBorrar')) $('dkBorrar').onclick = () => { G.diasK = diasK().filter(x => x !== d); gGuardar(); cierraHoja(); pinta(); };
    if (!d) setTimeout(() => $('dkN').focus(), 50);
  });
}
/* "Hoy hice esto": marca los músculos de ese día en el registro de hoy (sale en el calendario y en Mi semana) */
function hiceDiaK(id) {
  const d = diasK().find(x => x.id === id); if (!d) return;
  const f = hoyF(), x = diaLibre(f, true);
  x.diasK = x.diasK || [];
  if (x.diasK.includes(id)) {   // tocarlo otra vez lo deshace
    x.diasK = x.diasK.filter(z => z !== id);
    const quedan = new Set(diasK().filter(z => x.diasK.includes(z.id)).flatMap(z => z.gr));
    x.mus = (x.mus || []).filter(g => quedan.has(g) || !d.gr.includes(g));
    cierraDia(x); gGuardar(); pinta(); return toast('Desmarcado');
  }
  x.diasK.push(id); x.mus = [...new Set((x.mus || []).concat(d.gr))];
  cierraDia(x); gGuardar();
  if (typeof premioUnaVez === 'function') premioUnaVez('dia-' + f, 20, 'gSes');
  pinta(); toast(d.nom + ': listo por hoy');
}

// ---------- mis marcas ----------
const MARCAS_VISTA = 8; let todasMarcas = false;   // cerrada: solo las más recientes
function tarjetaMarcas() {
  const p = mejoresPRs(), total = Object.keys(p).length;
  let ids = Object.keys(p).sort((x, y) => (p[y].t || 0) - (p[x].t || 0));
  if (!todasMarcas) ids = ids.slice(0, MARCAS_VISTA);
  ids.sort((x, y) => nombreEj(x).localeCompare(nombreEj(y)));
  return `<article class="tarjeta h-marcas"><div class="h-fila-tit"><b>${icoSvg('trofeo')} Mis marcas</b></div>
    ${ids.length ? `<ul class="m-lista">${ids.map(id => `<li><button data-mk="${esc(id)}"><span>${esc(nombreEj(id))}</span><em>${textoPR(p[id])}</em></button></li>`).join('')}</ul>`
      : '<p class="sub">Registra un entrenamiento y tus mejores marcas salen aquí solas. También puedes anotarlas a mano.</p>'}
    <div class="pie">${total > MARCAS_VISTA ? `<button class="btn btn-claro" data-mk="todas">${todasMarcas ? 'Ver menos' : `Ver todas (${total})`}</button>` : ''}<button class="btn btn-tinta" data-mk="+">Anotar marca</button></div></article>`;
}
function hojaMarca(id) {
  const p = mejoresPRs()[id], aMano = !!misPRs()[id];
  abreHoja(`<h2>${esc(nombreEj(id))}</h2><p class="sub">Tu mejor marca: el peso y las repeticiones que hiciste. Sin peso extra (como dominadas), deja el peso en 0. Si en un entrenamiento haces más, se actualiza sola.</p>
    <label class="campo"><span>Peso extra (${gU()}, opcional)</span><input id="mkKg" type="number" inputmode="decimal" min="0" step="any" placeholder="0" value="${p && p.kg > 0 ? gNum(aU(p.kg)) : ''}"></label>
    <label class="campo"><span>Repeticiones</span><input id="mkR" type="number" inputmode="numeric" min="1" step="1" value="${p ? p.r : ''}"></label>
    <p class="c-error" id="mkErr" role="alert"></p>
    <div class="pie">${aMano ? '<button class="btn btn-claro" id="mkBorrar">Borrar</button>' : ''}<button class="btn btn-tinta" id="mkOk">Guardar</button></div>`, () => {
    $('mkOk').onclick = () => {
      const v = String($('mkKg').value).trim().replace(',', '.'), kg = v ? deU(parseFloat(v)) : 0, r = parseInt($('mkR').value, 10);
      if (!(kg >= 0)) return $('mkErr').textContent = 'El peso no es válido.';
      if (!(r > 0)) return $('mkErr').textContent = 'Escribe las repeticiones.';
      G.prs = Object.assign({}, G.prs, { [id]: { kg, r, t: p && p.kg === kg && p.r === r ? p.t || 0 : Date.now() } }); guardaMarcas(); cierraHoja();
      const m = mejoresPRs()[id]; toast(ganaPR(m, { kg, r }) ? `Tu mejor marca sigue siendo ${textoPR(m)}, de un entrenamiento` : 'Marca guardada');
    };
    if ($('mkBorrar')) $('mkBorrar').onclick = () => { delete G.prs[id]; guardaMarcas(); cierraHoja(); };
    setTimeout(() => $('mkKg').focus(), 50);
  });
}
function guardaMarcas() { gGuardar(); if (typeof programaPublicar === 'function') programaPublicar(); pinta(); }

// ---------- ranking de marcas ----------
const genteMarcas = () => todos().map(a => Object.assign({}, a, { pr: (a.stats && a.stats.pr) || {} }));
const topMarcas = (g, id) => g.filter(a => a.pr[id]).sort((a, b) => (b.pr[id].kg - a.pr[id].kg) || (b.pr[id].r - a.pr[id].r));
const podioMarcas = (l, id) => `<ol class="h-podio m-rank">${l.map((a, i) => `<li class="${a.soyYo ? 'yo' : ''}"><span class="h-pos p${i + 1}">${i + 1}</span><b>${esc(a.alias)}</b><em>${textoPR(a.pr[id])}</em></li>`).join('')}</ol>`;
/* la última marca que alguien mejoró: { id, t, a }. Las viejas no traen fecha: entonces, el ejercicio con más gente */
function ultimaMarca(g) {
  let u = null;
  for (const a of g) for (const id in a.pr) { const t = +a.pr[id].t || 0, n = t ? 0 : g.filter(z => z.pr[id]).length;
    if (!u || t > u.t || (t === u.t && n > u.n)) u = { id, t, n, a }; }
  return u;
}
function tarjetaRankMarcas() {
  const g = genteMarcas(), u = ultimaMarca(g);
  return `<button class="tarjeta h-rank-marcas" data-mk="ranking"><div class="h-fila-tit"><b>${icoSvg('usuarios')} Ranking de marcas</b><span>Ver ${FLECHA}</span></div>
    ${u ? `<p class="m-ult"><b>${esc(nombreEj(u.id))}</b>${u.t ? `<small>${u.a.soyYo ? 'Tu marca' : 'Marca de ' + esc(u.a.alias)} · ${haceCuantoDia(u.t)}</small>` : ''}</p>${podioMarcas(topMarcas(g, u.id).slice(0, 3), u.id)}`
      : '<p class="sub">Registra un entrenamiento y aquí sale el top de la última marca.</p>'}</button>`;
}
// llegó algo de los amigos: la tarjeta se pone al día
function refrescaRankMarcas() { const el = document.querySelector('#hKevin > .h-rank-marcas'); if (el) { el.outerHTML = tarjetaRankMarcas(); aplicaOcultos(); } }
function rankingMarcas() {
  if (!conectado() || !G.amigos || !G.amigos.alias) return toast('Primero únete al ranking de amigos (la tarjeta de arriba).');
  const u = ultimaMarca(genteMarcas()), abiertos = new Set(u ? [u.id] : []); let q = '';
  // lista vertical con buscador: al tocar un ejercicio se abre su ranking ahí mismo. Arriba, la última marca; el resto, por nombre
  const lista = () => {
    const g = genteMarcas(), todas = [...new Set(g.flatMap(a => Object.keys(a.pr)))];
    if (!todas.length) return '<li class="sub">Todavía no hay marcas. Registra un entrenamiento o anota la tuya en "Mis marcas".</li>';
    const palabras = gSin(q.trim()).split(/\s+/).filter(Boolean), texto = id => gSin(nombreEj(id)) + ' ' + ((EJI[id] && EJI[id].b) || '');
    const ids = todas.filter(id => palabras.every(w => texto(id).includes(w)))
      .sort((x, y) => (u ? (y === u.id) - (x === u.id) : 0) || nombreEj(x).localeCompare(nombreEj(y)));
    if (!ids.length) return `<li class="sub">Nadie tiene marca en "${esc(q.trim())}" todavía.</li>`;
    return ids.map(id => { const l = topMarcas(g, id), ab = abiertos.has(id);
      return `<li class="${ab ? 'abierto' : ''}"><button data-mej="${esc(id)}" aria-expanded="${ab}">${EJI[id] ? gFoto(id, 'g-mini') : ''}<span><b>${esc(nombreEj(id))}</b><small>1.º ${esc(l[0].alias)} · ${textoPR(l[0].pr[id])}</small></span>${FLECHA}</button>
        ${ab ? podioMarcas(l, id) : ''}</li>`; }).join('');
  };
  const html = () => `<div class="g-buscar"><input id="mejQ" value="${esc(q)}" placeholder="Buscar ejercicio o músculo…" autocomplete="off" enterkeyhint="search" aria-label="Buscar ejercicio"></div>
      <p class="sub">Toca un ejercicio para ver su ranking. Gana el peso más alto; si empatan, más repeticiones.</p>
      <ul class="g-lista m-ejs" id="mejL">${lista()}</ul>`;
  const pintaLista = () => { if ($('mejL')) $('mejL').innerHTML = lista(); };
  abrePanel('Ranking de marcas', html, () => {
    $('mejQ').oninput = e => { q = e.target.value; pintaLista(); };
    $('mejL').onclick = e => { const b = e.target.closest('[data-mej]'); if (!b) return; const id = b.dataset.mej;
      if (!abiertos.delete(id)) abiertos.add(id); pintaLista(); };
  });
  pedirAmigos(null, pintaLista);
}

// ---------- peso entre amigos ----------
const ordenPeso = l => l.slice().sort((a, b) => a[0] < b[0] ? -1 : 1);
/* lo que ven mis amigos: los últimos 6 meses, hasta 60 pesajes */
function pesoPublico() {
  const desde = ymd(Date.now() - 180 * DIA);
  return ordenPeso(G.peso).filter(z => z[0] >= desde).slice(-60).map(([f, kg]) => [f, Math.round(kg * 10) / 10]);
}
// lo que llega de otros se revisa antes de mostrarlo
const pesosDe = a => ordenPeso((Array.isArray(a.stats.ps) ? a.stats.ps : []).filter(z => Array.isArray(z) && /^\d{4}-\d\d-\d\d$/.test(z[0]) && z[1] > 0).map(z => [z[0], +z[1]]));
/* va dentro de "Mi peso" (gym-comida.js), debajo de tu gráfica */
function pesoAmigosHtml() {
  if (!conectado() || !G.amigos || !G.amigos.alias) return '<section class="grupo"><h3>Mis amigos</h3><p class="sub">Únete al "Ranking de amigos" para compartir tu peso y ver el progreso de ellos.</p></section>';
  const cambio = (t, v) => `<div><small>${t}</small><b>${v == null ? '—' : (v > 0 ? '+' : '') + coma(aU(v).toFixed(1)) + ' ' + gU()}</b></div>`;
  const ficha = a => {
    const l = pesosDe(a), u = l[l.length - 1], pri = l[0], f30 = ymd(Date.now() - 30 * DIA), x = l.filter(z => z[0] <= f30).pop();
    return `<h4 class="pa-nom">${esc(a.alias)}</h4>${u ? `<div class="c-cambios tres"><div><small>${fechaCorta(u[0])}</small><b>${gPeso(u[1])}</b></div>${cambio('30 días', x && x !== u ? u[1] - x[1] : null)}${cambio(pri === u ? 'Desde el inicio' : 'Desde ' + fechaCorta(pri[0]), pri !== u ? u[1] - pri[1] : null)}</div>
      ${grafica(l.map(([f, kg]) => [new Date(f + 'T12:00').getTime(), kg]), { etiqueta: 'Peso' })}` : '<p class="sub">Todavía no hay pesajes.</p>'}`;
  };
  const otros = todos().filter(a => !a.soyYo), ven = otros.filter(a => Array.isArray(a.stats.ps)), no = otros.filter(a => !Array.isArray(a.stats.ps));
  return `<section class="grupo"><h3>Mis amigos</h3>
    <div class="tarjeta"><div class="interruptor"><div><b>Compartir mi peso</b><small>Tus amigos ven tus pesajes de los últimos 6 meses. Si lo apagas, dejan de verlos.</small></div><button class="sw" role="switch" aria-label="Compartir mi peso" aria-checked="${!!G.pesoAmigos}" data-pa="sw"></button></div></div>
    ${ven.map(ficha).join('')}
    ${!otros.length ? '<p class="sub">Todavía no tienes amigos agregados. Agrégalos en "Ranking de amigos".</p>' : no.length ? `<p class="sub">No comparten su peso: ${no.map(a => esc(a.alias)).join(', ')}.</p>` : ''}</section>`;
}
// solo repinta su parte, para no borrar el peso que estés escribiendo
const pintaPesoAmigos = () => { const el = $('pesoAmigos'); if (el) el.innerHTML = pesoAmigosHtml(); };
const fechaCorta = f => new Date(f + 'T12:00').toLocaleDateString('es', { day: 'numeric', month: 'short' });

document.addEventListener('click', e => {
  const v = e.target.closest('[data-gv]');
  if (v) { const k = v.dataset.gv, o = ocultos(), ver = o.includes(k);
    G.gymOculto = ver ? o.filter(x => x !== k) : o.concat(k); gGuardar(); v.setAttribute('aria-checked', ver); return; }
  const h = e.target.closest('[data-dkh]'); if (h) return hiceDiaK(h.dataset.dkh);
  const d = e.target.closest('[data-dk]'); if (d) return hojaDiaK(d.dataset.dk === '+' ? null : d.dataset.dk);
  if (e.target.closest('[data-pa="sw"]')) { G.pesoAmigos = !G.pesoAmigos; gGuardar(); pintaPesoAmigos(); publicar(pintaPesoAmigos); return; }
  const b = e.target.closest('[data-mk]'); if (!b) return;
  const k = b.dataset.mk;
  if (k === '+') { const elegir = id => { pilaPanel.length = 0; muestraPanel(); hojaMarca(id); }; elegir.texto = 'Anotar mi marca aquí'; biblioteca(elegir, 'Elige el ejercicio'); }
  else if (k === 'todas') { todasMarcas = !todasMarcas; const el = document.querySelector('#hKevin > .h-marcas'); if (el) { el.outerHTML = tarjetaMarcas(); aplicaOcultos(); } }
  else if (k === 'ranking') rankingMarcas();
  else hojaMarca(k);
});

if (typeof vista !== 'undefined' && vista === 'gym') pinta();
