'use strict';
/* Amigos y rankings del gym. Viaja por el puente de "celulares" de la cuenta (ver servidor/api/_amigos.js),
   así funciona con la actualización, sin instalar otro APK. Solo se comparte un resumen: nombre de atleta,
   puntajes por músculo, mejores marcas (relativas a tu peso) y constancia. */

let AM = null, esperaAmigos = 0, alLlegarAmigos = null, tPublicar = 0;
try { AM = JSON.parse(localStorage.getItem('amigos-cache') || 'null'); } catch (e) { AM = null; }

// el puente de celulares devuelve aquí; si no era para amigos, sigue a lo de siempre
const alCelularesOriginal = window.alCelulares;
window.alCelulares = r => {
  if (!esperaAmigos) return alCelularesOriginal(r);
  esperaAmigos--;
  if (r.error) { if (alLlegarAmigos) toast(r.error); alLlegarAmigos = null; return; }
  if (r.amigos) { AM = r.amigos; localStorage.setItem('amigos-cache', JSON.stringify(AM)); if (typeof aplicaCambios === 'function') aplicaCambios(); }
  if (AM && AM.aviso) { toast(AM.aviso); AM.aviso = ''; }
  const f = alLlegarAmigos; alLlegarAmigos = null; if (f) f();
  if ($('hAmigos') && !pilaPanel.length) { $('hAmigos').innerHTML = tarjetaAmigos(); if (typeof refrescaRankMarcas === 'function') refrescaRankMarcas(); }
};
const conectado = () => !!cuentaDe().conectada;
function pedirAmigos(accion, luego) {
  if (!conectado()) return false;
  esperaAmigos++; alLlegarAmigos = luego || null;
  if (accion) N.cuentaConfiar('amigos:' + JSON.stringify(accion), true); else N.cuentaCelulares();
  return true;
}

// ---------- mi resumen público ----------
function misStats() {
  const P = puntajes(), l = {};
  for (const k in EST) { const m = marcaEst(k); if (m) l[k] = { v: +m.valor.toFixed(3), p: m.pts, kg: Math.round(m.kg * 10) / 10, r: m.r, e1: Math.round((m.e1 || 0) * 10) / 10 }; }
  const g = {}; for (const k in P.g) g[k] = P.g[k].pts;
  const desde = ymd(Date.now() - 29 * DIA), dias = new Set(G.ses.filter(s => ymd(s.ini) >= desde).map(s => ymd(s.ini)).filter(fueAlGym));
  const C = typeof cartasDe === 'function' ? cartasDe() : null;
  return { v: 1, t: P.total, n: P.n, g, l, d30: dias.size, rs: rachaSemanas(), sx: (G.perfil || {}).sexo || 'h',
    al: C ? Object.keys(C.pegadas) : [], rp: C ? Object.keys(C.rep).filter(id => C.rep[id] > 0) : [] };
}
function publicar(luego) { if (!G.amigos || !G.amigos.alias) return false; return pedirAmigos({ a: 'yo', alias: G.amigos.alias, stats: misStats() }, luego); }
function programaPublicar() { if (!G.amigos || !G.amigos.alias || !conectado()) return; clearTimeout(tPublicar); tPublicar = setTimeout(() => publicar(), 4000); }

