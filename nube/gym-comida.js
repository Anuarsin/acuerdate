'use strict';
/* Alimentación, historial de peso y objetivos personalizados del cuerpo.
   Comidas: G.comida['AAAA-MM-DD'] = { des:[{i, g}], alm, cen, ext }  (i = índice en COMIDA, o 'p3' para un alimento propio)
   Peso: G.peso = [[fecha, kg], …]   Objetivo: G.objetivo = { tipo, foco:[…] } */

const TIEMPOS = [['des', 'Desayuno', 'sunrise'], ['alm', 'Almuerzo', 'sun'], ['cen', 'Cena', 'moon'], ['ext', 'Extras', 'cookie']];
const alimento = i => typeof i === 'string' && i[0] === 'p' ? (G.comidaPropia || [])[+i.slice(1)] : COMIDA[i];
const macros = (i, g) => { const a = alimento(i); if (!a) return { k: 0, p: 0, c: 0, f: 0 }; const x = g / 100; return { k: a[4] * x, p: a[5] * x, c: a[6] * x, f: a[7] * x }; };
const sumaM = l => l.reduce((t, m) => ({ k: t.k + m.k, p: t.p + m.p, c: t.c + m.c, f: t.f + m.f }), { k: 0, p: 0, c: 0, f: 0 });
const diaComida = (f, crear) => { G.comida = G.comida || {}; if (!G.comida[f] && crear) G.comida[f] = { des: [], alm: [], cen: [], ext: [] }; return G.comida[f]; };
const totalDia = f => { const d = diaComida(f); return d ? sumaM(TIEMPOS.flatMap(([k]) => (d[k] || []).map(x => macros(x.i, x.g)))) : { k: 0, p: 0, c: 0, f: 0 }; };
const r0 = n => Math.round(n).toLocaleString('es');

/* ---------- objetivos del cuerpo ---------- */
const OBJ_TIPOS = [
  ['recomp', 'Ganar músculo y perder grasa', 'recomposición: déficit pequeño, mucha proteína', -0.10, 2.2],
  ['definir', 'Perder grasa sin perder músculo', 'déficit moderado, pesas pesadas', -0.20, 2.2],
  ['volumen', 'Ganar músculo y peso', 'superávit pequeño para crecer limpio', 0.10, 1.8],
  ['mantener', 'Mantener mi peso y mi músculo', 'comer lo que gastas', 0, 1.6],
  ['bajar', 'Bajar de peso en general', 'grasa y algo de músculo, más rápido', -0.25, 1.6],
];
const FOCOS = [
  ['pierna', 'Piernas', ['cua', 'fem', 'pan']], ['gluteo', 'Glúteos', ['glu']], ['pecho', 'Pecho', ['pec']], ['espalda', 'Espalda', ['dor', 'esp']],
  ['trapecio', 'Trapecio', ['tra']], ['hombro', 'Hombros', ['hom']], ['brazos', 'Brazos', ['bic', 'tri']], ['abdomen', 'Abdomen', ['abd']],
  ['cara', 'Menos grasa en la cara', null], ['abdgrasa', 'Menos grasa en el abdomen', null],
];
const FOCOI = Object.fromEntries(FOCOS.map(x => [x[0], x]));
const objetivo = () => G.objetivo || null;

