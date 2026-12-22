'use strict';
/* Álbum de cartas: sobres que ganas cumpliendo metas, cartas oficiales (imágenes enlazadas, ver gym/cartas.js),
   las pegas tú en el álbum, ves el de tus amigos e intercambias repetidas. Viaja por el mismo puente que el ranking. */

// las imágenes vienen dentro de la app (gym/cartas/<id>.webp, las baja fuente/cartas/bajar.py); si falta alguna, se usa la de internet
const CI = {}; CARTAS.forEach(col => col.c.forEach((x, i) => { const loc = 'gym/cartas/' + x[0] + '.webp'; CI[x[0]] = { id: x[0], n: x[1], img: loc, big: loc, web: x[3], r: x[4], col: col.id, num: i + 1 }; }));
document.addEventListener('error', e => {
  const im = e.target; if (!im || im.tagName !== 'IMG' || im.dataset.webOk) return;
  const m = /gym\/cartas\/(.+)\.webp$/.exec(im.getAttribute('src') || ''); if (!m || !CI[m[1]]) return;
  im.dataset.webOk = 1; im.src = CI[m[1]].web;
}, true);
const COLI = {}; CARTAS.forEach(c => { COLI[c.id] = c; });
const RAREZA = ['', 'Común', 'Rara', 'Épica', 'Legendaria'];
const PROB = [[1, 62], [2, 27], [3, 9], [4, 2]];    // % de cada rareza en las cartas 1 a 6
const PROB7 = [[2, 68], [3, 24], [4, 8]];            // la 7.ª siempre es la mejor del sobre: mínimo rara
const POR_SOBRE = 7, POR_PAG = 12;

function cartasDe() {
  // v3 (13 dic 2026, sobres mezclados y 671 cartas): álbum, sobres y sobre de bienvenida vuelven a cero para todos; el nivel del pase se conserva
  if (!G.cartas || G.cartas.v !== 3) { const a = G.cartas && G.cartas.v === 2 ? G.cartas : null;
    G.cartas = { v: 3, desde: a ? a.desde : hoyF(), desdeTs: Date.now(), nivel: a ? a.nivel || 0 : 0, dados: a ? Object.fromEntries(Object.entries(a.dados || {}).filter(([k]) => /^(meta|sem)-/.test(k))) : {} }; }
  // se completa el mismo objeto: si se cambia por otro, quien ya lo tenía guarda en una copia perdida
  const base = { sobres: 0, nuevas: [], pegadas: {}, rep: {}, esc: {}, aplic: {}, dados: {}, abiertos: 0 };
  for (const k in base) if (!(k in G.cartas)) G.cartas[k] = base[k];
  return G.cartas;
}
const tengo = id => { const C = cartasDe(); return !!C.pegadas[id] || C.nuevas.includes(id); };
const nPegadas = col => COLI[col].c.filter(x => cartasDe().pegadas[x[0]]).length;
const totalPegadas = () => Object.keys(cartasDe().pegadas).filter(id => CI[id]).length;
const TOTAL_CARTAS = Object.keys(CI).length;

/* ---------- premios ---------- */
function darSobres(clave, n, motivo) {   // sobres directos (completar una colección)
  const C = cartasDe(); if (C.dados[clave]) return 0;
  C.dados[clave] = Date.now(); C.sobres += n; gGuardar();
  if (motivo) setTimeout(() => toast(`${motivo}: +${n} ${n === 1 ? 'sobre' : 'sobres'} de cartas`), 300);
  return n;
}
function darXp(clave, xp, motivo) {      // logros que suman XP al pase (una vez cada uno)
  const C = cartasDe(); if (C.dados[clave]) return 0;
  C.dados[clave] = Date.now(); gGuardar();
  if (motivo) setTimeout(() => toast(`${motivo}: +${xp} XP`), 300);
  setTimeout(revisaNivel, 900);
  return xp;
}
/* meta de la semana cumplida: +300 XP por semana */
function revisaPremioSemana() {
  const ini = inicioSemana(), meta = G.metas.semana || 3;
  const dias = [...Array(7)].filter((_, i) => fueAlGym(ymd(ini + i * DIA + 3600e3))).length;
  if (dias >= meta) darXp('sem-' + ymd(ini), XP.sem, 'Cumpliste tu semana');
  setTimeout(revisaNivel, 900);
}

