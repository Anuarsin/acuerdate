'use strict';
/* Álbum de cartas: sobres que ganas cumpliendo metas, cartas oficiales (imágenes enlazadas, ver gym/cartas.js),
   las pegas tú en el álbum, ves el de tus amigos e intercambias repetidas. Viaja por el mismo puente que el ranking. */

const CI = {}; CARTAS.forEach(col => col.c.forEach((x, i) => { CI[x[0]] = { id: x[0], n: x[1], img: x[2], big: x[3], r: x[4], col: col.id, num: i + 1 }; }));
const COLI = {}; CARTAS.forEach(c => { COLI[c.id] = c; });
const RAREZA = ['', 'Común', 'Rara', 'Épica', 'Legendaria'];
const PROB = [[1, 62], [2, 27], [3, 9], [4, 2]];    // % de cada rareza en las cartas 1 a 6
const PROB7 = [[2, 68], [3, 24], [4, 8]];            // la 7.ª siempre es la mejor del sobre: mínimo rara
const POR_SOBRE = 7, POR_PAG = 12;

function cartasDe() {
  G.cartas = Object.assign({ sobres: 0, nuevas: [], pegadas: {}, rep: {}, esc: {}, aplic: {}, dados: {}, abiertos: 0 }, G.cartas || {});
  return G.cartas;
}
const tengo = id => { const C = cartasDe(); return !!C.pegadas[id] || C.nuevas.includes(id); };
const nPegadas = col => COLI[col].c.filter(x => cartasDe().pegadas[x[0]]).length;
const totalPegadas = () => Object.keys(cartasDe().pegadas).length;
const TOTAL_CARTAS = Object.keys(CI).length;

/* ---------- premios: dan sobres ---------- */
function darSobres(clave, n, motivo) {
  const C = cartasDe(); if (C.dados[clave]) return 0;
  C.dados[clave] = Date.now(); C.sobres += n; gGuardar();
  if (motivo) setTimeout(() => toast(`${motivo}: +${n} ${n === 1 ? 'sobre' : 'sobres'} de cartas`), 300);
  return n;
}
/* meta de la semana cumplida: 1 sobre por semana */
function revisaPremioSemana() {
  const ini = inicioSemana(), meta = G.metas.semana || 3;
  const dias = [...Array(7)].filter((_, i) => fueAlGym(ymd(ini + i * DIA + 3600e3))).length;
  if (dias >= meta) darSobres('sem-' + ymd(ini), 1, 'Cumpliste tu semana');
}