// ---------- tarjeta en la pantalla principal ----------
const yo = () => ({ id: (AM && AM.yo && AM.yo.id) || 'yo', alias: (G.amigos && G.amigos.alias) || 'Tú', stats: misStats(), soyYo: true });
function todos() { return [yo()].concat(((AM && AM.amigos) || []).map(a => Object.assign({}, a, { stats: a.stats || {} }))); }
function tarjetaAmigos() {
  if (!G || !G.perfil) return '';
  if (!conectado()) return `<article class="tarjeta h-amigos"><div class="h-fila-tit"><b>${icoSvg('usuarios')} Compite con tus amigos</b></div>
    <p class="sub">Rankings por músculo y por ejercicio, duelos y quién es más constante. Necesitas tu cuenta (gratis) para que tus amigos te encuentren.</p>
    <div class="pie"><button class="btn btn-tinta" data-ha="cuenta">Crear mi cuenta</button></div></article>`;
  if (!G.amigos || !G.amigos.alias) return `<article class="tarjeta h-amigos"><div class="h-fila-tit"><b>${icoSvg('usuarios')} Compite con tus amigos</b></div>
    <p class="sub">Elige tu nombre de atleta, comparte tu código y mira quién levanta más para su peso.</p>
    <div class="pie"><button class="btn btn-tinta" data-ha="unirse">Elegir mi nombre</button></div></article>`;
  const l = todos().sort((a, b) => (b.stats.t || 0) - (a.stats.t || 0)), pos = l.findIndex(x => x.soyYo) + 1, rec = (AM && AM.recibidas || []).length;
  return `<button class="tarjeta h-amigos" data-ha="ranking"><div class="h-fila-tit"><b>${icoSvg('usuarios')} Ranking de amigos</b><span>${rec ? `<em class="h-punto">${rec}</em>` : ''}${l.length > 1 ? `Vas ${pos}° de ${l.length}` : 'Agrega amigos'} <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
    <ol class="h-podio">${l.slice(0, 3).map((a, i) => `<li class="${a.soyYo ? 'yo' : ''}"><span class="h-pos p${i + 1}">${i + 1}</span><b>${esc(a.alias)}</b>${insignia(titulo(a.stats.t || 0)[2], 'chica')}<em>${a.stats.t || 0}</em></li>`).join('')}</ol>
    ${l.length < 2 ? `<small class="h-ver">Tu código: <b>${esc((AM && AM.yo && AM.yo.codigo) || '…')}</b>. Compártelo para competir.</small>` : ''}</button>`;
}

// ---------- unirse ----------
function hojaUnirse() {
  abreHoja(`<h2>Tu nombre de atleta</h2><p class="sub">Así te verán tus amigos. Ellos ven tus puntajes, tus mejores marcas y cuántos días entrenas. Tu peso solo lo ven si tú lo compartes.</p>
    <label class="campo"><span>Nombre</span><input id="auN" maxlength="24" placeholder="Ej: Anuar" value="${esc((G.amigos && G.amigos.alias) || '')}"></label>
    <div class="pie"><button class="btn btn-tinta" id="auOk">Listo</button></div>`, () => {
    $('auOk').onclick = () => { const n = $('auN').value.replace(/[<>]/g, '').trim(); if (n.length < 2) return $('auN').focus();
      G.amigos = { alias: n }; gGuardar(); $('auOk').disabled = true; $('auOk').textContent = 'Guardando…';
      publicar(() => { cierraHoja(); pinta(); ranking(); }); };
  });
}