/* calorías y macros del día: si hay meta de peso manda esa; si no, el objetivo del cuerpo */
function metasDia() {
  const d = typeof datosMeta === 'function' ? datosMeta() : null;
  if (d) return { kcal: d.kcal, prot: d.prot, grasa: d.grasa, carb: d.carb, de: 'tu meta de peso' };
  const p = G.perfil; if (!p) return null;
  const o = objetivo(), t = OBJ_TIPOS.find(x => o && x[0] === o.tipo) || OBJ_TIPOS[3];
  const pesos = G.peso.slice().sort((a, b) => a[0] < b[0] ? -1 : 1), act = pesos.length ? pesos[pesos.length - 1][1] : p.peso;
  const diasGym = enOrden && enOrden() ? (G.metas.semana || 3) : Object.keys(G.plan || {}).filter(k => G.plan[k] && (G.plan[k].mus || []).length).length || G.metas.semana || 3;
  const fAct = diasGym <= 1 ? 1.3 : diasGym <= 3 ? 1.45 : diasGym <= 5 ? 1.6 : 1.7;
  const gasto = (10 * act + 6.25 * p.altura - 5 * p.edad + (p.sexo === 'm' ? -161 : 5)) * fAct;
  const kcal = Math.round(Math.max(p.sexo === 'm' ? 1200 : 1500, gasto * (1 + t[3])) / 10) * 10;
  const prot = Math.round(t[4] * act), grasa = Math.round(0.8 * act), carb = Math.max(0, Math.round((kcal - prot * 4 - grasa * 9) / 4));
  return { kcal, prot, grasa, carb, gasto: Math.round(gasto / 10) * 10, de: o ? t[1].toLowerCase() : 'mantener tu peso' };
}
/* series por semana de cada músculo (para los focos) */
function seriesSemana(mus) {
  const desde = ymd(Date.now() - 6 * DIA); let n = 0;
  G.ses.filter(s => ymd(s.ini) >= desde).forEach(s => (s.ej || []).forEach(x => { const e = EJI[x.id]; if (e && e.m.some(m => mus.includes(m))) n += (x.s || []).filter(z => z.ok !== false).length; }));
  return n;
}
function ejParaFoco(mus) {
  return Object.keys(EJI).filter(id => { const e = EJI[id]; return mus.includes(e.m[0]) && (!e.c || e.c === 'fuerza'); })
    .sort((a, b) => (G.ses.some(s => (s.ej || []).some(x => x.id === b)) ? 1 : 0) - (G.ses.some(s => (s.ej || []).some(x => x.id === a)) ? 1 : 0)).slice(0, 3);
}
function tarjetaObjetivo() {
  const o = objetivo();
  if (!o) return `<article class="tarjeta c-obj"><div class="h-fila-tit"><b>${icoSvg('diana')} Mi objetivo</b></div><p class="sub">¿Qué quieres lograr? Más pierna, más espalda, menos grasa en la cara, mantener… Te armo calorías, series y ejercicios para eso.</p>
    <div class="pie"><button class="btn btn-tinta" data-c="objetivo">Elegir mi objetivo</button></div></article>`;
  const t = OBJ_TIPOS.find(x => x[0] === o.tipo), musF = (o.foco || []).filter(k => FOCOI[k] && FOCOI[k][2]);
  return `<button class="tarjeta c-obj" data-c="objetivo"><div class="h-fila-tit"><b>${icoSvg('diana')} ${esc(t ? t[1] : 'Mi objetivo')}</b><span>Ver <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
    ${musF.length ? `<ul class="c-focos">${musF.map(k => { const n = seriesSemana(FOCOI[k][2]), meta = 14; return `<li><span>${FOCOI[k][1]}</span><i><em style="width:${Math.min(100, n / meta * 100)}%"></em></i><b>${n}/${meta}</b></li>`; }).join('')}</ul><small class="sub">Series esta semana de tus músculos prioridad</small>` : ''}</button>`;
}
function hojaObjetivo() {
  const o = Object.assign({ tipo: '', foco: [] }, objetivo() || {}); o.foco = o.foco.slice();
  abreHoja(`<h2>¿Qué quieres lograr?</h2><p class="sub">Elige uno principal. Después marca dónde quieres ver más cambio.</p>
    <div class="chips grandes c-tipos">${OBJ_TIPOS.map(t => `<button class="chip${o.tipo === t[0] ? ' on' : ''}" data-ot="${t[0]}">${t[1]}<small>${t[2]}</small></button>`).join('')}</div>
    <div class="campo"><span>Mis prioridades (puedes marcar varias)</span><div class="chips">${FOCOS.map(f => `<button class="chip${o.foco.includes(f[0]) ? ' on' : ''}" data-of="${f[0]}">${f[1]}</button>`).join('')}</div></div>
    <div class="pie">${objetivo() ? '<button class="btn btn-claro" id="oQ">Quitar</button>' : ''}<button class="btn btn-tinta" id="oOk">Guardar</button></div>`, h => {
    h.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ot) { o.tipo = b.dataset.ot; h.querySelectorAll('[data-ot]').forEach(x => x.classList.toggle('on', x === b)); }
      else if (b.dataset.of) { const k = b.dataset.of; o.foco = o.foco.includes(k) ? o.foco.filter(z => z !== k) : o.foco.concat(k); b.classList.toggle('on'); }
      else if (b.id === 'oQ') { delete G.objetivo; gGuardar(); cierraHoja(); pinta(); }
      else if (b.id === 'oOk') { if (!o.tipo) return toast('Elige tu objetivo principal'); o.desde = o.desde || hoyF(); G.objetivo = o; gGuardar(); cierraHoja(); pinta(); planObjetivo(); }
    };
  });
}
function planObjetivo() {
  const o = objetivo(); if (!o) return hojaObjetivo();
  const t = OBJ_TIPOS.find(x => x[0] === o.tipo), m = metasDia(), focos = o.foco.map(k => FOCOI[k]).filter(Boolean);
  const base = {
    recomp: ['Funciona mejor si eres nuevo en el gym, vuelves después de una pausa o tienes algo de grasa. Es lento: mide tu progreso con fotos, cintura y tus pesos, no solo la báscula.', 'Sube peso o repeticiones cada semana en tus ejercicios principales.'],
    definir: ['Baja grasa a ~0,5–1 % de tu peso por semana. Más rápido que eso empieza a costar músculo.', 'Mantén los mismos pesos pesados de siempre: si los sostienes, estás guardando el músculo.'],
    volumen: ['Sube 0,25–0,5 kg por semana. Si subes más rápido, es más grasa que músculo.', 'Cada semana intenta una repetición más o un poco más de peso.'],
    mantener: ['Come cerca de lo que gastas y sigue entrenando: tu peso se queda y tu cuerpo mejora poco a poco.', 'Pésate 2–3 veces por semana; si el promedio se mueve más de 1 kg, ajusta 150 kcal.'],
    bajar: ['Bajas más rápido, pero parte será músculo. Sigue con pesas 2–3 días para perder lo menos posible.', 'Camina 8.000–10.000 pasos al día: es lo que más ayuda sin cansarte.'],
  }[o.tipo];
  const caraTxt = 'No existe ejercicio que queme grasa solo de la cara (ni del abdomen): la grasa baja en todo el cuerpo a la vez. La cara suele afinarse cuando bajas tu grasa total. Ayuda: déficit de calorías, dormir bien, menos sal y alcohol (retienen líquido y la cara se ve más llena) y tomar agua.';
  abrePanel(t[1], `
    <div class="h-meta-hero"><b>${r0(m.kcal)} kcal al día</b><small>${m.prot} g proteína · ${m.carb} g carbohidratos · ${m.grasa} g grasa${m.gasto ? ` · gastas ~${r0(m.gasto)}` : ''}</small></div>
    <section class="grupo"><h3>Tu plan</h3>${base.map(x => `<article class="tarjeta h-paso">${icoSvg('check')}<div><p>${x}</p></div></article>`).join('')}
      <article class="tarjeta h-paso">${icoSvg('drumstick')}<div><b>${m.prot} g de proteína al día</b><p>Repartida en 3 o 4 comidas. Es lo que más protege y construye músculo.</p></div></article></section>
    ${focos.length ? `<section class="grupo"><h3>Tus prioridades</h3>${focos.map(f => f[2] ? (() => { const n = seriesSemana(f[2]), ej = ejParaFoco(f[2]);
      return `<article class="tarjeta c-foco"><div class="h-fila-tit"><b>${f[1]}</b><span>${n} de 14–20 series esta semana</span></div>
        <p class="sub">Para que crezca más: 14 a 20 series por semana, repartidas en 2 o 3 días, entre 6 y 15 repeticiones cerca del fallo. Los demás músculos con 8–10 series les basta.</p>
        ${ej.length ? `<ul class="h-lista">${ej.map(id => `<li><button class="h-ej" data-cej="${id}">${gFoto(id, 'g-mini')}<span><b>${esc(EJI[id].n)}</b><small>Toca para ver cómo se hace</small></span></button></li>`).join('')}</ul>` : ''}</article>`; })()
      : `<article class="tarjeta c-foco"><div class="h-fila-tit"><b>${f[1]}</b></div><p class="sub">${caraTxt}</p></article>`).join('')}</section>` : ''}
    ${tarjetaMedidas()}
    <button class="enlace" data-c="objetivoEdit">Cambiar mi objetivo</button>`, c => {
    c.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.cej) detalle(b.dataset.cej);
      else if (b.dataset.c === 'objetivoEdit') hojaObjetivo();
      else if (b.dataset.c === 'medida') hojaMedida(() => { cierraPanel(); planObjetivo(); });
    };
  });
}
/* medidas opcionales: cintura, brazo, pierna… para ver la recomposición */
const MEDIDAS = [['cin', 'Cintura'], ['cad', 'Cadera'], ['pec', 'Pecho'], ['bra', 'Brazo'], ['mus', 'Muslo'], ['cue', 'Cuello']];
function tarjetaMedidas() {
  const l = G.medidas || [], u = l[l.length - 1], p = l[0];
  return `<section class="grupo"><h3>${icoSvg('ruler')} Medidas</h3><p class="sub">Si ganas músculo y pierdes grasa, la báscula casi no se mueve: la cinta métrica sí.</p>
    ${u ? `<div class="c-medidas">${MEDIDAS.filter(([k]) => u[k]).map(([k, n]) => { const d = p && p !== u && p[k] ? u[k] - p[k] : 0;
      return `<div><small>${n}</small><b>${coma(u[k])} cm</b>${d ? `<em class="${d < 0 ? 'baja' : 'sube'}">${d > 0 ? '+' : ''}${coma(d.toFixed(1))}</em>` : ''}</div>`; }).join('')}</div><small class="sub">Última: ${fechaLarga(u.f)}${p !== u ? ' · cambio desde ' + fechaLarga(p.f).toLowerCase() : ''}</small>` : ''}
    <button class="btn btn-claro ancho" data-c="medida">Anotar medidas</button></section>`;
}
function hojaMedida(luego) {
  const u = (G.medidas || []).slice(-1)[0] || {};
  abreHoja(`<h2>Mis medidas de hoy</h2><p class="sub">En centímetros. Llena solo las que quieras.</p>
    <div class="dos">${MEDIDAS.map(([k, n]) => `<label class="campo"><span>${n}</span><input inputmode="decimal" data-me="${k}" placeholder="${u[k] ? coma(u[k]) : ''}"></label>`).join('')}</div>
    <div class="pie"><button class="btn btn-tinta" id="meOk">Guardar</button></div>`, h => {
    $('meOk').onclick = () => { const x = { f: hoyF() }; h.querySelectorAll('[data-me]').forEach(i => { const v = parseFloat(i.value.replace(',', '.')); if (v > 5 && v < 300) x[i.dataset.me] = v; });
      if (Object.keys(x).length < 2) return toast('Escribe al menos una medida');
      G.medidas = (G.medidas || []).filter(z => z.f !== x.f).concat(x).sort((a, b) => a.f < b.f ? -1 : 1); gGuardar(); cierraHoja(); toast('Medidas guardadas'); luego && luego(); };
  });
}