/* ---------- abrir un sobre ---------- */
function sacarCarta(col, tabla, ya) {   // ya: las que ya salieron en este sobre (no se repiten dentro del mismo sobre)
  let t = Math.random() * 100, r = 1;
  for (const [k, p] of (tabla || PROB)) { if (t < p) { r = k; break; } t -= p; }
  const libres = COLI[col].c.filter(x => !(ya && ya.includes(x[0])));
  let pool = libres.filter(x => x[4] === r);
  for (let d = 1; !pool.length && d < 4; d++) pool = libres.filter(x => x[4] === r - d || x[4] === r + d);   // si se acabó esa rareza, la más cercana
  if (!pool.length) pool = libres.length ? libres : COLI[col].c;
  return pool[Math.floor(Math.random() * pool.length)][0];
}
function hojaSobres() {
  const C = cartasDe();
  if (!C.sobres) return abreHoja(`<h2>No tienes sobres</h2><p class="sub">Gana sobres cumpliendo tus metas de cada ejercicio y tu meta de días por semana.</p><div class="pie"><button class="btn btn-tinta" id="sbOk">Entendido</button></div>`, () => { $('sbOk').onclick = cierraHoja; });
  abreHoja(`<h2>Abrir sobre</h2><p class="sub">Tienes ${C.sobres} ${C.sobres === 1 ? 'sobre' : 'sobres'}. Cada uno trae 7 cartas y la última siempre es la mejor. Elige la colección:</p>
    <div class="k-elegir">${CARTAS.map(c => `<button data-kcol="${c.id}" class="k-sobre-mini k-${c.id}"><b>${c.n}</b><small>${nPegadas(c.id)}/${c.c.length}</small></button>`).join('')}</div>`, h => {
    h.onclick = e => { const b = e.target.closest('[data-kcol]'); if (b) { cierraHoja(); abrirSobre(b.dataset.kcol); } };
  });
}
function abrirSobre(col) {
  const C = cartasDe(); if (C.sobres < 1) return;
  C.sobres--; C.abiertos++;
  // 7 cartas distintas en el sobre (pueden repetirse con las que ya tienes); la 7.ª es la de mayor rareza
  const ids = [];
  for (let i = 0; i < POR_SOBRE; i++) ids.push(sacarCarta(col, i === POR_SOBRE - 1 ? PROB7 : PROB, ids));
  ids.sort((a, b) => CI[a].r - CI[b].r);
  const res = ids.map(id => { const nueva = !tengo(id); if (nueva) C.nuevas.push(id); else C.rep[id] = (C.rep[id] || 0) + 1; return { id, nueva }; });
  gGuardar();
  let i = -1;
  const el = document.createElement('div'); el.className = 'k-apertura'; el.innerHTML = `
    <div class="k-sobre k-${col}" id="kSobre"><span>${icoSvg('sobre')}</span><b>${COLI[col].n}</b><small>${COLI[col].s}</small><em>Toca para abrir</em></div>
    <div class="k-mesa" id="kMesa" hidden></div><p class="k-info" id="kInfo"></p>
    <button class="btn btn-tinta k-sig" id="kSig" hidden>Siguiente</button>`;
  document.body.appendChild(el);
  const sig = () => {
    i++;
    if (i >= res.length) {
      $('kMesa').innerHTML = res.map(x => `<div class="k-mini r${CI[x.id].r}"><img src="${CI[x.id].img}" alt="${esc(CI[x.id].n)}">${x.nueva ? '<i>Nueva</i>' : '<i class="rep">Repetida</i>'}</div>`).join('');
      $('kMesa').classList.add('n7');
      $('kMesa').className = 'k-mesa todas';
      $('kInfo').innerHTML = `${res.filter(x => x.nueva).length} nuevas para pegar en tu álbum, ${res.filter(x => !x.nueva).length} repetidas para intercambiar.`;
      $('kSig').textContent = 'Ir a pegarlas'; $('kSig').onclick = () => { el.remove(); album(col); }; return;
    }
    const x = res[i], c = CI[x.id];
    $('kMesa').innerHTML = `<div class="k-carta-g r${c.r}"><div class="k-flip"><div class="k-dorso k-${col}">${icoSvg('estrella')}</div><img class="k-cara" src="${c.big}" alt="${esc(c.n)}"></div></div>`;
    $('kInfo').innerHTML = `<small class="k-pos">${i + 1} de ${res.length}${i === res.length - 1 ? ' · la mejor' : ''}</small><b>${esc(c.n)}</b><span class="k-rar r${c.r}">${RAREZA[c.r]}</span>${x.nueva ? ' · ¡Nueva!' : ` · Repetida (ya tienes ${1 + (C.rep[x.id] || 0)})`}`;
    requestAnimationFrame(() => setTimeout(() => { const k = el.querySelector('.k-carta-g'); if (k) k.classList.add('vuelta'); }, 60));
    if (c.r === 4) try { navigator.vibrate && navigator.vibrate([60, 40, 120]); } catch (e) { }
  };
  $('kSobre').onclick = () => { $('kSobre').classList.add('roto'); setTimeout(() => { $('kSobre').hidden = true; $('kMesa').hidden = false; $('kSig').hidden = false; sig(); }, 450); };
  $('kSig').onclick = sig;
}