// ---------- ranking ----------
const CATS = [['general', 'General'], ['musculos', 'Por músculo'], ['ejercicios', 'Por ejercicio'], ['constancia', 'Constancia']];
function ranking() {
  let cat = 'general', sub = 'pecho', ej = 'banca', abs = false;
  const valor = a => { const s = a.stats || {};
    if (cat === 'general') return [s.t || 0, (s.t || 0) + ' pts'];
    if (cat === 'musculos') return [(s.g || {})[sub] || 0, ((s.g || {})[sub] || 0) + ' pts'];
    if (cat === 'constancia') return [(s.d30 || 0) * 100 + (s.rs || 0), `${s.d30 || 0} días · ${s.rs || 0} sem`];
    const m = (s.l || {})[ej]; if (!m) return [-1, '–'];
    if (EST[ej][2] === 'r') return [m.v, m.v + ' reps'];
    return abs ? [m.e1 || 0, gPeso(m.e1 || 0)] : [m.v, m.v.toFixed(2).replace('.', ',') + ' ×'];
  };
  const ejsCon = () => Object.keys(EST).filter(k => todos().some(a => (a.stats.l || {})[k]));
  const html = () => {
    const c = AM && AM.yo ? AM.yo.codigo : '…', l = todos().map(a => ({ a, v: valor(a) })).filter(x => x.v[0] >= 0).sort((x, y) => y.v[0] - x.v[0]);
    const ejs = ejsCon(); if (cat === 'ejercicios' && ejs.length && !ejs.includes(ej)) ej = ejs[0];
    return `
    <div class="h-codigo"><div><small>Tu código</small><b>${esc(c)}</b></div><button class="btn btn-claro chico" data-ra="compartir">${icoSvg('compartir')} Compartir</button></div>
    <div class="g-fila-in"><input id="raCod" maxlength="8" placeholder="Código de tu amigo" autocapitalize="characters" autocomplete="off"><button class="btn btn-tinta" data-ra="agregar">Agregar</button></div>
    ${(AM && AM.recibidas || []).map(r => `<div class="tarjeta h-sol"><p><b>${esc(r.alias)}</b> quiere competir contigo</p><div class="pie"><button class="btn btn-claro chico" data-rq="${r.id}">No</button><button class="btn btn-tinta chico" data-rok="${r.id}">Aceptar</button></div></div>`).join('')}
    <div class="chips h-cats">${CATS.map(([k, t]) => `<button class="chip${cat === k ? ' on' : ''}" data-rc="${k}">${t}</button>`).join('')}</div>
    ${cat === 'musculos' ? `<div class="chips h-subs">${GR_FUERZA.map(g => `<button class="chip${sub === g ? ' on' : ''}" data-rs="${g}">${icoG(g)} ${GRI[g][1]}</button>`).join('')}</div>` : ''}
    ${cat === 'ejercicios' ? (ejs.length ? `<div class="chips h-subs">${ejs.map(k => `<button class="chip${ej === k ? ' on' : ''}" data-re="${k}">${EST[k][0]}</button>`).join('')}</div>
      ${EST[ej][2] !== 'r' ? `<div class="chips h-subs"><button class="chip${!abs ? ' on' : ''}" data-rabs="0">Para su peso</button><button class="chip${abs ? ' on' : ''}" data-rabs="1">Kilos totales</button></div>` : ''}` : '<p class="sub">Cuando alguien anote un ejercicio base (banca, sentadilla, jalón…) aparece aquí.</p>') : ''}
    <p class="sub h-expl">${{ general: 'Promedio de los puntajes por músculo: compara fuerza para el peso de cada uno, así es justo entre alguien de 60 y alguien de 90 kg.',
      musculos: 'Puntaje de 0 a 100 de ese músculo según su mejor ejercicio y su peso.', ejercicios: abs ? 'El 1RM estimado en kilos, sin importar cuánto pesa cada uno.' : 'Cuántas veces su peso corporal levanta (1RM estimado). Lo más justo.',
      constancia: 'Días que fueron al gym en los últimos 30 días, y semanas seguidas cumpliendo su meta.' }[cat]}</p>
    <ol class="h-rank">${l.map((x, i) => `<li class="${x.a.soyYo ? 'yo' : ''}"><button data-rd="${x.a.soyYo ? '' : x.a.id}" ${x.a.soyYo ? 'disabled' : ''}><span class="h-pos p${i + 1}">${i + 1}</span>
      <span class="h-quien"><b>${esc(x.a.alias)}${x.a.soyYo ? ' (tú)' : ''}</b><small>${titulo(x.a.stats.t || 0)[1]}${x.a.act ? ' · ' + haceCuanto(new Date(x.a.act).getTime()) : ''}</small></span>
      ${insignia(titulo(x.a.stats.t || 0)[2], 'chica')}<em>${x.v[1]}</em></button></li>`).join('')}</ol>
    ${l.length < 2 ? '<div class="vacio"><p>Todavía estás solo. Comparte tu código: cuando tu amigo lo agregue y lo aceptes, aparece aquí.</p></div>' : ''}
    ${(AM && AM.enviadas || []).length ? `<p class="sub">Esperando que acepten: ${AM.enviadas.map(e => esc(e.alias)).join(', ')}.</p>` : ''}
    <button class="enlace" data-ra="nombre">Cambiar mi nombre de atleta</button>`;
  };
  abrePanel('Ranking', html, c => {
    const repinta = () => { c.innerHTML = html(); };
    publicar(repinta);   // sube lo mío y trae lo de ellos
    c.onclick = e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.rc) { cat = d.rc; repinta(); } else if (d.rs) { sub = d.rs; repinta(); } else if (d.re) { ej = d.re; repinta(); } else if (d.rabs) { abs = d.rabs === '1'; repinta(); }
      else if (d.ra === 'compartir') N.compartir(`Compite conmigo en el gym con Acuérdate. Mi código de amigo: ${AM && AM.yo ? AM.yo.codigo : ''}`);
      else if (d.ra === 'agregar') { const v = $('raCod').value.trim(); if (v.length < 4) return $('raCod').focus(); b.disabled = true; pedirAmigos({ a: 'agregar', codigo: v }, repinta); }
      else if (d.ra === 'nombre') hojaUnirse();
      else if (d.rok) pedirAmigos({ a: 'aceptar', id: d.rok }, repinta);
      else if (d.rq) pedirAmigos({ a: 'quitar', id: d.rq }, repinta);
      else if (d.rd) duelo(d.rd);
    };
  });
}