/* ---------- pase de cartas: todo lo que haces suma XP; cada nivel te da sobres ---------- */
const XP = { gym: 100, meta: 150, sem: 300, comida: 25, peso: 25 }, XP_NIVEL = 300;
const sobresDelNivel = l => l % 5 ? 1 : 2;   // cada 5 niveles, premio doble
const MISIONES = [
  ['gym', 'pesa', 'Entrena un día', 'Anota al menos un ejercicio'],
  ['meta', 'diana', 'Supera la meta de un ejercicio', 'Ponle meta a un ejercicio y cúmplela'],
  ['sem', 'trofeo', 'Cumple tu semana', 'Llega a tus días de gym de la semana'],
  ['comida', 'plato', 'Anota tu comida', 'Una vez por día'],
  ['peso', 'bascula', 'Anota tu peso', 'Una vez por día']];
function xpDe() {
  const C = cartasDe(), hoy = hoyF(), n = { gym: 0, meta: 0, sem: 0, comida: 0, peso: 0 }, h = {};
  for (let t = new Date(C.desde + 'T12:00').getTime(), f = C.desde; f <= hoy; t += DIA, f = ymd(t)) {
    if (fueAlGym(f)) { n.gym++; if (f === hoy) h.gym = 1; }
    const c = (G.comida || {})[f]; if (c && Object.values(c).some(l => l && l.length)) { n.comida++; if (f === hoy) h.comida = 1; }
  }
  const dp = new Set((G.peso || []).filter(x => x[0] >= C.desde).map(x => x[0])); n.peso = dp.size; if (dp.has(hoy)) h.peso = 1;
  for (const k in C.dados) { const t = k.split('-')[0]; if (t === 'meta' || t === 'sem') { n[t]++; if (ymd(C.dados[k]) === hoy) h[t] = 1; } }
  const xp = Object.keys(n).reduce((s, k) => s + n[k] * XP[k], 0);
  return { xp, n, h, nivel: Math.floor(xp / XP_NIVEL), cur: xp % XP_NIVEL };
}
function revisaNivel() {
  const C = cartasDe(), { nivel } = xpDe(); if (nivel <= C.nivel) return;
  let s = 0; for (let l = C.nivel + 1; l <= nivel; l++) s += sobresDelNivel(l);
  C.nivel = nivel; C.sobres += s; gGuardar();
  toast(`¡Subiste al nivel ${nivel} del pase! +${s} ${s === 1 ? 'sobre' : 'sobres'} de cartas`);
  if (typeof vista !== 'undefined' && vista === 'gym' && !pilaPanel.length) pinta();
}
function siguientePaso(p) {   // lo más fácil que puedes hacer ahora para sumar XP
  if (!p.h.gym) return ['pesa', `Entrena hoy y gana ${XP.gym} XP`];
  if (!p.h.comida) return ['plato', `Anota tu comida de hoy: +${XP.comida} XP`];
  if (!p.h.peso) return ['bascula', `Anota tu peso de hoy: +${XP.peso} XP`];
  return ['diana', `Supera la meta de un ejercicio: +${XP.meta} XP`];
}
function pase() {
  const html = () => {
    const C = cartasDe(), p = xpDe(), sig = p.nivel + 1, ini = Math.max(1, p.nivel - 1);
    const pasos = [...Array(12)].map((_, i) => ini + i).map(l => { const ok = l <= p.nivel, s = sobresDelNivel(l);
      return `<div class="pz-paso${ok ? ' hecho' : ''}${l === sig ? ' sig' : ''}${s > 1 ? ' doble' : ''}"><span class="pz-num">${l}</span>
        <div class="pz-premio">${icoSvg(ok ? 'check' : l === sig ? 'sobre' : s > 1 ? 'estrella' : 'candado')}<small>${s} ${s > 1 ? 'sobres' : 'sobre'}</small></div></div>`; }).join('');
    const [ic, txt] = siguientePaso(p);
    return `<div class="pz-cab"><div class="pz-nivel"><small>Nivel</small><b>${p.nivel}</b></div>
        <div class="pz-meta"><p><b>${p.cur} / ${XP_NIVEL} XP</b><span>Te faltan ${XP_NIVEL - p.cur} XP para el nivel ${sig} (${sobresDelNivel(sig)} ${sobresDelNivel(sig) > 1 ? 'sobres' : 'sobre'})</span></p>
        <div class="pz-barra"><i style="width:${Math.round(p.cur / XP_NIVEL * 100)}%"></i></div></div></div>
      <button class="pz-ahora" data-ka="cerrar">${icoSvg(ic)}<span><small>Tu siguiente paso</small><b>${txt}</b></span></button>
      <div class="pz-pista">${pasos}</div>
      <section class="grupo"><h3>Cómo ganar XP</h3><ul class="pz-mis">${MISIONES.map(([k, i, t, d]) => `<li class="${p.h[k] ? 'ok' : ''}"><span class="pz-ico">${icoSvg(p.h[k] ? 'check' : i)}</span>
        <div><b>${t}</b><small>${p.h[k] ? 'Hecho hoy' : d}${p.n[k] ? ` · llevas ${p.n[k]}` : ''}</small></div><em>+${XP[k]} XP</em></li>`).join('')}
        <li><span class="pz-ico">${icoSvg('album')}</span><div><b>Completa una colección del álbum</b><small>Pega todas sus cartas</small></div><em>+3 sobres</em></li></ul></section>
      <p class="sub">Cada ${XP_NIVEL} XP subes un nivel y ganas un sobre de 7 cartas. Cada 5 niveles, el premio es doble.</p>
      <div class="pie"><button class="btn btn-rojo-lleno" data-ka="sobres">${icoSvg('sobre')} Abrir sobre${C.sobres ? ` (${C.sobres})` : ''}</button><button class="btn btn-claro" data-ka="album">${icoSvg('album')} Mi álbum</button></div>`;
  };
  revisaNivel();
  abrePanel('Pase de cartas', html, c => {
    const s = c.querySelector('.pz-paso.sig'); if (s) s.scrollIntoView({ inline: 'center', block: 'nearest' });
    c.onclick = e => { const b = e.target.closest('[data-ka]'); if (!b) return; e.stopPropagation();
      if (b.dataset.ka === 'sobres') hojaSobres();
      else if (b.dataset.ka === 'album') album();
      else if (b.dataset.ka === 'cerrar') cierraPanel();
    };
  });
}
function tarjetaPase() {
  const p = xpDe(), [ic, txt] = siguientePaso(p); setTimeout(revisaNivel, 600);
  return `<button class="tarjeta pz-card" data-ka="pase"><div class="h-fila-tit"><b>${icoSvg('estrella')} Pase de cartas</b><span>Nivel ${p.nivel} <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
    <div class="pz-barra"><i style="width:${Math.round(p.cur / XP_NIVEL * 100)}%"></i></div>
    <p class="pz-linea"><span>${p.cur}/${XP_NIVEL} XP · siguiente sobre en ${XP_NIVEL - p.cur} XP</span></p>
    <p class="pz-tip">${icoSvg(ic)} ${txt}</p></button>`;
}