/* ---------- el álbum ---------- */
function album(colIni, deAmigo) {
  const C = cartasDe(), ajeno = deAmigo && deAmigo.stats, pegadasDe = ajeno ? new Set(ajeno.al || []) : null;
  let col = colIni || null, sel = null, pag = 0;
  const tienePegada = id => ajeno ? pegadasDe.has(id) : !!C.pegadas[id];
  const portada = () => {
    const n = ajeno ? (ajeno.al || []).length : totalPegadas();
    return `<div class="k-portada">
      <div class="k-portada-brillo"></div>
      <span class="k-sello">${icoSvg('album')}</span>
      <small>Álbum oficial de</small><h2>${esc(ajeno ? deAmigo.alias : (G.amigos && G.amigos.alias) || 'Mi colección')}</h2>
      <p>Leyendas del Gym · Temporada 1</p>
      <div class="k-prog"><i style="width:${Math.round(n / TOTAL_CARTAS * 100)}%"></i></div><b class="k-cuenta">${n} de ${TOTAL_CARTAS} cartas</b>
      <div class="k-esquinas">${icoSvg('estrella')}${icoSvg('estrella')}${icoSvg('estrella')}${icoSvg('estrella')}</div></div>
      <div class="k-indice">${CARTAS.map(c => { const m = ajeno ? c.c.filter(x => pegadasDe.has(x[0])).length : nPegadas(c.id);
        return `<button data-kc="${c.id}" class="k-tab k-${c.id}"><b>${c.n}</b><small>${c.s}</small><span>${m}/${c.c.length}</span>${m === c.c.length ? `<em>${icoSvg('trofeo')}</em>` : ''}</button>`; }).join('')}</div>
      ${ajeno || C.dados.reclamado ? '' : `<button class="btn btn-rojo-lleno ancho k-reclamar" data-kreg="1">${icoSvg('regalo')} Reclamar mi sobre de bienvenida</button>`}
      ${ajeno ? '' : `<div class="k-acc"><button class="btn btn-rojo-lleno" data-ka="sobres">${icoSvg('sobre')} Abrir sobre${C.sobres ? ` (${C.sobres})` : ''}</button><button class="btn btn-claro" data-ka="cambios">${icoSvg('cambio')} Intercambios</button></div>
      <p class="sub">Repetidas: ${Object.values(C.rep).reduce((t, n) => t + n, 0)}. Ganas sobres al cumplir la meta de un ejercicio (1 sobre) y tu meta de días de la semana (1 sobre).</p>`}`;
  };
  const pagina = () => {
    const c = COLI[col], nuevas = ajeno ? [] : C.nuevas.filter(id => CI[id].col === col), np = Math.ceil(c.c.length / POR_PAG);
    if (sel && CI[sel].col === col) pag = Math.floor((CI[sel].num - 1) / POR_PAG);
    pag = Math.min(pag, np - 1); const desde = pag * POR_PAG;
    return `<div class="k-pag k-${col}"><header><button class="ico" data-ka="portada" aria-label="Volver a la portada"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
        <div><b>${c.n}</b><small>${c.s} · ${c.c.filter(x => tienePegada(x[0])).length}/${c.c.length}</small></div></header>
      <div class="k-grid">${c.c.slice(desde, desde + POR_PAG).map((x, j) => { const i = desde + j, p = tienePegada(x[0]), puede = sel && CI[sel].id === x[0], cant = ajeno ? 0 : (C.rep[x[0]] || 0);
        return `<button class="k-slot${p ? ' lleno r' + x[4] : ''}${puede ? ' destino' : ''}" data-kslot="${x[0]}">${p ? `<img src="${x[2]}" alt="${esc(x[1])}" loading="lazy">${cant ? `<b class="k-cant">x${cant + 1}</b>` : ''}` : `<span class="k-num">${i + 1}</span><small>${esc(x[1].split(' · ')[0])}</small><em class="k-rar r${x[4]}">${RAREZA[x[4]]}</em>`}</button>`; }).join('')}</div>
      ${np > 1 ? `<nav class="k-paginas"><button class="ico" data-kpag="${pag - 1}" ${pag ? '' : 'disabled'} aria-label="Página anterior"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
        <span>Página ${pag + 1} de ${np}</span><button class="ico" data-kpag="${pag + 1}" ${pag < np - 1 ? '' : 'disabled'} aria-label="Página siguiente"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></nav>` : ''}</div>
      ${nuevas.length ? `<div class="k-bandeja"><p>${sel ? 'Ahora toca su lugar en la página (brilla)' : 'Por pegar: toca una carta y luego su lugar'}</p><div>${nuevas.map(id => `<button class="k-mini r${CI[id].r}${sel === id ? ' sel' : ''}" data-ksel="${id}"><img src="${CI[id].img}" alt="${esc(CI[id].n)}"></button>`).join('')}</div></div>` : ''}`;
  };
  abrePanel(ajeno ? 'Álbum de ' + esc(deAmigo.alias) : 'Mi álbum', () => col ? pagina() : portada(), c => {
    const pinta2 = () => { c.innerHTML = col ? pagina() : portada(); };
    c.onclick = e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.kc) { col = d.kc; sel = null; pag = 0; pinta2(); c.scrollTop = 0; }
      else if (d.kpag) { pag = +d.kpag; pinta2(); }
      else if (d.ka === 'portada') { col = null; pinta2(); }
      else if (d.kreg) { reclamarBienvenida(); pinta2(); }
      else if (d.ka === 'sobres') hojaSobres();
      else if (d.ka === 'cambios') intercambios();
      else if (d.ksel) { sel = sel === d.ksel ? null : d.ksel; pinta2(); }
      else if (d.kslot) {
        const id = d.kslot;
        if (sel && sel === id) {   // pegar
          C.nuevas.splice(C.nuevas.indexOf(id), 1); C.pegadas[id] = Date.now(); sel = null; gGuardar(); pinta2();
          const s = c.querySelector(`[data-kslot="${id}"]`); if (s) s.classList.add('pegando');
          try { navigator.vibrate && navigator.vibrate(30); } catch (er) { }
          if (nPegadas(col) === COLI[col].c.length) { darSobres('col-' + col, 3, '¡Completaste ' + COLI[col].n + '!'); }
          if (typeof programaPublicar === 'function') programaPublicar();
        } else if (sel) toast('Ese no es su lugar: busca el número ' + CI[sel].num);
        else if (tienePegada(id)) verCarta(id);
      }
    };
  });
}
function verCarta(id) {
  const c = CI[id], C = cartasDe();
  abreHoja(`<div class="k-grande r${c.r}"><img src="${c.big}" alt="${esc(c.n)}"></div><h2>${esc(c.n)}</h2>
    <p class="sub">${COLI[c.col].n} · N.º ${c.num} · <span class="k-rar r${c.r}">${RAREZA[c.r]}</span>${C.rep[id] ? ` · Tienes ${C.rep[id]} repetida${C.rep[id] > 1 ? 's' : ''}` : ''}</p>
    <div class="pie"><button class="btn btn-tinta" id="kvOk">Cerrar</button></div>`, () => { $('kvOk').onclick = cierraHoja; });
}