// ---------- duelo: tú contra un amigo, músculo por músculo ----------
function duelo(id) {
  const a = (AM.amigos || []).find(x => x.id === id); if (!a) return;
  const m = yo(), sa = a.stats || {}, sm = m.stats;
  let gano = 0, pierdo = 0;
  const filas = GR_FUERZA.map(g => { const x = (sm.g || {})[g] || 0, y = (sa.g || {})[g] || 0; if (x > y) gano++; else if (y > x) pierdo++;
    return `<li><em class="${x > y ? 'gana' : ''}">${x || '–'}</em><i class="izq"><b style="width:${x}%" class="${x >= y ? 'gana' : ''}"></b></i>
      <span>${icoG(g)}<small>${GRI[g][1]}</small></span><i><b style="width:${y}%" class="${y >= x ? 'gana' : ''}"></b></i><em class="${y > x ? 'gana' : ''}">${y || '–'}</em></li>`; }).join('');
  const lifts = Object.keys(EST).filter(k => (sm.l || {})[k] && (sa.l || {})[k]);
  abrePanel('Duelo', `
    <div class="h-duelo-top"><div><b>Tú</b>${insignia(titulo(sm.t)[2])}<strong>${sm.t}</strong></div><span>${icoSvg('espadas')}<small>${gano} – ${pierdo}</small></span>
      <div><b>${esc(a.alias)}</b>${insignia(titulo(sa.t || 0)[2])}<strong>${sa.t || 0}</strong></div></div>
    <p class="h-veredicto">${gano > pierdo ? `Le ganas en ${gano} de ${GR_FUERZA.length} grupos.` : pierdo > gano ? `${esc(a.alias)} te gana en ${pierdo} grupos. A entrenar.` : 'Están empatados.'}</p>
    <ul class="h-duelo">${filas}</ul>
    ${lifts.length ? `<section class="grupo"><h3>Ejercicios en común</h3><div class="tarjeta"><table class="h-tabla"><thead><tr><th></th><th>Tú</th><th>${esc(a.alias)}</th></tr></thead><tbody>
      ${lifts.map(k => { const x = sm.l[k], y = sa.l[k], r = EST[k][2] === 'r';
        const t = v => r ? v.v + ' reps' : `${gPeso(v.e1)}<small>${v.v.toFixed(2).replace('.', ',')} × peso</small>`;
        return `<tr><td>${EST[k][0]}</td><td class="${x.v > y.v ? 'gana' : ''}">${t(x)}</td><td class="${y.v > x.v ? 'gana' : ''}">${t(y)}</td></tr>`; }).join('')}</tbody></table></div></section>` : ''}
    <div class="cifras g-cifras"><div><b>${sm.d30} / ${sa.d30 || 0}</b><small>días en 30 días</small></div><div><b>${sm.rs} / ${sa.rs || 0}</b><small>semanas de racha</small></div></div>
    <div class="pie"><button class="btn btn-claro" id="duAl">${icoSvg('album')} Ver su álbum</button><button class="btn btn-tinta" id="duX">${icoSvg('cambio')} Intercambiar</button></div>
    <button class="enlace rojo" id="duQ">Quitar de mis amigos</button>`, () => {
    $('duAl').onclick = () => album(null, a);
    $('duX').onclick = () => proponer(a.id, () => toast('Oferta enviada'));
    $('duQ').onclick = () => pedirAmigos({ a: 'quitar', id }, () => { cierraPanel(); cierraPanel(); ranking(); toast('Quitado'); });
  });
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-ha]'); if (!b || b.closest('#hoja')) return;
  if (b.dataset.ha === 'cuenta') hojaCuenta('crear');
  else if (b.dataset.ha === 'unirse') hojaUnirse();
  else if (b.dataset.ha === 'ranking') ranking();
});