/* ---------- abrir un sobre ---------- */
function sacarCarta(tabla, ya) {   // sobre mezclado: cada carta sale de cualquier colección; ya = las que ya salieron en este sobre (no se repiten)
  let t = Math.random() * 100, r = 1;
  for (const [k, p] of (tabla || PROB)) { if (t < p) { r = k; break; } t -= p; }
  const col = CARTAS[Math.floor(Math.random() * CARTAS.length)];   // todas las colecciones con la misma probabilidad
  const libres = col.c.filter(x => !(ya && ya.includes(x[0])));
  let pool = libres.filter(x => x[4] === r);
  for (let d = 1; !pool.length && d < 4; d++) pool = libres.filter(x => x[4] === r - d || x[4] === r + d);   // si se acabó esa rareza, la más cercana
  if (!pool.length) pool = libres.length ? libres : col.c;
  return pool[Math.floor(Math.random() * pool.length)][0];
}
function hojaSobres() {
  const C = cartasDe();
  if (!C.sobres) { const p = xpDe(); return abreHoja(`<h2>No tienes sobres</h2><p class="sub">Sube de nivel en tu pase de cartas: cada nivel te da un sobre. Te faltan ${XP_NIVEL - p.cur} XP para el siguiente.</p><div class="pie"><button class="btn btn-claro" id="sbOk">Cerrar</button><button class="btn btn-tinta" data-ka="pase">Ver mi pase</button></div>`, () => { $('sbOk').onclick = cierraHoja; }); }
  if ($('hoja') && !$('hoja').hidden) cierraHoja();
  abrirSobre();
}
function abrirSobre() {
  const C = cartasDe(); if (C.sobres < 1) return;
  C.sobres--; C.abiertos++;
  // 7 cartas distintas de cualquier colección (pueden repetirse con las que ya tienes); la 7.ª es la de mayor rareza
  const ids = [];
  for (let i = 0; i < POR_SOBRE; i++) ids.push(sacarCarta(i === POR_SOBRE - 1 ? PROB7 : PROB, ids));
  ids.sort((a, b) => CI[a].r - CI[b].r);
  const res = ids.map(id => { const nueva = !tengo(id); if (nueva) C.nuevas.push(id); else C.rep[id] = (C.rep[id] || 0) + 1; return { id, nueva }; });
  gGuardar();
  let i = -1;
  const el = document.createElement('div'); el.className = 'k-apertura'; el.innerHTML = `
    <div class="k-sobre k-mix" id="kSobre"><span>${icoSvg('sobre')}</span><b>Sobre sorpresa</b><small>${CARTAS.map(c => c.n).join(' · ')}</small><em>Toca para abrir</em></div>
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
      $('kSig').textContent = 'Ir a pegarlas'; $('kSig').onclick = () => { el.remove(); const n = res.find(x => x.nueva); album(n ? CI[n.id].col : null); }; return;
    }
    const x = res[i], c = CI[x.id];
    $('kMesa').innerHTML = `<div class="k-carta-g r${c.r}"><div class="k-flip"><div class="k-dorso k-${c.col}">${icoSvg('estrella')}</div><img class="k-cara" src="${c.big}" alt="${esc(c.n)}"></div></div>`;
    $('kInfo').innerHTML = `<small class="k-pos">${i + 1} de ${res.length}${i === res.length - 1 ? ' · la mejor' : ''}</small><b>${esc(c.n)}</b><small class="k-de">${COLI[c.col].n}</small><span class="k-rar r${c.r}">${RAREZA[c.r]}</span>${x.nueva ? ' · ¡Nueva!' : ` · Repetida (ya tienes ${1 + (C.rep[x.id] || 0)})`}`;
    requestAnimationFrame(() => setTimeout(() => { const k = el.querySelector('.k-carta-g'); if (k) k.classList.add('vuelta'); }, 60));
    if (c.r === 4) try { navigator.vibrate && navigator.vibrate([60, 40, 120]); } catch (e) { }
  };
  $('kSobre').onclick = () => { $('kSobre').classList.add('roto'); setTimeout(() => { $('kSobre').hidden = true; $('kMesa').hidden = false; $('kSig').hidden = false; sig(); }, 450); };
  $('kSig').onclick = sig;
}

/* ---------- el álbum ---------- */
function album(colIni, deAmigo) {
  const C = cartasDe(), ajeno = deAmigo && deAmigo.stats, pegadasDe = ajeno ? new Set((ajeno.al || []).filter(id => CI[id])) : null;
  let col = colIni || null, sel = null, pag = 0;
  const tienePegada = id => ajeno ? pegadasDe.has(id) : !!C.pegadas[id];
  const portada = () => {
    const n = ajeno ? pegadasDe.size : totalPegadas();
    return `<div class="k-portada">
      <div class="k-portada-brillo"></div>
      <span class="k-sello">${icoSvg('album')}</span>
      <small>Álbum oficial de</small><h2>${esc(ajeno ? deAmigo.alias : (G.amigos && G.amigos.alias) || 'Mi colección')}</h2>
      <p>Leyendas del Gym · Temporada 2</p>
      <div class="k-prog"><i style="width:${Math.round(n / TOTAL_CARTAS * 100)}%"></i></div><b class="k-cuenta">${n} de ${TOTAL_CARTAS} cartas</b>
      <div class="k-esquinas">${icoSvg('estrella')}${icoSvg('estrella')}${icoSvg('estrella')}${icoSvg('estrella')}</div></div>
      <div class="k-indice">${CARTAS.map(c => { const m = ajeno ? c.c.filter(x => pegadasDe.has(x[0])).length : nPegadas(c.id);
        return `<button data-kc="${c.id}" class="k-tab k-${c.id}"><b>${c.n}</b><small>${c.s}</small><span>${m}/${c.c.length}</span>${m === c.c.length ? `<em>${icoSvg('trofeo')}</em>` : ''}</button>`; }).join('')}</div>
      ${ajeno || C.dados.reclamado ? '' : `<button class="btn btn-rojo-lleno ancho k-reclamar" data-kreg="1">${icoSvg('regalo')} Reclamar mi sobre de bienvenida</button>`}
      ${ajeno ? '' : `<div class="k-acc"><button class="btn btn-rojo-lleno" data-ka="sobres">${icoSvg('sobre')} Abrir sobre${C.sobres ? ` (${C.sobres})` : ''}</button><button class="btn btn-claro" data-ka="cambios">${icoSvg('cambio')} Intercambios</button></div>
      <button class="pz-ahora" data-ka="pase">${icoSvg('estrella')}<span><small>¿Cómo gano sobres?</small><b>Pase de cartas · nivel ${xpDe().nivel}: cada nivel es un sobre</b></span></button>
      <p class="sub">Repetidas: ${Object.values(C.rep).reduce((t, n) => t + n, 0)}.</p>`}`;
  };
  const pagina = () => {
    const c = COLI[col], nuevas = ajeno ? [] : C.nuevas.filter(id => CI[id].col === col), np = Math.ceil(c.c.length / POR_PAG);
    if (sel && CI[sel].col === col) pag = Math.floor((CI[sel].num - 1) / POR_PAG);
    pag = Math.min(pag, np - 1); const desde = pag * POR_PAG;
    return `<div class="k-pag k-${col}"><header><button class="ico" data-ka="portada" aria-label="Volver a la portada"><svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>
        <div><b>${c.n}</b><small>${c.s} · ${c.c.filter(x => tienePegada(x[0])).length}/${c.c.length}</small></div></header>
      <div class="k-grid">${c.c.slice(desde, desde + POR_PAG).map((x, j) => { const i = desde + j, p = tienePegada(x[0]), puede = sel && CI[sel].id === x[0], cant = ajeno ? 0 : (C.rep[x[0]] || 0);
        return `<button class="k-slot${p ? ' lleno r' + x[4] : ''}${puede ? ' destino' : ''}" data-kslot="${x[0]}">${p ? `<img src="${CI[x[0]].img}" alt="${esc(x[1])}" loading="lazy">${cant ? `<b class="k-cant">x${cant + 1}</b>` : ''}` : `<span class="k-num">${i + 1}</span><small>${esc(x[1].split(' · ')[0])}</small><em class="k-rar r${x[4]}">${RAREZA[x[4]]}</em>`}</button>`; }).join('')}</div>
      ${np > 1 ? `<nav class="k-paginas"><button class="ico" data-kpag="${pag - 1}" ${pag ? '' : 'disabled'} aria-label="Página anterior"><svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>
        <span>Página ${pag + 1} de ${np}</span><button class="ico" data-kpag="${pag + 1}" ${pag < np - 1 ? '' : 'disabled'} aria-label="Página siguiente"><svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></nav>` : ''}</div>
      ${nuevas.length ? `<div class="k-bandeja"><p>${sel ? 'Ahora toca su lugar en la página (brilla)' : 'Por pegar: toca una carta y luego su lugar'}</p><div>${nuevas.map(id => `<button class="k-mini r${CI[id].r}${sel === id ? ' sel' : ''}" data-ksel="${id}"><img src="${CI[id].img}" alt="${esc(CI[id].n)}"></button>`).join('')}</div></div>` : ''}`;
  };
  abrePanel(ajeno ? 'Álbum de ' + esc(deAmigo.alias) : 'Mi álbum', () => col ? pagina() : portada(), c => {
    const pinta2 = () => { c.innerHTML = col ? pagina() : portada(); };
    c.onclick = e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; e.stopPropagation();
      if (d.kc) { col = d.kc; sel = null; pag = 0; pinta2(); c.scrollTop = 0; }
      else if (d.kpag) { pag = +d.kpag; pinta2(); }
      else if (d.ka === 'portada') { col = null; pinta2(); }
      else if (d.kreg) { reclamarBienvenida(); pinta2(); }
      else if (d.ka === 'sobres') hojaSobres();
      else if (d.ka === 'pase') pase();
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
    if (x.de !== yoId || x.estado === 'pend' || C.aplic[x.id] || new Date(x.creado).getTime() < C.desdeTs) continue;   // los de la temporada anterior no cuentan
    const apartadas = C.esc[x.ref] || [];
    if (x.estado === 'ok') { x.pido.forEach(id => { if (!CI[id]) return; if (tengo(id)) C.rep[id] = (C.rep[id] || 0) + 1; else C.nuevas.push(id); });
      toast(`${x.alias_para} aceptó tu intercambio: ${x.pido.length} ${x.pido.length === 1 ? 'carta nueva' : 'cartas nuevas'}`); }
    else apartadas.forEach(id => { if (CI[id]) C.rep[id] = (C.rep[id] || 0) + 1; });   // rechazado o cancelado: vuelven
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
  return `<button class="tarjeta k-card" data-ka="album"><div class="h-fila-tit"><b>${icoSvg('album')} Mi álbum</b><span>${n}/${TOTAL_CARTAS} <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
    <div class="k-abanico">${muestra.length ? muestra.map(id => `<img class="r${CI[id].r}" src="${CI[id].img}" alt="" loading="lazy">`).join('') : CARTAS.map(c => `<span class="k-dorso-mini k-${c.id}"></span>`).join('')}</div>
    <p class="k-resumen">${C.sobres ? `<b class="k-badge">${C.sobres} ${C.sobres === 1 ? 'sobre' : 'sobres'} por abrir</b>` : ''}${porPegar ? `<b class="k-badge claro">${porPegar} por pegar</b>` : ''}${!C.sobres && !porPegar ? 'Pokémon, One Piece, Dragon Ball, Naruto y fútbol de los Mundiales. Gana sobres subiendo de nivel en tu pase.' : ''}</p></button>`;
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
  const p = e.target.closest('[data-ka="pase"]'); if (p) { if (p.closest('#hoja')) cierraHoja(); return pase(); }
  const b = e.target.closest('[data-ka="album"]'); if (!b) return;
  if (b.closest('#hoja')) cierraHoja();
  album();
});