/* ---------- intercambios ---------- */
function aplicaCambios() {   // lo que respondieron mientras no estabas
  if (!AM || !AM.cambios || !G.cartas) return;
  const C = cartasDe(), yoId = AM.yo && AM.yo.id; let cambio = false;
  for (const x of AM.cambios) {
    if (x.de !== yoId || x.estado === 'pend' || C.aplic[x.id]) continue;
    const apartadas = C.esc[x.ref] || [];
    if (x.estado === 'ok') { x.pido.forEach(id => { if (!CI[id]) return; if (tengo(id)) C.rep[id] = (C.rep[id] || 0) + 1; else C.nuevas.push(id); });
      toast(`${x.alias_para} aceptó tu intercambio: ${x.pido.length} ${x.pido.length === 1 ? 'carta nueva' : 'cartas nuevas'}`); }
    else apartadas.forEach(id => { C.rep[id] = (C.rep[id] || 0) + 1; });   // rechazado o cancelado: vuelven
    delete C.esc[x.ref]; C.aplic[x.id] = 1; cambio = true;
  }
  if (cambio) gGuardar();
}
function intercambios() {
  const C = cartasDe();
  if (!conectado() || !G.amigos || !G.amigos.alias) return toast('Primero únete al ranking de amigos para intercambiar');
  const html = () => {
    const yoId = AM && AM.yo && AM.yo.id, l = (AM && AM.cambios) || [];
    const rec = l.filter(x => x.para === yoId && x.estado === 'pend'), env = l.filter(x => x.de === yoId && x.estado === 'pend'), hist = l.filter(x => x.estado !== 'pend').slice(0, 10);
    const mini = ids => ids.map(id => CI[id] ? `<img class="k-chica r${CI[id].r}" src="${CI[id].img}" alt="${esc(CI[id].n)}">` : '').join('');
    return `<p class="sub">Cambia tus repetidas con tus amigos. Al ofrecer, tus cartas quedan apartadas hasta que respondan.</p>
      <section class="grupo"><h3>Hacer un intercambio con</h3><div class="chips">${((AM && AM.amigos) || []).map(a => `<button class="chip" data-kx="${a.id}">${esc(a.alias)}<small>${(a.stats.rp || []).length} repetidas</small></button>`).join('') || '<p class="sub">Aún no tienes amigos agregados.</p>'}</div></section>
      ${rec.length ? `<section class="grupo"><h3>Te ofrecen</h3>${rec.map(x => `<article class="tarjeta k-oferta"><p><b>${esc(x.alias_de)}</b> te da ${x.doy.length} y pide ${x.pido.length}</p>
        <div class="k-trato"><div>${mini(x.doy)}</div>${icoSvg('cambio')}<div>${mini(x.pido)}</div></div>
        <div class="pie"><button class="btn btn-claro chico" data-kno="${x.id}">Rechazar</button><button class="btn btn-tinta chico" data-kok="${x.id}">Aceptar</button></div></article>`).join('')}</section>` : ''}
      ${env.length ? `<section class="grupo"><h3>Esperando respuesta</h3>${env.map(x => `<article class="tarjeta k-oferta"><p>Para <b>${esc(x.alias_para)}</b></p><div class="k-trato"><div>${mini(x.doy)}</div>${icoSvg('cambio')}<div>${mini(x.pido)}</div></div>
        <button class="enlace rojo" data-kcan="${x.id}">Cancelar</button></article>`).join('')}</section>` : ''}
      ${hist.length ? `<section class="grupo"><h3>Historial</h3><ul class="lista">${hist.map(x => `<li class="fila"><div class="txt"><b>${x.de === yoId ? 'Con ' + esc(x.alias_para) : 'Con ' + esc(x.alias_de)}</b><small>${{ ok: 'Aceptado', no: 'Rechazado', cancel: 'Cancelado' }[x.estado]} · ${haceCuanto(new Date(x.creado).getTime())}</small></div></li>`).join('')}</ul></section>` : ''}`;
  };
  abrePanel('Intercambios', html, c => {
    const pinta2 = () => { aplicaCambios(); c.innerHTML = html(); };
    pedirAmigos(null, pinta2);
    c.onclick = e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset, l = (AM && AM.cambios) || [];
      if (d.kx) proponer(d.kx, pinta2);
      else if (d.kok) { const x = l.find(z => z.id === d.kok);
        const falta = x.pido.filter(id => !(C.rep[id] > 0)); if (falta.length) return toast('Ya no tienes repetida: ' + CI[falta[0]].n);
        abreHoja(`<h2>¿Aceptar el intercambio?</h2><p class="sub">Das ${x.pido.length} y recibes ${x.doy.length} cartas de ${esc(x.alias_de)}.</p><div class="pie"><button class="btn btn-claro" id="kaNo">No</button><button class="btn btn-tinta" id="kaSi">Aceptar</button></div>`, () => {
          $('kaNo').onclick = cierraHoja;
          $('kaSi').onclick = () => { cierraHoja(); pedirAmigos({ a: 'responder', id: x.id, ok: true }, () => {
            const y = (AM.cambios || []).find(z => z.id === x.id);
            if (y && y.estado === 'ok' && !C.aplic[x.id]) { x.pido.forEach(id => { C.rep[id]--; if (!C.rep[id]) delete C.rep[id]; });
              x.doy.forEach(id => { if (!CI[id]) return; if (tengo(id)) C.rep[id] = (C.rep[id] || 0) + 1; else C.nuevas.push(id); }); C.aplic[x.id] = 1; gGuardar(); toast('¡Intercambio hecho! Pega tus cartas nuevas'); programaPublicar(); }
            pinta2(); }); };
        }); }
      else if (d.kno) pedirAmigos({ a: 'responder', id: d.kno, ok: false }, pinta2);
      else if (d.kcan) pedirAmigos({ a: 'cancelar', id: d.kcan }, pinta2);
    };
  });
}
function proponer(amigoId, alListo) {
  const C = cartasDe(), a = AM.amigos.find(x => x.id === amigoId); if (!a) return;
  const misRep = Object.keys(C.rep).filter(id => C.rep[id] > 0 && CI[id]), susRep = (a.stats.rp || []).filter(id => CI[id]);
  const doy = new Set(), pido = new Set();
  const fila = (ids, set, k, util) => ids.length ? `<div class="k-elige">${ids.map(id => `<button class="k-mini r${CI[id].r}${set.has(id) ? ' sel' : ''}" data-${k}="${id}"><img src="${CI[id].img}" alt="${esc(CI[id].n)}">${util && util(id) ? `<i>${util(id)}</i>` : ''}</button>`).join('')}</div>` : '<p class="sub">No hay repetidas.</p>';
  const html = () => `<h2>Intercambio con ${esc(a.alias)}</h2>
    <h3 class="k-h3">Tú das <small>(tus repetidas)</small></h3>${fila(misRep, doy, 'kd', id => tieneAmigo(a, id) ? '' : 'Le falta')}
    <h3 class="k-h3">Tú pides <small>(sus repetidas)</small></h3>${fila(susRep, pido, 'kp', id => tengo(id) ? '' : 'Te falta')}
    <p class="sub">Elige hasta 10 de cada lado.</p>
    <div class="pie"><button class="btn btn-claro" id="kpNo">Cancelar</button><button class="btn btn-tinta" id="kpOk">Enviar oferta</button></div>`;
  abreHoja(html(), h => {
    h.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.kd) { const s = doy; s.has(b.dataset.kd) ? s.delete(b.dataset.kd) : s.size < 10 && s.add(b.dataset.kd); b.classList.toggle('sel', s.has(b.dataset.kd)); }
      else if (b.dataset.kp) { const s = pido; s.has(b.dataset.kp) ? s.delete(b.dataset.kp) : s.size < 10 && s.add(b.dataset.kp); b.classList.toggle('sel', s.has(b.dataset.kp)); }
      else if (b.id === 'kpNo') cierraHoja();
      else if (b.id === 'kpOk') {
        if (!doy.size && !pido.size) return toast('Elige al menos una carta');
        const ref = gUid(), d = [...doy];
        d.forEach(id => { C.rep[id]--; if (!C.rep[id]) delete C.rep[id]; }); C.esc[ref] = d; gGuardar();   // apartadas
        cierraHoja(); pedirAmigos({ a: 'oferta', para: a.id, doy: d, pido: [...pido], ref }, () => { programaPublicar(); alListo && alListo(); });
      }
    };
  });
}
const tieneAmigo = (a, id) => (a.stats.al || []).includes(id) || (a.stats.rp || []).includes(id);