/* ---------- historial de peso ---------- */
function tarjetaPeso() {
  const l = G.peso.slice().sort((a, b) => a[0] < b[0] ? -1 : 1), u = l[l.length - 1], antes = l.slice(-4, -1).reverse();
  const cuando = f => f === hoyF() ? 'hoy' : fechaLarga(f).toLowerCase();
  return `<button class="tarjeta c-peso" data-c="peso"><div class="h-fila-tit"><b>${icoSvg('scale')} Mi peso</b><span>${u && u[0] === hoyF() ? 'Ver todo' : 'Anotar'} <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
    ${u ? `<div class="c-pesos"><div class="c-p-ult"><b>${gNum(aU(u[1]))}<small> ${gU()}</small></b><span>${cuando(u[0])}</span></div>
      ${antes.map(z => `<div class="c-p-ant"><b>${gNum(aU(z[1]))}</b><span>${cuando(z[0])}</span></div>`).join('')}</div>`
      : '<p class="sub">Anota tu peso para ver tu progreso.</p>'}</button>`;
}
function pesoHist() {
  const html = () => {
    const l = G.peso.slice().sort((a, b) => a[0] < b[0] ? -1 : 1), u = l[l.length - 1], pri = l[0];
    const hace = dias => { const f = ymd(Date.now() - dias * DIA), x = l.filter(z => z[0] <= f).pop(); return x && u && x !== u ? u[1] - x[1] : null; };
    const cambio = (t, v) => `<div><small>${t}</small><b class="${v == null ? '' : v < 0 ? 'baja' : 'sube'}">${v == null ? '—' : (v > 0 ? '+' : '') + coma(aU(v).toFixed(1)) + ' ' + gU()}</b></div>`;
    const hoyYa = u && u[0] === hoyF();
    return `${hoyYa ? `<div class="c-hoyp"><small>Hoy pesas</small><b>${gPeso(u[1])}</b><button class="enlace" data-pe="${u[0]}">Corregir</button></div>
        <details class="c-otro"><summary>Anotar el peso de otro día</summary>${entradaPeso(false)}</details>`
      : `<h3 class="c-tit-p">Anota tu peso de hoy</h3>${entradaPeso(true)}`}
      ${resumenPeso(l)}
      ${l.length > 1 ? `<h3 class="c-tit-p">Cómo ha cambiado</h3>${grafica(l.map(([f, kg]) => [new Date(f + 'T12:00').getTime(), kg]), { etiqueta: 'Peso', tocable: true })}` : ''}
      <p class="sub">Pésate en la mañana, después del baño, y mira la tendencia: el peso sube y baja 1–2 kg de un día a otro por agua y comida.</p>
      <div id="pesoAmigos">${pesoAmigosHtml()}</div>
      <section class="grupo"><h3>Historial (${l.length})</h3><ul class="lista c-hist">${l.slice().reverse().map((z, i, a) => { const prev = a[i + 1], d = prev ? z[1] - prev[1] : 0;
        return `<li class="fila"><div class="txt"><b>${gPeso(z[1])}</b><small>${fechaLarga(z[0])}${prev ? ` · <span class="${d < 0 ? 'baja' : d > 0 ? 'sube' : ''}">${d > 0 ? '+' : ''}${coma(aU(d).toFixed(1))}</span>` : ''}</small></div>
          <button class="ico" data-pe="${z[0]}" aria-label="Editar">${icoSvg('lapiz')}</button><button class="ico" data-pb="${z[0]}" aria-label="Borrar">${icoSvg('basura')}</button></li>`; }).join('') || '<li class="sub">Todavía no anotas tu peso.</li>'}</ul></section>`;
  };
  abrePanel('Mi peso', html, c => {
    publicar(pintaPesoAmigos);   // trae lo último de los amigos
    const re = () => { const el = $('pCuerpo'); if (el) el.innerHTML = html(); };
    c.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'cpOk') { const v = parseFloat($('cpV').value.replace(',', '.')), f = $('cpF').value || hoyF(); if (!(v > 20 && v < 700)) return $('cpV').focus();
        ponPeso(f, deU(v)); toast('Peso anotado'); re(); }
      else if (b.dataset.pe) { const f = b.dataset.pe, z = G.peso.find(x => x[0] === f);
        abreHoja(`<h2>${fechaLarga(f)}</h2><label class="campo"><span>Peso (${gU()})</span><input id="peV" type="number" inputmode="decimal" step="0.1" value="${gNum(aU(z[1]))}"></label>
          <div class="pie"><button class="btn btn-tinta" id="peOk">Guardar</button></div>`, () => { $('peOk').onclick = () => { const v = parseFloat($('peV').value.replace(',', '.')); if (!(v > 20)) return; ponPeso(f, deU(v)); cierraHoja(); re(); }; }); }
      else if (b.dataset.pb) { const f = b.dataset.pb;
        abreHoja(`<h2>¿Borrar el peso del ${fechaLarga(f).toLowerCase()}?</h2><div class="pie"><button class="btn btn-claro" id="pbNo">Cancelar</button><button class="btn btn-rojo" id="pbSi">Borrar</button></div>`, () => {
          $('pbNo').onclick = cierraHoja; $('pbSi').onclick = () => { G.peso = G.peso.filter(x => x[0] !== f); const u = G.peso.slice().sort((a, b) => a[0] < b[0] ? -1 : 1).pop(); if (u) G.perfil.peso = u[1]; gGuardar(); cierraHoja(); re(); }; }); }
    };
  });
}
function entradaPeso(hoy) {
  return `<div class="g-fila-in c-peso-in"><input id="cpV" type="number" inputmode="decimal" step="0.1" placeholder="Peso (${gU()})">${hoy ? `<input id="cpF" type="hidden" value="${hoyF()}">` : `<input id="cpF" type="date" value="${ymd(Date.now() - DIA)}" max="${hoyF()}">`}<button class="btn btn-tinta" id="cpOk">Anotar</button></div>`;
}
/* el proceso explicado con palabras: de dónde empezaste, dónde vas y hacia dónde va la semana */
function resumenPeso(l) {
  if (!l.length) return '';
  const u = l[l.length - 1], pri = l[0], kg = v => coma(aU(v).toFixed(1)) + ' ' + gU();
  const prom = (de, a) => { const x = l.filter(z => z[0] > ymd(Date.now() - de * DIA) && z[0] <= ymd(Date.now() - a * DIA)); return x.length ? x.reduce((t, z) => t + z[1], 0) / x.length : null; };
  const esta = prom(7, -1), pasada = prom(14, 7), tot = u[1] - pri[1];
  const obj = G.metas && G.metas.peso, falta = obj ? obj - u[1] : null;
  const fila = (ico, t, x) => `<li>${icoSvg(ico)}<p>${t}${x ? `<small>${x}</small>` : ''}</p></li>`;
  const filas = [];
  if (pri !== u) filas.push(fila(Math.abs(tot) < 0.3 ? 'igual' : tot < 0 ? 'baja' : 'sube',
    Math.abs(tot) < 0.3 ? `Estás igual que al empezar: <b>${kg(u[1])}</b>` : `${tot < 0 ? 'Has bajado' : 'Has subido'} <b>${kg(Math.abs(tot))}</b> desde que empezaste`,
    `Empezaste con ${kg(pri[1])} el ${fechaLarga(pri[0]).toLowerCase()} y ahora tienes ${kg(u[1])}.`));
  else filas.push(fila('nuevo', `Tu primer registro: <b>${kg(u[1])}</b>`, 'Anota tu peso 2 o 3 veces por semana para ver cómo cambias.'));
  if (esta != null && pasada != null) { const d = esta - pasada;
    filas.push(fila(Math.abs(d) < 0.2 ? 'igual' : d < 0 ? 'baja' : 'sube', Math.abs(d) < 0.2 ? 'Esta semana vas <b>estable</b>' : `Esta semana vas <b>${kg(Math.abs(d))} ${d < 0 ? 'abajo' : 'arriba'}</b>`,
      `Promedio de esta semana ${kg(esta)}; la semana pasada ${kg(pasada)}. El promedio dice más que un solo día.`)); }
  if (falta != null && Math.abs(falta) >= 0.1) filas.push(fila('diana', `Te faltan <b>${kg(Math.abs(falta))}</b> para tu meta de ${kg(obj)}`));
  return `<ul class="c-proceso">${filas.join('')}</ul>`;
}
function ponPeso(f, kg) {
  G.peso = G.peso.filter(z => z[0] !== f); G.peso.push([f, kg]); G.peso.sort((a, b) => a[0] < b[0] ? -1 : 1);
  G.perfil.peso = G.peso[G.peso.length - 1][1]; gGuardar();
}

