'use strict';
/* Mis marcas (PR) y ranking de marcas con amigos. Archivo aparte: no cambia lo que ya existe del gym.
   - Mis marcas: por ejercicio, solo la marca (peso) y las repeticiones; sin fechas ni series. Se guarda en G.prs (kg).
   - Ranking de marcas: cerrada no muestra nada; adentro, por ejercicio, gana el peso más alto y si empatan, más repeticiones.
     Viaja con el resumen público de amigos (stats.pr), por el mismo camino que el ranking de siempre. */

const misPRs = () => (G && G.prs) || {};
const nombreEj = id => (EJI[id] && EJI[id].n) || id;
const textoPR = p => `${gPeso(p.kg)} × ${p.r}`;
const FLECHA = '<svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

// mis marcas van en el resumen que ven mis amigos
const misStatsBase = misStats;
misStats = () => { const s = misStatsBase(), p = misPRs(), pr = {};
  for (const id in p) pr[id] = { kg: Math.round(p[id].kg * 10) / 10, r: p[id].r };
  if (Object.keys(pr).length) s.pr = pr;
  return s; };

// mis tarjetas van justo debajo del ranking de amigos
const pintaGymBase = pintaGym;
pintaGym = function () {
  pintaGymBase();
  const a = $('hAmigos'); if (!a || !G || !G.perfil) return;
  a.insertAdjacentHTML('afterend', `<div id="hMarcas">${tarjetaMarcas()}${tarjetaRankMarcas()}</div>`);
};

// ---------- mis marcas ----------
function tarjetaMarcas() {
  const p = misPRs(), ids = Object.keys(p).sort((x, y) => nombreEj(x).localeCompare(nombreEj(y)));
  return `<article class="tarjeta h-marcas"><div class="h-fila-tit"><b>${icoSvg('trofeo')} Mis marcas</b></div>
    ${ids.length ? `<ul class="m-lista">${ids.map(id => `<li><button data-mk="${esc(id)}"><span>${esc(nombreEj(id))}</span><em>${textoPR(p[id])}</em></button></li>`).join('')}</ul>`
      : '<p class="sub">Anota tu mejor marca de cada ejercicio: solo el peso y las repeticiones.</p>'}
    <div class="pie"><button class="btn btn-tinta" data-mk="+">Anotar marca</button></div></article>`;
}
function hojaMarca(id) {
  const p = misPRs()[id];
  abreHoja(`<h2>${esc(nombreEj(id))}</h2><p class="sub">Tu mejor marca: el peso y las repeticiones que hiciste.</p>
    <label class="campo"><span>Peso (${gU()})</span><input id="mkKg" type="number" inputmode="decimal" min="0" step="any" value="${p ? gNum(aU(p.kg)) : ''}"></label>
    <label class="campo"><span>Repeticiones</span><input id="mkR" type="number" inputmode="numeric" min="1" step="1" value="${p ? p.r : ''}"></label>
    <p class="c-error" id="mkErr" role="alert"></p>
    <div class="pie">${p ? '<button class="btn btn-claro" id="mkBorrar">Borrar</button>' : ''}<button class="btn btn-tinta" id="mkOk">Guardar</button></div>`, () => {
    $('mkOk').onclick = () => {
      const kg = deU(parseFloat(String($('mkKg').value).replace(',', '.'))), r = parseInt($('mkR').value, 10);
      if (!(kg > 0)) return $('mkErr').textContent = 'Escribe el peso.';
      if (!(r > 0)) return $('mkErr').textContent = 'Escribe las repeticiones.';
      G.prs = Object.assign({}, G.prs, { [id]: { kg, r } }); guardaMarcas(); cierraHoja(); toast('Marca guardada');
    };
    if ($('mkBorrar')) $('mkBorrar').onclick = () => { delete G.prs[id]; guardaMarcas(); cierraHoja(); };
    setTimeout(() => $('mkKg').focus(), 50);
  });
}
function guardaMarcas() { gGuardar(); if (typeof programaPublicar === 'function') programaPublicar(); pinta(); }

// ---------- ranking de marcas ----------
function tarjetaRankMarcas() {
  return `<button class="tarjeta h-rank-marcas" data-mk="ranking"><div class="h-fila-tit"><b>${icoSvg('usuarios')} Ranking de marcas</b><span>Ver ${FLECHA}</span></div></button>`;
}
function rankingMarcas() {
  if (!conectado() || !G.amigos || !G.amigos.alias) return toast('Primero únete al ranking de amigos (la tarjeta de arriba).');
  let ej = null;
  const gente = () => todos().map(a => Object.assign({}, a, { pr: (a.stats && a.stats.pr) || {} }));
  const html = () => {
    const g = gente(), ids = [...new Set(g.flatMap(a => Object.keys(a.pr)))].sort((x, y) => nombreEj(x).localeCompare(nombreEj(y)));
    if (!ids.length) return '<p class="sub">Todavía nadie anotó marcas. Anota la tuya en "Mis marcas".</p>';
    if (!ids.includes(ej)) ej = ids.find(id => misPRs()[id]) || ids[0];
    const l = g.filter(a => a.pr[ej]).sort((a, b) => (b.pr[ej].kg - a.pr[ej].kg) || (b.pr[ej].r - a.pr[ej].r));
    return `<div class="chips g-filtros m-ejs">${ids.map(id => `<button class="chip${id === ej ? ' on' : ''}" data-mej="${esc(id)}">${esc(nombreEj(id))}</button>`).join('')}</div>
      <p class="sub">Gana el peso más alto; si empatan, quien hizo más repeticiones.</p>
      <ol class="h-podio m-rank">${l.map((a, i) => `<li class="${a.soyYo ? 'yo' : ''}"><span class="h-pos p${i + 1}">${i + 1}</span><b>${esc(a.alias)}</b><em>${textoPR(a.pr[ej])}</em></li>`).join('')}</ol>`;
  };
  const alAbrir = c => { c.onclick = e => { const b = e.target.closest('[data-mej]'); if (!b) return; ej = b.dataset.mej; c.innerHTML = html(); }; };
  abrePanel('Ranking de marcas', html, alAbrir);
  pedirAmigos(null, () => { const c = $('pCuerpo'); if (c && pilaPanel.length && pilaPanel[pilaPanel.length - 1].titulo === 'Ranking de marcas') c.innerHTML = html(); });
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-mk]'); if (!b) return;
  const k = b.dataset.mk;
  if (k === '+') { const elegir = id => { pilaPanel.length = 0; muestraPanel(); hojaMarca(id); }; elegir.texto = 'Anotar mi marca aquí'; biblioteca(elegir, 'Elige el ejercicio'); }
  else if (k === 'ranking') rankingMarcas();
  else hojaMarca(k);
});

if (typeof vista !== 'undefined' && vista === 'gym') pinta();