/* ---------- tarjeta en la pantalla principal ---------- */
function tarjetaAlbum() {
  const C = cartasDe(), n = totalPegadas(), porPegar = C.nuevas.length;
  const muestra = Object.keys(C.pegadas).sort((a, b) => C.pegadas[b] - C.pegadas[a]).slice(0, 4);
  return `<button class="tarjeta k-card" data-ka="album"><div class="h-fila-tit"><b>${icoSvg('album')} Mi álbum</b><span>${n}/${TOTAL_CARTAS} <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></span></div>
    <div class="k-abanico">${muestra.length ? muestra.map(id => `<img class="r${CI[id].r}" src="${CI[id].img}" alt="" loading="lazy">`).join('') : CARTAS.map(c => `<span class="k-dorso-mini k-${c.id}"></span>`).join('')}</div>
    <p class="k-resumen">${C.sobres ? `<b class="k-badge">${C.sobres} ${C.sobres === 1 ? 'sobre' : 'sobres'} por abrir</b>` : ''}${porPegar ? `<b class="k-badge claro">${porPegar} por pegar</b>` : ''}${!C.sobres && !porPegar ? 'Cumple metas de tus ejercicios para ganar sobres de Pokémon, One Piece, Dragon Ball, Naruto y fútbol.' : ''}</p></button>`;
}
/* sobre de bienvenida: uno por cuenta, se reclama con el botón (arriba en el Gimnasio) */
function tarjetaRegalo() {
  const C = cartasDe();
  return !C.dados.reclamado ? `<article class="tarjeta k-regalo"><span class="k-regalo-ico">${icoSvg('regalo')}</span><div><b>Tu sobre de bienvenida</b><small>7 cartas gratis para empezar tu álbum</small></div>
    <button class="btn btn-rojo-lleno" data-ka="regalo">Reclamar</button></article>` : '';
}
function reclamarBienvenida() {
  const C = cartasDe(); if (C.dados.reclamado) return album();
  if (!(C.dados.bienvenida && C.sobres > 0)) C.sobres++;   // si ya se lo había dado solo y no lo abrió, es ese mismo
  C.dados.reclamado = Date.now(); C.dados.bienvenida = C.dados.bienvenida || Date.now(); gGuardar();
  if (vista === 'gym' && !pilaPanel.length) pinta();
  hojaSobres();
}
document.addEventListener('click', e => {
  const r = e.target.closest('[data-ka="regalo"]'); if (r) return reclamarBienvenida();
  const b = e.target.closest('[data-ka="album"]'); if (!b) return;
  if (b.closest('#hoja')) cierraHoja();
  album();
});