// ---------- simulador (solo en la computadora, para probar sin servidor) ----------
if (!window.Nativo) {
  const SIM = JSON.parse(localStorage.getItem('sim-amigos') || 'null') || { yo: null, amigos: [], recibidas: [{ id: '7', alias: 'Karina' }], enviadas: [], cambios: [] };
  const falsos = { 'BRUNO1': { id: '5', alias: 'Bruno', stats: { v: 1, t: 58, n: 6, g: { pecho: 66, espalda: 52, hombro: 47, biceps: 61, triceps: 55, pierna: 68 }, l: { banca: { v: 1.12, p: 64, kg: 72.5, r: 8, e1: 91.8 }, jalon: { v: .95, p: 57, kg: 60, r: 10, e1: 80 }, sentadilla: { v: 1.6, p: 63, kg: 100, r: 6, e1: 120 } }, d30: 14, rs: 3, al: ['pk58', 'pk44', 'op001', 'fc209331', 'db010'], rp: ['pk46', 'pk63', 'na009', 'op024'] }, act: new Date(Date.now() - 5 * 3600e3).toISOString() },
    'LUCIA2': { id: '6', alias: 'Lucía', stats: { v: 1, t: 49, n: 5, g: { pecho: 38, espalda: 47, hombro: 51, gluteo: 72, pierna: 60 }, l: { hipthrust: { v: 1.9, p: 72, kg: 95, r: 8, e1: 120 }, jalon: { v: .7, p: 50, kg: 35, r: 10, e1: 46 } }, d30: 18, rs: 6, sx: 'm' }, act: new Date(Date.now() - 26 * 3600e3).toISOString() } };
  const responde = () => setTimeout(() => { localStorage.setItem('sim-amigos', JSON.stringify(SIM)); alCelulares(Object.assign({}, simCel, { amigos: SIM.yo ? JSON.parse(JSON.stringify(SIM)) : { yo: null } })); SIM.aviso = ''; }, 250);
  const confiar = N.cuentaConfiar, celulares = N.cuentaCelulares;
  N.cuentaCelulares = () => esperaAmigos ? responde() : celulares();
  N.cuentaConfiar = (id, v) => {
    if (!String(id).startsWith('amigos:')) return confiar(id, v);
    const a = JSON.parse(id.slice(7));
    if (a.a === 'yo') { SIM.yo = SIM.yo || { codigo: 'K7QM2X', id: '1' }; SIM.yo.alias = a.alias; SIM.yo.stats = a.stats; }
    else if (a.a === 'agregar') { const f = falsos[a.codigo.toUpperCase()]; if (!f) SIM.aviso = 'No encontré a nadie con el código ' + a.codigo.toUpperCase() + '. Revísalo.';
      else if (!SIM.amigos.some(x => x.id === f.id)) { SIM.amigos.push(f); SIM.aviso = '¡Ahora tú y ' + f.alias + ' son amigos!'; } }
    else if (a.a === 'aceptar') { const r = SIM.recibidas.find(x => x.id === a.id); SIM.recibidas = SIM.recibidas.filter(x => x.id !== a.id);
      if (r) SIM.amigos.push({ id: r.id, alias: r.alias, stats: { v: 1, t: 36, n: 4, g: { pecho: 30, espalda: 41, gluteo: 55, pierna: 44 }, l: {}, d30: 9, rs: 1, sx: 'm' }, act: new Date().toISOString() }); }
    else if (a.a === 'oferta') { SIM.cambios.unshift({ id: String(Date.now()), ref: a.ref, de: SIM.yo.id, para: a.para, doy: a.doy, pido: a.pido, estado: 'ok', creado: new Date().toISOString(), alias_de: SIM.yo.alias, alias_para: (SIM.amigos.find(x => x.id === a.para) || {}).alias }); }
    else if (a.a === 'responder') { const x = SIM.cambios.find(z => z.id === a.id); if (x) x.estado = a.ok ? 'ok' : 'no'; }
    else if (a.a === 'cancelar') { const x = SIM.cambios.find(z => z.id === a.id); if (x) x.estado = 'cancel'; }
    else if (a.a === 'quitar') { SIM.amigos = SIM.amigos.filter(x => x.id !== a.id); SIM.recibidas = SIM.recibidas.filter(x => x.id !== a.id); }
    responde();
  };
}
if (typeof vista !== 'undefined' && vista === 'gym' && $('hAmigos')) $('hAmigos').innerHTML = tarjetaAmigos();
setTimeout(() => { if (G && G.amigos && G.amigos.alias && conectado()) publicar(); }, 1500);   // al abrir la app: sube lo mío y trae el ranking