/* ---------- alimentación ---------- */
function tarjetaComida() {
  const m = metasDia(), t = totalDia(hoyF()); if (!m) return '';
  const barra = (n, v, meta, cls) => `<div class="c-mac ${cls}"><small>${n}</small><i><em style="width:${Math.min(100, v / Math.max(1, meta) * 100)}%"></em></i><b>${r0(v)}/${meta} g</b></div>`;
  const pct = Math.min(100, t.k / m.kcal * 100), quedan = m.kcal - t.k;
  return `<button class="tarjeta c-comida" data-c="comida"><div class="h-fila-tit"><b>${icoSvg('utensils')} Alimentación de hoy</b><span>Anotar <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
    <div class="c-kcal"><div class="c-anillo" style="--p:${pct}"><b>${r0(Math.abs(quedan))}</b><small>${quedan >= 0 ? 'kcal quedan' : 'kcal de más'}</small></div>
      <div class="c-macs">${barra('Proteína', t.p, m.prot, 'p')}${barra('Carbohidratos', t.c, m.carb, 'c')}${barra('Grasa', t.f, m.grasa, 'g')}</div></div></button>`;
}
function comida(f0) {
  let f = f0 || hoyF();
  const html = () => {
    const m = metasDia(), d = diaComida(f) || {}, t = totalDia(f);
    const sem = [...Array(7)].map((_, i) => { const x = ymd(Date.now() - (6 - i) * DIA); return [x, totalDia(x).k]; }), mx = Math.max(m.kcal, ...sem.map(x => x[1]));
    return `<div class="c-fecha"><button class="ico" data-cf="-1" aria-label="Día anterior"><svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button><b>${f === hoyF() ? 'Hoy' : fechaLarga(f)}</b>
        <button class="ico" data-cf="1" ${f >= hoyF() ? 'disabled' : ''} aria-label="Día siguiente"><svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></div>
      <div class="c-resumen"><div><b>${r0(t.k)}</b><small>de ${r0(m.kcal)} kcal</small></div><div><b>${r0(t.p)} g</b><small>proteína / ${m.prot}</small></div><div><b>${r0(t.c)} g</b><small>carbos / ${m.carb}</small></div><div><b>${r0(t.f)} g</b><small>grasa / ${m.grasa}</small></div></div>
      <p class="sub c-de">Objetivo calculado para ${esc(m.de)}.</p>
      ${TIEMPOS.map(([k, n, ic]) => { const l = d[k] || [], s = sumaM(l.map(x => macros(x.i, x.g)));
        return `<section class="tarjeta c-tiempo"><div class="h-fila-tit"><b>${icoSvg(ic)} ${n}</b><span>${r0(s.k)} kcal</span></div>
          ${l.length ? `<ul class="c-items">${l.map((x, j) => { const a = alimento(x.i), mm = macros(x.i, x.g); return a ? `<li><button data-ci="${k}:${j}"><span class="c-ico">${icoSvg(a[1])}</span><span><b>${esc(a[0])}</b><small>${porcionTxt(a, x.g)} · ${r0(mm.p)} g prot</small></span><em>${r0(mm.k)}</em></button></li>` : ''; }).join('')}</ul>` : ''}
          <button class="enlace" data-cadd="${k}">+ Agregar a ${n.toLowerCase()}</button></section>`; }).join('')}
      <section class="grupo"><h3>Últimos 7 días</h3><div class="c-semana">${sem.map(([x, k]) => `<div class="${x === f ? 'on' : ''}"><i style="height:${k / mx * 100}%" class="${k > m.kcal * 1.08 ? 'mas' : ''}"></i><small>${['D', 'L', 'M', 'M', 'J', 'V', 'S'][new Date(x + 'T12:00').getDay()]}</small></div>`).join('')}</div>
        <p class="sub">La línea es tu meta de ${r0(m.kcal)} kcal.</p></section>
      <p class="c-fuente">Datos: USDA FoodData Central (valores aproximados).</p>`;
  };
  abrePanel('Alimentación', html, c => {
    const re = () => { const el = $('pCuerpo'); if (el) el.innerHTML = html(); };
    c.onclick = e => { const b = e.target.closest('button'); if (!b) return; const ds = b.dataset;
      if (ds.cf) { const n = ymd(new Date(f + 'T12:00').getTime() + +ds.cf * DIA); if (n <= hoyF()) { f = n; re(); } }
      else if (ds.cadd) buscarComida(ds.cadd, i => hojaCantidad(i, null, g => { diaComida(f, true)[ds.cadd].push({ i, g }); gGuardar(); re(); toast('Agregado'); }));
      else if (ds.ci) { const [k, j] = ds.ci.split(':'), x = diaComida(f)[k][+j];
        hojaCantidad(x.i, x.g, g => { x.g = g; gGuardar(); re(); }, () => { diaComida(f)[k].splice(+j, 1); gGuardar(); re(); }); }
    };
  });
}
const porcionTxt = (a, g) => { const n = g / a[3]; return Math.abs(n - Math.round(n)) < 0.01 && n >= 1 ? `${Math.round(n)} × ${a[2]}` : `${r0(g)} g`; };
function buscarComida(tiempo, alElegir) {
  const recientes = []; Object.keys(G.comida || {}).sort().reverse().slice(0, 14).forEach(f => TIEMPOS.forEach(([k]) => (G.comida[f][k] || []).forEach(x => { if (!recientes.includes(x.i)) recientes.push(x.i); })));
  const todos = COMIDA.map((_, i) => i).concat((G.comidaPropia || []).map((_, i) => 'p' + i));
  const sinTilde = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const fila = i => { const a = alimento(i); return `<li><button data-ali="${i}"><span class="c-ico">${icoSvg(a[1])}</span><span><b>${esc(a[0])}</b><small>${a[2]} (${a[3]} g) · ${r0(a[4] * a[3] / 100)} kcal · ${r0(a[5] * a[3] / 100)} g prot</small></span></button></li>`; };
  const lista = q => { const t = sinTilde(q.trim());
    if (!t) return (recientes.length ? `<h3 class="k-h3">Recientes</h3><ul class="c-items">${recientes.slice(0, 8).map(fila).join('')}</ul>` : '') + `<h3 class="k-h3">Todos</h3><ul class="c-items">${todos.map(fila).join('')}</ul>`;
    const r = todos.filter(i => sinTilde(alimento(i)[0]).includes(t)); return r.length ? `<ul class="c-items">${r.map(fila).join('')}</ul>` : `<p class="sub">No está "${esc(q)}". Créalo abajo con los datos de la etiqueta.</p>`; };
  abrePanel('Buscar alimento', `<div class="c-buscar">${icoSvg('buscar')}<input id="cbQ" placeholder="Pollo, arroz, huevo, plátano…" autocomplete="off"></div>
    <div id="cbL">${lista('')}</div><button class="btn btn-claro ancho" id="cbNuevo">+ Crear un alimento propio</button>`, c => {
    $('cbQ').oninput = () => { $('cbL').innerHTML = lista($('cbQ').value); };
    c.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ali != null) { const i = /^\d+$/.test(b.dataset.ali) ? +b.dataset.ali : b.dataset.ali; cierraPanel(); alElegir(i); }
      else if (b.id === 'cbNuevo') hojaPropio(i => { cierraPanel(); alElegir(i); });
    };
  });
}
function hojaCantidad(i, gIni, alGuardar, alBorrar) {
  const a = alimento(i); let modo = gIni && Math.abs(gIni / a[3] - Math.round(gIni / a[3])) > 0.01 ? 'g' : 'p';
  let val = gIni ? (modo === 'p' ? gIni / a[3] : gIni) : 1;
  const gramos = () => modo === 'p' ? val * a[3] : val;
  const info = () => { const m = macros(i, gramos()); return `<div class="c-resumen"><div><b>${r0(m.k)}</b><small>kcal</small></div><div><b>${coma(m.p.toFixed(1))} g</b><small>proteína</small></div><div><b>${coma(m.c.toFixed(1))} g</b><small>carbos</small></div><div><b>${coma(m.f.toFixed(1))} g</b><small>grasa</small></div></div>`; };
  abreHoja(`<div class="h-hoja-top"><span class="c-ico grande">${icoSvg(a[1])}</span><div><h2>${esc(a[0])}</h2><p class="sub">Por 100 g: ${r0(a[4])} kcal · ${coma(a[5])} g proteína${a[8] ? ' · ' + coma(a[8]) + ' g fibra' : ''}</p></div></div>
    <div class="chips" id="cqM"><button class="chip${modo === 'p' ? ' on' : ''}" data-m="p">Porciones<small>${esc(a[2])} = ${a[3]} g</small></button><button class="chip${modo === 'g' ? ' on' : ''}" data-m="g">Gramos</button></div>
    <div class="c-cant"><button class="ico" id="cqMenos" aria-label="Menos">${icoSvg('minus')}</button><input id="cqV" inputmode="decimal" value="${gNum(val)}"><button class="ico" id="cqMas" aria-label="Más">${icoSvg('plus')}</button></div>
    <div id="cqI">${info()}</div>
    <div class="pie">${alBorrar ? '<button class="btn btn-rojo" id="cqB">Quitar</button>' : ''}<button class="btn btn-tinta" id="cqOk">${alBorrar ? 'Guardar' : 'Agregar'}</button></div>`, h => {
    const pon = () => { $('cqV').value = gNum(val); $('cqI').innerHTML = info(); };
    $('cqV').oninput = () => { val = parseFloat($('cqV').value.replace(',', '.')) || 0; $('cqI').innerHTML = info(); };
    $('cqMenos').onclick = () => { val = Math.max(0, val - (modo === 'p' ? 0.5 : 10)); pon(); };
    $('cqMas').onclick = () => { val += modo === 'p' ? 0.5 : 10; pon(); };
    $('cqM').onclick = e => { const b = e.target.closest('[data-m]'); if (!b || b.dataset.m === modo) return; const g = gramos(); modo = b.dataset.m; val = modo === 'p' ? +(g / a[3]).toFixed(2) : Math.round(g);
      h.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x === b)); pon(); };
    if ($('cqB')) $('cqB').onclick = () => { cierraHoja(); alBorrar(); };
    $('cqOk').onclick = () => { const g = gramos(); if (!(g > 0 && g < 5000)) return toast('Revisa la cantidad'); cierraHoja(); alGuardar(Math.round(g * 10) / 10); };
  });
}
const ICONOS_COMIDA = ['utensils', 'drumstick', 'beef', 'fish', 'egg', 'milk', 'wheat', 'salad', 'apple', 'banana', 'carrot', 'sandwich', 'pizza', 'hamburger', 'soup', 'coffee', 'cup-soda', 'cookie', 'cake-slice', 'nut'];
function hojaPropio(alCrear) {
  let ic = 'utensils';
  abreHoja(`<h2>Alimento propio</h2><p class="sub">Copia los datos de la etiqueta (por porción).</p>
    <label class="campo"><span>Nombre</span><input id="apN" maxlength="40" placeholder="Ej: Arepa de mi casa"></label>
    <div class="dos"><label class="campo"><span>Porción</span><input id="apP" maxlength="20" placeholder="1 unidad"></label><label class="campo"><span>Gramos de la porción</span><input id="apG" inputmode="decimal" placeholder="100"></label></div>
    <div class="dos"><label class="campo"><span>Calorías</span><input id="apK" inputmode="decimal"></label><label class="campo"><span>Proteína (g)</span><input id="apPr" inputmode="decimal"></label>
      <label class="campo"><span>Carbohidratos (g)</span><input id="apC" inputmode="decimal"></label><label class="campo"><span>Grasa (g)</span><input id="apF" inputmode="decimal"></label></div>
    <div class="campo"><span>Ícono</span><div class="c-icos" id="apI">${ICONOS_COMIDA.map(n => `<button class="${n === ic ? 'on' : ''}" data-ic="${n}" aria-label="${n}">${icoSvg(n)}</button>`).join('')}</div></div>
    <div class="pie"><button class="btn btn-tinta" id="apOk">Crear</button></div>`, h => {
    $('apI').onclick = e => { const b = e.target.closest('[data-ic]'); if (!b) return; ic = b.dataset.ic; h.querySelectorAll('[data-ic]').forEach(x => x.classList.toggle('on', x === b)); };
    $('apOk').onclick = () => { const n = $('apN').value.trim(), g = parseFloat($('apG').value.replace(',', '.')) || 100, v = id => (parseFloat($(id).value.replace(',', '.')) || 0) * 100 / g;
      if (!n) return toast('Escribe el nombre'); if (!$('apK').value) return toast('Escribe las calorías');
      G.comidaPropia = G.comidaPropia || []; G.comidaPropia.push([n, ic, $('apP').value.trim() || 'porción', g, v('apK'), v('apPr'), v('apC'), v('apF'), 0, 0, 0]); gGuardar();
      cierraHoja(); alCrear('p' + (G.comidaPropia.length - 1)); };
  });
}

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-c]'); if (!b || b.closest('#hoja') || b.closest('#panel')) return;
  ({ comida: () => comida(), peso: pesoHist, objetivo: () => objetivo() ? planObjetivo() : hojaObjetivo() })[b.dataset.c]?.();
});
