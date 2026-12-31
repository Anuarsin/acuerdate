'use strict';
/* Gimnasio v2: anotar a tu ritmo (sin cronómetro), calendario con íconos, rutina semanal propia,
   evaluación de cada ejercicio, puntaje por músculo y meta de peso. Usa lo de gym.js (EJ, sugerir, historia…). */

// ---------- grupos musculares (lo que ves en el calendario y en la rutina) ----------
const GR = [
  ['pecho', 'Pecho', '', ['pec']], ['espalda', 'Espalda', '', ['dor', 'esp', 'lum', 'tra']], ['hombro', 'Hombros', '', ['hom', 'cue']],
  ['biceps', 'Bíceps', '', ['bic', 'ant']], ['triceps', 'Tríceps', '', ['tri']], ['pierna', 'Pierna', '', ['cua', 'fem', 'pan', 'adu', 'abu']],
  ['gluteo', 'Glúteos', '', ['glu']], ['abdomen', 'Abdomen', '', ['abd']], ['cardio', 'Cardio', '', []],
];
const GRI = {}; GR.forEach(g => { GRI[g[0]] = g; });
const icoG = g => icoMusculo(g, 'g-ico');
const musG = g => `<i class="h-mg">${icoG(g)}${GRI[g][1]}</i>`;   // músculo con su dibujo, siempre juntos
const grupoDeMus = m => (GR.find(g => g[3].includes(m)) || [])[0];
const grupoDeEj = id => { const e = EJI[id]; return e ? (e.c === 'cardio' ? 'cardio' : grupoDeMus(e.m[0])) : null; };
const DSEMG = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const diaSem = f => (new Date(f + 'T12:00').getDay() + 6) % 7;
const hoyF = () => ymd(Date.now());
const fechaLarga = f => { const t = new Date(f + 'T12:00'); return f === hoyF() ? 'Hoy' : f === ymd(Date.now() - DIA) ? 'Ayer' : DSEMG[diaSem(f)] + ' ' + t.getDate(); };
const coma = n => gNum(n).replace('.', ',');

// ---------- el registro de un día (una "sesión libre" por fecha: se puede anotar a cualquier hora) ----------
const sesDe = f => G.ses.filter(s => ymd(s.ini) === f);
function diaLibre(f, crear) {
  let s = G.ses.find(x => x.libre && ymd(x.ini) === f);
  if (!s && crear) {
    const ini = f === hoyF() ? Date.now() : new Date(f + 'T12:00').getTime();
    s = { id: 'd' + f.replace(/-/g, '') + gUid().slice(-3), ini, fin: ini, nom: '', ej: [], cardio: [], libre: true, mus: [], quita: [] };
    G.ses.push(s); G.ses.sort((a, b) => b.ini - a.ini);
  }
  return s;
}
const hayAlgo = s => !!s && !!(s.ej.length || (s.mus || []).length || (s.cardio || []).length);
function cierraDia(s) {   // calcula nombre, calorías y volumen; borra el día si quedó vacío
  s.ej = s.ej.filter(x => x.s.length); s.mus = s.mus || []; s.quita = s.quita || [];
  if (!s.ej.length && !(s.cardio || []).length && !s.mus.length && !s.quita.length) { G.ses.splice(G.ses.indexOf(s), 1); return; }
  if (!hayAlgo(s)) delete s.listo;
  const series = s.ej.reduce((t, x) => t + x.s.length, 0), minC = (s.cardio || []).reduce((t, c) => t + c.min, 0);
  if (ymd(s.ini) === hoyF()) s.fin = Math.max(s.fin || 0, Date.now());
  s.min = Math.round(series * 3 + minC);   // ~3 min por serie con descanso
  s.kcal = Math.round(kcalFuerza(series * 3) + (s.cardio || []).reduce((t, c) => t + c.kcal, 0));
  s.vol = Math.round(s.ej.reduce((t, x) => t + x.s.reduce((u, z) => u + (z.kg || 0) * z.r, 0), 0));
  s.nom = s.ej.length ? nombreAuto(s.ej) : (s.cardio || []).length ? 'Cardio' : s.mus.map(g => GRI[g][1]).join(', ');
}
/* grupos que se hicieron un día (ejercicios + marcados a mano + cardio) */
function gruposDia(f) {
  const set = new Set();
  for (const s of sesDe(f)) { (s.ej || []).forEach(x => { const g = grupoDeEj(x.id); if (g) set.add(g); }); (s.mus || []).forEach(g => set.add(g)); if ((s.cardio || []).length) set.add('cardio'); }
  return GR.map(g => g[0]).filter(g => set.has(g));
}
const fueAlGym = f => gruposDia(f).length > 0;
/* lo que toca un día: por semana, el plan de ese día; por orden, el asignado a ese día o el siguiente de la lista */
const planDe = f => {
  if (G.rutModo !== 'orden') return (G.plan || {})[diaSem(f)] || null;
  const c = G.ciclo || [], s = diaLibre(f); if (!c.length) return null;
  if (s && s.rut != null) return c[s.rut] ? Object.assign({ i: s.rut }, c[s.rut]) : null;
  if (f < hoyF()) return null;
  const i = proximoCiclo(f); return Object.assign({ i }, c[i]);
};

/* sugerencia con lo que había ANTES de ese día (para que tu propio registro de hoy no la cambie) */
function sugerirAntes(id, f) {
  const bak = G.ses; G.ses = bak.filter(s => ymd(s.ini) < f);
  try { return sugerir(id); } finally { G.ses = bak; }
}

// ---------- estándares de fuerza (1RM ÷ peso corporal; mancuernas: por mancuerna). Aproximados ----------
//            clave: [nombre corto, grupo, hombres [principiante…élite], mujeres, ejercicios que cuentan]
const EST = {
  banca: ['Press de banca', 'pecho', [.5, .75, 1, 1.5, 2], [.25, .5, .75, 1, 1.25], ['Barbell_Bench_Press_-_Medium_Grip', 'Smith_Machine_Bench_Press', 'Machine_Bench_Press']],
  inclinado: ['Press inclinado mancuernas', 'pecho', [.17, .3, .45, .65, .85], [.08, .15, .25, .4, .55], ['Incline_Dumbbell_Press']],
  pmanc: ['Press con mancuernas', 'pecho', [.2, .35, .5, .75, 1], [.1, .2, .3, .45, .6], ['Dumbbell_Bench_Press']],
  fondos: ['Fondos', 'triceps', 'r', 'r', ['Dips_-_Triceps_Version', 'Dips_-_Chest_Version']],
  flexiones: ['Flexiones', 'pecho', 'r', 'r', ['Pushups']],
  sentadilla: ['Sentadilla', 'pierna', [.75, 1.25, 1.5, 2.25, 2.75], [.5, .75, 1.25, 1.5, 2], ['Barbell_Squat', 'Barbell_Full_Squat']],
  prensa: ['Prensa', 'pierna', [1, 1.75, 2.5, 3.5, 4.5], [.6, 1.1, 1.8, 2.6, 3.5], ['Leg_Press']],
  extension: ['Extensión de piernas', 'pierna', [.5, .8, 1.15, 1.6, 2], [.3, .55, .85, 1.2, 1.6], ['Leg_Extensions']],
  femoral: ['Curl femoral', 'pierna', [.3, .5, .75, 1, 1.35], [.2, .35, .55, .8, 1.05], ['Lying_Leg_Curls', 'Seated_Leg_Curl']],
  muerto: ['Peso muerto', 'espalda', [1, 1.5, 2, 2.5, 3], [.5, 1, 1.25, 1.75, 2.5], ['Barbell_Deadlift']],
  jalon: ['Jalón al pecho', 'espalda', [.5, .75, 1, 1.25, 1.6], [.3, .45, .65, .9, 1.15], ['Wide-Grip_Lat_Pulldown']],
  remo: ['Remo con barra', 'espalda', [.5, .75, 1, 1.5, 1.75], [.25, .4, .65, .9, 1.2], ['Bent_Over_Barbell_Row']],
  remopolea: ['Remo en polea', 'espalda', [.5, .75, 1, 1.35, 1.75], [.3, .45, .65, .9, 1.2], ['Seated_Cable_Rows']],
  dominadas: ['Dominadas', 'espalda', 'r', 'r', ['Pullups']],
  militar: ['Press militar', 'hombro', [.35, .55, .8, 1.05, 1.35], [.2, .35, .5, .75, 1], ['Standing_Military_Press']],
  pmhombro: ['Press de hombro mancuernas', 'hombro', [.15, .25, .4, .55, .75], [.08, .15, .25, .35, .5], ['Dumbbell_Shoulder_Press', 'Seated_Dumbbell_Press']],
  laterales: ['Elevaciones laterales', 'hombro', [.05, .1, .2, .3, .4], [.03, .06, .12, .2, .3], ['Side_Lateral_Raise']],
  curlbarra: ['Curl con barra', 'biceps', [.2, .4, .6, .85, 1.15], [.1, .2, .35, .5, .7], ['Barbell_Curl', 'EZ-Bar_Curl']],
  curlmanc: ['Curl con mancuerna', 'biceps', [.1, .2, .3, .45, .6], [.05, .1, .2, .3, .4], ['Dumbbell_Bicep_Curl', 'Hammer_Curls']],
  polea: ['Extensión en polea', 'triceps', [.25, .5, .75, 1, 1.4], [.15, .3, .5, .7, 1], ['Triceps_Pushdown', 'Triceps_Pushdown_-_Rope_Attachment']],
  hipthrust: ['Hip thrust', 'gluteo', [.75, 1.25, 1.75, 2.5, 3.25], [.5, 1, 1.5, 2.25, 3], ['Barbell_Hip_Thrust']],
};
// con el propio cuerpo: repeticiones seguidas (si agregas lastre, se convierte a repeticiones equivalentes)
const EST_R = { fondos: [[2, 8, 18, 28, 38], [1, 4, 10, 18, 26]], flexiones: [[5, 15, 30, 45, 60], [2, 8, 18, 30, 42]], dominadas: [[1, 5, 11, 18, 25], [1, 2, 5, 10, 15]] };
const ESTI = {}; Object.keys(EST).forEach(k => EST[k][4].forEach(id => { ESTI[id] = k; }));
const NIVS = ['Principiante', 'Novato', 'Intermedio', 'Avanzado', 'Élite'];
const TITULOS = [[0, 'Recluta', 0], [20, 'Aprendiz', 1], [40, 'Guerrero', 2], [60, 'Bestia', 3], [80, 'Leyenda', 4]];
const titulo = p => TITULOS.filter(t => p >= t[0]).pop();
/* 0–100: principiante=20, novato=40, intermedio=60, avanzado=80, élite=100 (lineal entre medio y medio) */
function puntajeDe(v, tabla) {
  if (v <= 0) return 0;
  if (v < tabla[0]) return Math.round(v / tabla[0] * 20);
  for (let i = 0; i < 4; i++) if (v < tabla[i + 1]) return Math.round(20 * (i + 1) + 20 * (v - tabla[i]) / (tabla[i + 1] - tabla[i]));
  return 100;
}
const nivelDePuntaje = p => p < 20 ? 'Empezando' : NIVS[Math.min(4, Math.floor(p / 20) - 1)];
/* la mejor marca de una clave de estándar: { pts, valor, unidad, kg, r, id } */
function marcaEst(k, antesDe) {
  const p = G.perfil || {}, bw = p.peso || 70, mujer = p.sexo === 'm', E = EST[k];
  let mejor = null;
  for (const id of E[4]) {
    const m = mejorDe(id, antesDe); if (!m.e1 && !m.r) continue;
    let v, pts;
    if (E[2] === 'r') {   // repeticiones con el cuerpo (+ lastre)
      let r = 0; for (const s of G.ses) { if (antesDe && s.ini >= antesDe) continue; for (const e of s.ej || []) if (e.id === id) for (const x of e.s) if (x.r > 0) {
        const eq = x.kg ? Math.round(30 * ((bw + x.kg) * (1 + x.r / 30) / bw - 1)) : x.r; if (eq > r) r = eq; } }
      v = r; pts = puntajeDe(r, EST_R[k][mujer ? 1 : 0]);
    } else { v = m.e1 / bw; pts = puntajeDe(v, mujer ? E[3] : E[2]); }
    if (!mejor || pts > mejor.pts) mejor = { pts, valor: v, kg: m.kg, r: m.r, e1: m.e1, id, k };
  }
  return mejor;
}
/* puntaje por grupo muscular = su mejor ejercicio con estándar */
function puntajes() {
  const g = {}; let suma = 0, n = 0;
  for (const k in EST) { const m = marcaEst(k); if (!m) continue; const gr = EST[k][1]; if (!g[gr] || m.pts > g[gr].pts) g[gr] = m; }
  for (const k in g) { suma += g[k].pts; n++; }
  return { g, total: n ? Math.round(suma / n) : 0, n };
}
/* para un estándar: cuánto debe pesar el 1RM para el siguiente nivel, y su equivalente a 10 repeticiones */
function metaSiguiente(k, m) {
  const E = EST[k], p = G.perfil || {}, bw = p.peso || 70, tabla = p.sexo === 'm' ? E[3] : E[2];
  if (E[2] === 'r') { const t = EST_R[k][p.sexo === 'm' ? 1 : 0], i = t.findIndex(x => x > m.valor); return i < 0 ? null : { nom: NIVS[i], txt: `${t[i]} repeticiones seguidas` }; }
  const i = tabla.findIndex(x => x * bw > m.e1 + 0.01); if (i < 0) return null;
  const e1 = tabla[i] * bw, a10 = redondea(e1 / (1 + 10 / 30)), a5 = redondea(e1 / (1 + 5 / 30));
  return { nom: NIVS[i], txt: `${gPeso(a10)} × 10 o ${gPeso(a5)} × 5` };
}

// ---------- evaluación de un ejercicio después de anotarlo ----------
function evaluar(id, f) {
  const e = EJI[id], s = diaLibre(f), x = s && s.ej.find(z => z.id === id); if (!x) return '';
  const sets = x.s.filter(z => z.r > 0), ini = new Date(f + 'T00:00').getTime();
  const hoyE1 = Math.max(...sets.map(z => e1rm(z.kg || 0, z.r))), antes = mejorDe(id, ini);
  const prev = historia(id).find(h => ymd(h.ses.ini) < f), prevE1 = prev ? Math.max(...prev.sets.map(z => e1rm(z.kg || 0, z.r))) : 0;
  const conPeso = sets.some(z => z.kg > 0), vol = sets.reduce((t, z) => t + (z.kg || 0) * z.r, 0);
  const k = ESTI[id], m = k && marcaEst(k), sig = m && metaSiguiente(k, m), sg = sugerir(id);
  const pr = antes.e1 > 0 && hoyE1 > antes.e1 + 0.01;
  const dif = prevE1 > 0 ? (hoyE1 - prevE1) / prevE1 * 100 : null;
  const lineas = [];
  if (pr) lineas.push(['trofeo', `<b>¡Marca personal!</b> Tu mejor ${conPeso ? 'fuerza estimada' : 'resultado'} en este ejercicio.`]);
  else if (dif != null) lineas.push([dif > 0.5 ? 'sube' : dif < -3 ? 'baja' : 'igual', dif > 0.5 ? `<b>${coma(dif.toFixed(1))}% más fuerte</b> que la vez pasada (${fechaLarga(ymd(prev.ses.ini)).toLowerCase()}).`
    : dif < -3 ? `Un ${coma(Math.abs(dif).toFixed(1))}% menos que la vez pasada. Pasa: sueño, comida o cansancio. Si se repite 2 veces, descansa un día más.` : 'Igual que la vez pasada. Toca empujar 1 repetición más.']);
  else lineas.push(['nuevo', 'Primera vez que lo anotas: esta es tu base para comparar.']);
  if (m) lineas.push(['diana', `Nivel <b>${nivelDePuntaje(m.pts)}</b> (${m.pts}/100) para alguien de ${gPeso(G.perfil.peso)}${EST[k][2] === 'r' ? '' : `: levantas ${m.valor.toFixed(2).replace('.', ',')} veces tu peso`}.${sig ? ` Para <b>${sig.nom}</b>: ${sig.txt}.` : ' Estás en lo más alto de la tabla.'}`]);
  if (sg.txt) lineas.push(['flecha', `<b>Próxima vez:</b> ${esc(sg.txt)}`]);
  if (tiene('grasa') && conPeso) lineas.push(['llama', 'Como estás bajando de peso, mantener estos pesos ya es ganar: significa que conservas el músculo.']);
  return `<div class="h-eval">
    <div class="h-eval-cifras">${conPeso ? `<div><b>${gPeso(hoyE1)}</b><small>1RM estimado</small></div>` : `<div><b>${Math.max(...sets.map(z => z.r))}</b><small>mejor serie</small></div>`}
      <div><b>${sets.length}</b><small>${sets.length === 1 ? 'serie' : 'series'}</small></div>${vol ? `<div><b>${Math.round(aU(vol)).toLocaleString('es')}</b><small>${gU()} movidos</small></div>` : ''}</div>
    <ul>${lineas.map(([i, t]) => `<li>${icoSvg(i)}<p>${t}</p></li>`).join('')}</ul></div>`;
}

// =====================================================================
//  VISTA PRINCIPAL
// =====================================================================
function pintaGym() {
  if (!G) gLeer();
  G.plan = G.plan || {};
  const el = $('vGym');
  if (!G.perfil) { el.innerHTML = `<div class="vacio"><h2>Tu entrenador de bolsillo</h2><p>Anota tus pesos a tu ritmo, arma tu rutina, mira tu nivel por músculo y compite con tus amigos.</p>
    <div class="pie"><button class="btn btn-tinta" data-g="perfil">Empezar: mis datos</button></div></div>`; return; }
  gPasos();
  const f = hoyF(), inicio = inicioSemana();
  const dias = [...Array(7)].map((_, i) => { const d = ymd(inicio + i * DIA + 3600e3), gs = gruposDia(d);
    return `<span class="${gs.length ? 'ok' : ''}${d === f ? ' hoy' : ''}"><i>${gs.length ? gs.slice(0, 2).map(g => icoG(g)).join('') : new Date(d + 'T12:00').getDate()}</i>${['L', 'M', 'M', 'J', 'V', 'S', 'D'][i]}</span>`; }).join('');
  const nDias = [...Array(7)].filter((_, i) => fueAlGym(ymd(inicio + i * DIA + 3600e3))).length, metaSem = G.metas.semana || 3;
  el.innerHTML = `
    ${segmentos('gym', SEG_GYM, SEG.gym)}
    ${G.activa ? `<button class="g-continuar" data-g="continuar"><b>Tienes un entrenamiento en vivo abierto</b><span>${esc(G.activa.nom || 'Libre')}. Toca para seguir o terminarlo</span></button>` : ''}
    <article class="h-hoy" id="hHoy">${tarjetaDia(f)}</article>

    <button class="tarjeta h-semana" data-h="calendario">
      <div class="h-fila-tit"><b>Mi semana</b><span>${nDias} de ${metaSem} días <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
      <div class="h-dias">${dias}</div>
      ${resumenSemana()}${casaSemana()}
    </button>

    ${tarjetaPlan()}
    ${typeof tarjetaPeso === 'function' ? tarjetaPeso() : ''}
    ${G.metas.peso || typeof tarjetaPeso !== 'function' ? tarjetaMeta() : ''}
    <button class="tarjeta aj-fila g-progreso" data-g="progreso"><i>${icoDuo('progreso')}</i><span><b>Mi fuerza</b><small>Cómo vas en cada ejercicio</small></span>${icoFlecha()}</button>
    ${tarjetaMusculos()}
    <div id="hMarcas"></div>
    <article class="tarjeta g-pasos" id="gPasosCard">${tarjetaPasos()}</article>

    <div class="g-menu">
      ${[['biblio', 'ejercicios', 'Ejercicios', 'fotos y cómo se hacen'], ['cardio', 'cardio', 'Cardio', 'caminar, correr, bici'],
         ['calc', 'regla', 'Calculadoras', 'peso máximo, discos']]
        .map(([k, i, t, s]) => `<button data-${k === 'vivo' ? 'h' : 'g'}="${k}"><span class="g-menu-ico">${icoDuo(i)}</span><b>${t}</b><small>${s}</small></button>`).join('')}
    </div>

    ${typeof tarjetaRegalo === 'function' ? tarjetaRegalo() : ''}${typeof tarjetaPase === 'function' ? tarjetaPase() : ''}
    <div id="hAmigos">${typeof tarjetaAmigos === 'function' ? tarjetaAmigos() : ''}</div>
    ${typeof tarjetaAlbum === 'function' ? tarjetaAlbum() : ''}
    ${typeof tarjetaComida === 'function' ? tarjetaComida() : ''}
    ${typeof tarjetaObjetivo === 'function' ? tarjetaObjetivo() : ''}

    <div class="tarjeta aj-lista g-fin"><button class="aj-fila" data-g="perfil"><i>${icoDuo('user-circle')}</i><span><b>Mis datos</b><small>${gPeso(G.perfil.peso)}, ${G.perfil.altura} cm, ${objTexto()}</small></span>${icoFlecha()}</button>
      <button class="aj-fila" data-g="guia"><i>${icoDuo('lightbulb')}</i><span><b>Consejos para entrenar</b><small>Lo que dice la ciencia</small></span>${icoFlecha()}</button></div>
    <button class="enlace centro g-pers" data-aj-abrir="ver">Personalizar lo que veo</button>`;
}

/* la tarjeta de un día: lo anotado, lo que tocaba según tu rutina y botones para anotar */
function tarjetaDia(f, enPanel) {
  const s = diaLibre(f), otras = sesDe(f).filter(x => !x.libre), plan = planDe(f), quita = (s && s.quita) || [];
  const hechos = s ? s.ej : [], ids = hechos.map(x => x.id);
  const pasado = f < hoyF();
  const extra = G.repite && G.repite.f === f ? G.repite.ids : [];
  const listo = f === hoyF() && !!(s && s.listo) && hayAlgo(s);   // tocó "Ya terminé la rutina"
  const pendientes = pasado || listo ? [] : [...new Set([...(plan && plan.ej ? plan.ej : []), ...extra])].filter(id => EJI[id] && !ids.includes(id) && !quita.includes(id));
  const rep = !pasado && f === hoyF() && !hechos.length && !pendientes.length ? ultimoDia(plan) : null;
  const gs = gruposDia(f), marcados = (s && s.mus) || [];
  const fila = x => `<li><button class="h-ej" data-hej="${x.id}" data-f="${f}">${gFoto(x.id, 'g-mini')}<span><b>${esc(EJI[x.id] ? EJI[x.id].n : x.id)}</b>
      <span class="h-sets">${x.s.map(z => `<i>${z.kg ? coma(z.u === 'lb' ? z.kg * LB : z.kg) + ' ' + (z.u || 'kg') + ' × ' : ''}${z.r}${z.kg ? '' : ' reps'}</i>`).join('')}</span></span>${icoSvg('lapiz')}</button></li>`;
  return `
    <header class="h-hoy-top"><div>${f === hoyF() ? '' : '<small>Registro del día</small>'}
      <h2>${f === hoyF() ? 'Hoy' : fechaLarga(f)}${gs.length ? ' <span class="h-emo">' + gs.map(g => icoG(g)).join('') + '</span>' : ''}</h2></div>
      ${G.rutModo === 'orden' && (G.ciclo || []).length && f >= hoyF() || (s && s.rut != null) ? `<button class="h-toca h-rut" data-hrut="${f}">${plan ? letra(plan.i) + (plan.n ? ' · ' + esc(plan.n) : '') + ': ' + plan.mus.map(g => GRI[g][1]).join(' · ') : 'Elegir rutina'} ${icoSvg('repetir')}</button>`
        : plan && (plan.mus || []).length ? `<span class="h-toca">${plan.n ? esc(plan.n) : 'Toca'}: ${plan.mus.map(g => GRI[g][1]).join(' · ')}</span>` : plan && plan.descanso ? '<span class="h-toca">Día de descanso</span>' : ''}</header>
    ${f === hoyF() ? htmlReposo() : ''}
    ${marcados.length ? `<div class="h-marcados">${marcados.map(g => `<span>${icoG(g)} ${GRI[g][1]}</span>`).join('')}</div>` : ''}
    ${hechos.length ? `<ul class="h-lista">${hechos.map(fila).join('')}</ul>` : ''}
    ${otras.map(o => `<button class="h-otra" data-gses="${G.ses.indexOf(o)}">${icoSvg('reloj')} ${esc(o.nom || 'Entrenamiento en vivo')}: ${(o.ej || []).length} ejercicios, ${Math.round((o.fin - o.ini) / 60000)} min</button>`).join('')}
    ${s && (s.cardio || []).length ? `<div class="h-cardio">${s.cardio.map((c, i) => `<span>${icoSvg('cardio')} ${G_CI[c.a][1]} ${c.min} min · ${c.kcal} kcal <button data-hcq="${i}" data-f="${f}" aria-label="Quitar">×</button></span>`).join('')}</div>` : ''}
    ${casaDia(f)}
    ${pendientes.length ? `<p class="h-sub">${extra.length && !(plan && (plan.ej || []).length) ? (hechos.length ? 'Te falta' : 'Lo mismo que la última vez, con un poco más') : hechos.length ? 'Te falta de tu rutina' : G.rutModo === 'orden' ? 'Te toca ' + letra(plan.i) : 'Tu rutina de ' + DSEMG[diaSem(f)].toLowerCase()}</p>
      <ul class="h-lista pend">${pendientes.map(id => `<li><button class="h-ej" data-hej="${id}" data-f="${f}">${gFoto(id, 'g-mini')}<span><b>${esc(EJI[id].n)}</b><small>${primeraVez(id) ? 'Primera vez' : esc(conU(uPesas(), () => sugCorta(sugerirAntes(id, f))))}</small></span><em>Anotar</em></button>
        <button class="h-x" data-hquita="${id}" data-f="${f}" aria-label="No lo hice hoy">×</button></li>`).join('')}</ul>` : ''}
    ${rep ? `<button class="h-repite" data-hrepite="${rep.ses.id}">${icoSvg('nuevo')}<span><b>Repetir lo ${(fl => fl === 'ayer' ? 'de ayer' : 'del ' + fl)(fechaLarga(ymd(rep.ses.ini)).toLowerCase())}</b><small>${rep.ids.length} ${rep.ids.length === 1 ? 'ejercicio' : 'ejercicios'}: ${rep.ids.slice(0, 3).map(id => esc(EJI[id].n)).join(', ')}${rep.ids.length > 3 ? '…' : ''}. Con el peso para subir.</small></span></button>` : ''}
    ${!hechos.length && !pendientes.length && !gs.length && !rep && !casaDe(f).length ? `<p class="h-vacio">${f === hoyF() ? 'Cuando vayas al gym, anota aquí lo que levantas: a las 9 am, a las 9 pm o cuando quieras.' : 'Este día no anotaste nada.'}</p>` : ''}
    ${pasado ? `<button class="h-agregar" data-hnuevo="${f}" aria-label="Agregar un ejercicio a este día">${icoSvg('plus')}</button>` : listo ? rutinaLista(s, f) : `<div class="h-btns"><button class="btn btn-tinta" data-hnuevo="${f}">+ Anotar ejercicio</button>
      <button class="btn btn-claro" data-hmas="${f}" aria-label="Más: músculos, cardio o en casa">Más</button></div>${f === hoyF() && hayAlgo(s) ? `<button class="btn h-termine" data-hlisto="${f}">${icoSvg('check')} Ya terminé la rutina</button>` : ''}`}
    ${quita.length && !listo ? `<button class="enlace h-dev" data-hdev="${f}">Volver a mostrar ${quita.length === 1 ? '1 ejercicio quitado' : quita.length + ' ejercicios quitados'}</button>` : ''}
    ${s && (hechos.length || marcados.length || (s.cardio || []).length) ? `<button class="enlace rojo h-borrar" data-hborra="${f}">${icoSvg('basura')} Borrar todo lo de este día</button>` : ''}`;
}
/* hoy ya terminado: resumen de lo hecho y la salida por si faltaba algo */
function rutinaLista(s, f) {
  const n = s.ej.length, sets = s.ej.reduce((t, x) => t + x.s.length, 0);
  const datos = [n && `${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}`, sets && `${sets} ${sets === 1 ? 'serie' : 'series'}`].filter(Boolean).join(' · ');
  return `<div class="h-listo" role="status">${icoSvg('check')}<span><b>Rutina terminada</b>${datos ? `<small>${datos}</small>` : ''}</span><button data-hsigue="${f}">Seguir anotando</button></div>`;
}
function terminaRutina(f) {
  const s = diaLibre(f); if (!hayAlgo(s)) return;
  if (G.rutModo === 'orden' && s.rut == null) { const pl = planDe(f); if (pl) s.rut = pl.i; }   // para que la próxima vez toque la siguiente
  s.listo = Date.now(); reposo = null; tickReposo();
  cierraDia(s); gGuardar(); refrescaDia(f); toast('¡Rutina terminada!');
}
/* borrar un día completo, con doble confirmación */
function borrarDia(f) {
  const s = diaLibre(f); if (!s) return;
  const n = s.ej.length, sets = s.ej.reduce((t, x) => t + x.s.length, 0);
  abreHoja(`<h2>¿Borrar ${f === hoyF() ? 'lo de hoy' : fechaLarga(f).toLowerCase()}?</h2>
    <p class="sub">Se borran ${n ? `${n} ${n === 1 ? 'ejercicio' : 'ejercicios'} (${sets} series)` : 'los músculos marcados'}${(s.cardio || []).length ? ' y el cardio' : ''} de ese día.</p>
    <div class="pie"><button class="btn btn-claro" id="bdNo">Cancelar</button><button class="btn btn-rojo" id="bdSi">Sí, borrar</button></div>`, () => {
    $('bdNo').onclick = cierraHoja;
    $('bdSi').onclick = () => { cierraHoja(); setTimeout(() => abreHoja(`<h2>Confirma otra vez</h2>
      <p class="sub">Esto no se puede deshacer. Tus marcas y tu progreso de ese día desaparecen.</p>
      <div class="pie"><button class="btn btn-claro" id="bd2No">No, déjalo</button><button class="btn btn-rojo-lleno" id="bd2Si">Borrar para siempre</button></div>`, () => {
        $('bd2No').onclick = cierraHoja;
        $('bd2Si').onclick = () => { const i = G.ses.indexOf(diaLibre(f)); if (i >= 0) G.ses.splice(i, 1); gGuardar(); cierraHoja(); refrescaDia(f); toast('Día borrado'); };
      }), 220); };
  });
}
/* por orden: elegir qué día de la lista haces hoy */
function hojaRut(f) {
  const c = G.ciclo || [], s = diaLibre(f), act = planDe(f), sug = proximoCiclo(f);
  abreHoja(`<h2>¿Qué rutina haces ${f === hoyF() ? 'hoy' : 'ese día'}?</h2><p class="sub">Según tu orden te toca ${letra(sug)}. Elige otra si hoy cambias; la siguiente vez sigue desde la que hagas.</p>
    <div class="h-rutelige">${c.map((p, i) => `<button class="chip${act && act.i === i ? ' on' : ''}" data-ri="${i}"><b>${letra(i)}${p.n ? ' · ' + esc(p.n) : ''}</b><small>${p.mus.map(g => GRI[g][1]).join(', ')}${i === sug ? ' · te toca' : ''}</small></button>`).join('')}</div>
    ${s && s.rut != null ? '<button class="enlace" id="rtQuita">Quitar la asignación</button>' : ''}`, h => {
    h.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ri) { const x = diaLibre(f, true); x.rut = +b.dataset.ri; gGuardar(); cierraHoja(); refrescaDia(f); }
      else if (b.id === 'rtQuita') { const x = diaLibre(f); delete x.rut; cierraDia(x); gGuardar(); cierraHoja(); refrescaDia(f); }
    };
  });
}
function refrescaDia(f) {
  if ($('hHoy') && f === hoyF() && !pilaPanel.length) $('hHoy').innerHTML = tarjetaDia(f);
  else if ($('hDiaPanel')) $('hDiaPanel').innerHTML = tarjetaDia(f, true);
  else if (vista === 'gym' && !pilaPanel.length) pinta();
  if (typeof programaPublicar === 'function') programaPublicar();
}

/* la sugerencia en una línea: "Sube a 52.5 kg × 6", "52.5 kg × 7", "12 reps" o "Primera vez" */
function sugCorta(sg) {
  if (!sg || sg.r == null) return sg && sg.txt ? '' : '';
  const p = sg.kg > 0 ? `${coma(gNum(aU(sg.kg)))} ${gU()} × ${sg.r}` : `${sg.r} reps`;
  return (sg.sube ? 'Sube a ' : 'Meta: ') + p;
}
const primeraVez = id => !historia(id).length;

/* ---------- descanso entre series: arranca solo al anotar una serie ---------- */
let reposo = null, reposoReloj = 0;
function empiezaReposo(id) {
  if (G.sinReposo) return;
  const seg = descansoDe(EJI[id]); reposo = { fin: Date.now() + seg * 1000, total: seg };
  clearInterval(reposoReloj); reposoReloj = setInterval(tickReposo, 500); tickReposo();
}
const quedaReposo = () => reposo ? Math.max(0, Math.ceil((reposo.fin - Date.now()) / 1000)) : 0;
const htmlReposo = () => `<div class="h-reposo" data-reposo ${reposo ? '' : 'hidden'}><i style="width:${reposo ? 100 - quedaReposo() / reposo.total * 100 : 0}%"></i>
  <span>Descanso</span><b>${mmss(quedaReposo())}</b><button data-rep="-15" aria-label="15 segundos menos">−15</button><button data-rep="15" aria-label="15 segundos más">+15</button><button data-rep="0">Saltar</button></div>`;
/* switch para quien no quiere el tiempo entre series: sale donde se anotan y vale para todos los ejercicios */
const htmlSwReposo = () => `<div class="interruptor chico h-sw-reposo"><div><b>Tiempo de descanso</b><small>Cuenta solo al anotar cada serie</small></div><button type="button" class="sw" role="switch" aria-label="Tiempo de descanso entre series" aria-checked="${!G.sinReposo}" data-swreposo></button></div>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-swreposo]'); if (!b) return;
  G.sinReposo = !G.sinReposo; gGuardar(); b.setAttribute('aria-checked', !G.sinReposo);
  if (G.sinReposo) { reposo = null; tickReposo(); descanso = null; if ($('sDescanso')) $('sDescanso').hidden = true; }
});
function tickReposo() {
  const els = document.querySelectorAll('[data-reposo]');
  if (!reposo) { els.forEach(e => { e.hidden = true; }); clearInterval(reposoReloj); return; }
  const q = quedaReposo();
  els.forEach(e => { e.hidden = false; e.querySelector('b').textContent = mmss(q); e.querySelector('i').style.width = (100 - q / reposo.total * 100) + '%'; });
  if (q <= 0) { reposo = null; pita(); tickReposo(); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rep]'); if (!b || !reposo) return;
  const v = +b.dataset.rep; if (!v) reposo = null; else { reposo.fin += v * 1000; reposo.total = Math.max(15, reposo.total + v); }
  tickReposo();
});

/* el último día parecido (mismos músculos que te tocan hoy, o el último que entrenaste) para repetirlo con un poco más */
function ultimoDia(plan) {
  const mus = plan && (plan.mus || []).filter(g => GRI[g]);
  const cand = G.ses.filter(x => ymd(x.ini) < hoyF() && (x.ej || []).some(e => EJI[e.id] && e.s.length)).sort((a, b) => b.ini - a.ini);
  const ses = (mus && mus.length && cand.find(x => x.ej.some(e => EJI[e.id].m.some(m => mus.some(g => GRI[g][3].includes(m)))))) || cand[0];
  if (!ses) return null;
  return { ses, ids: [...new Set(ses.ej.filter(e => EJI[e.id] && e.s.length).map(e => e.id))] };
}

// ---------- anotar / editar un ejercicio de un día ----------
function hojaEj(id, f) {
  /* Se anota SERIE POR SERIE, como pasa en el gym: haces una serie, tocas "Anotar serie" y queda guardada al instante.
     Descansas, haces la siguiente y la anotas. Puedes cerrar la hoja cuando quieras: lo anotado ya está guardado. */
  const e = EJI[id];
  const ant = (historia(id).find(h => ymd(h.ses.ini) < f) || {}).sets || [];
  const item = () => { const s = diaLibre(f); return s && s.ej.find(x => x.id === id); };
  const hechas = () => (item() || {}).s || [];
  let u = uPesas(), sg = conU(u, () => sugerirAntes(id, f));
  let conPeso = e.e !== 'cuerpo' || hechas().some(z => z.kg > 0);
  let ed = -1, logroMeta = '';
  const enU = (kg, uu) => kg ? +gNum(uu === 'lb' ? kg * LB : kg) : '';
  // lo que se propone para la siguiente serie: lo mismo que la última de hoy; si no, la sugerencia o lo de la vez pasada
  const propuesta = () => {
    const h = hechas(), l = h[h.length - 1];
    if (l) return { v: enU(l.kg, l.u || u), u: l.u || u, r: l.r };
    const p = ant[0], kg = sg.kg != null && sg.kg > 0 ? sg.kg : p && p.kg;
    return { v: kg ? enU(kg, u) : '', u, r: sg.r || (p && p.r) || '' };
  };
  let fila = propuesta();
  const txtSerie = z => (z.kg ? `<b>${coma(enU(z.kg, z.u || 'kg'))}</b> ${z.u || 'kg'} <i>×</i> ` : '') + `<b>${z.r}</b> reps`;
  const antes = () => conU(u, () => { const c = primeraVez(id) ? '' : sugCorta(sg);
    return `<p class="h-antes">${c && !hechas().length ? `<b>${esc(c)}</b>` : ''}${ant.length ? `${c && !hechas().length ? ' · ' : ''}La vez pasada: ${ant.map(z => (z.kg ? coma(gNum(aU(z.kg))) + ' × ' : '') + z.r).join(', ')}${ant.some(z => z.kg) ? ' ' + u : ''}` : primeraVez(id) ? 'Primera vez: empieza liviano y busca una serie cómoda.' : ''}</p>`; });
  const lista = () => { const h = hechas();
    return h.length ? `<ol class="h-hechas">${h.map((z, i) => `<li class="${i === ed ? 'ed' : ''}"><button class="h-hecha" data-ed="${i}"><span class="h-n">${i + 1}</span><span class="h-st">${txtSerie(z)}</span>${icoSvg('lapiz')}</button>
      <button class="h-borra" data-b="${i}" aria-label="Borrar serie ${i + 1}">×</button></li>`).join('')}</ol>` : ''; };
  const entrada = () => { const n = ed >= 0 ? ed + 1 : hechas().length + 1;
    return `<div class="h-nueva"><p class="h-nueva-t">${ed >= 0 ? 'Corregir la serie ' + n : 'Serie ' + n}</p>
      ${conPeso ? `<div class="h-paso"><button type="button" class="h-pm" data-pm="v-" aria-label="Menos peso">−</button>
        <label class="h-in"><input inputmode="decimal" id="hV" value="${fila.v}" placeholder="Peso" aria-label="Peso"><button type="button" class="h-u" id="hU" aria-label="Cambiar entre kilos y libras">${fila.u}</button></label>
        <button type="button" class="h-pm" data-pm="v+" aria-label="Más peso">+</button></div><small class="h-conv" id="hConv"></small>` : '<p class="h-cuerpo">Con tu cuerpo</p>'}
      <div class="h-paso"><button type="button" class="h-pm" data-pm="r-" aria-label="Menos repeticiones">−</button>
        <label class="h-in r"><input inputmode="numeric" id="hR" value="${fila.r}" placeholder="Reps" aria-label="Repeticiones"><small>reps</small></label>
        <button type="button" class="h-pm" data-pm="r+" aria-label="Más repeticiones">+</button></div>
      <button class="btn btn-tinta h-anotar" id="hAnotar">${ed >= 0 ? 'Guardar cambio' : 'Anotar serie ' + n}</button>
      ${ed >= 0 ? '<button class="enlace" id="hNoEd">Cancelar</button>' : !conPeso ? '<button class="enlace" id="hLastre">Usé peso extra (lastre)</button>' : ''}</div>`; };
  const pie = () => { const h = hechas(), it = item();
    return `${h.length ? `<div class="s-esf"><span>¿Cómo se sintió?</span>${[['facil', 'Fácil'], ['justo', 'Justo'], ['duro', 'Al límite']].map(([k, t]) => `<button class="chip${it && it.esf === k ? ' on' : ''}" data-esf="${k}">${t}</button>`).join('')}</div>` : ''}
      <div class="pie"><button class="btn btn-claro" id="hInfo">Cómo se hace</button>${h.length ? '<button class="btn btn-tinta" id="hListo">Terminé este ejercicio</button>' : ''}</div>`; };
  abreHoja(`<div class="h-hoja-top">${gFoto(id, 'g-mini')}<div><h2>${esc(e.n)}</h2><p class="sub">${fechaLarga(f)} · ${e.m.map(m => G_MUS[m]).join(', ')}</p></div></div>
    <div id="hAntes">${antes()}</div><div id="hLista">${lista()}</div>${htmlReposo()}<div id="hEntrada">${entrada()}</div>${htmlSwReposo()}<div id="hPie">${pie()}</div>`, h => {
    const conv = () => { const n = parseFloat(String(fila.v).replace(',', '.')), c = $('hConv'); if (c) c.textContent = conPeso && n > 0 ? '= ' + coma(fila.u === 'lb' ? n / LB : n * LB) + (fila.u === 'lb' ? ' kg' : ' lb') : ''; };
    const repinta = () => { $('hAntes').innerHTML = antes(); $('hLista').innerHTML = lista(); $('hEntrada').innerHTML = entrada(); $('hPie').innerHTML = pie(); conv(); };
    const guardaDia = x => { cierraDia(x); gGuardar(); refrescaDia(f); };
    conv();
    h.addEventListener('input', ev => { if (ev.target.id === 'hV') { fila.v = ev.target.value; conv(); } else if (ev.target.id === 'hR') fila.r = ev.target.value; });
    h.addEventListener('keydown', ev => { if (ev.key === 'Enter' && (ev.target.id === 'hV' || ev.target.id === 'hR')) { ev.preventDefault(); $('hAnotar').click(); } });
    h.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.pm) {   // − / +: el peso sube de 2.5 kg o 5 lb; las reps de 1
        const k = b.dataset.pm, mas = k[1] === '+';
        if (k[0] === 'v') { const paso = fila.u === 'lb' ? 5 : 2.5, n = parseFloat(String(fila.v).replace(',', '.')) || 0; fila.v = Math.max(0, +gNum(n + (mas ? paso : -paso))) || ''; $('hV').value = fila.v; conv(); }
        else { const n = parseInt(fila.r) || 0; fila.r = Math.max(1, n + (mas ? 1 : -1)); $('hR').value = fila.r; }
        return;
      }
      if (b.id === 'hU') { const n = parseFloat(String(fila.v).replace(',', '.')), a = fila.u === 'kg' ? 'lb' : 'kg'; if (n > 0) fila.v = +gNum(a === 'lb' ? n * LB : n / LB); fila.u = u = G.uUlt = a; repinta(); }
      else if (b.id === 'hLastre') { conPeso = true; repinta(); }
      else if (b.id === 'hNoEd') { ed = -1; fila = propuesta(); repinta(); }
      else if (b.dataset.ed != null) { ed = +b.dataset.ed; const z = hechas()[ed]; fila = { v: enU(z.kg, z.u || 'kg'), u: z.u || 'kg', r: z.r }; repinta(); }
      else if (b.dataset.b != null) { const it = item(); if (!it) return; it.s.splice(+b.dataset.b, 1); ed = -1; guardaDia(diaLibre(f)); fila = propuesta(); repinta(); toast('Serie borrada'); }
      else if (b.id === 'hAnotar') {
        const n = parseFloat(String(fila.v).replace(',', '.')), r = parseInt(fila.r);
        if (!(r > 0)) { $('hR').focus(); return toast('Escribe las repeticiones'); }
        const z = { kg: conPeso && n > 0 ? (fila.u === 'lb' ? n / LB : n) : 0, r, ok: true, u: fila.u };
        if (z.kg > 600 || z.r > 200) return toast('Revisa los números: algo quedó muy alto');
        const prAntes = typeof mejoresPRs === 'function' ? mejoresPRs()[id] : null;
        const x = diaLibre(f, true); let it = x.ej.find(q => q.id === id);
        if (!it) { it = { id, s: [], esf: '' }; x.ej.push(it); }
        if (ed >= 0) it.s[ed] = z; else it.s.push(z);
        x.quita = (x.quita || []).filter(q => q !== id);
        if (G.rutModo === 'orden' && x.rut == null && (G.ciclo || []).length) { const pl = planDe(f); if (pl) x.rut = pl.i; }
        guardaDia(x);
        if (f === hoyF()) premioUnaVez('dia-' + f, 20, 'gSes');
        if (typeof revisaPremioSemana === 'function') revisaPremioSemana();
        const m = conU(u, () => revisaMetaEj(id, it.s)); if (m.includes('¡Meta cumplida!')) { logroMeta = m; toast('¡Cumpliste tu meta en este ejercicio!'); }
        const esPR = prAntes && typeof ganaPR === 'function' && ganaPR(z, prAntes);
        const fue = ed >= 0 ? 'Serie ' + (ed + 1) + ' corregida' : 'Serie ' + it.s.length + ' anotada';
        toast(esPR ? '¡Nueva marca personal! ' + txtSerie(z).replace(/<[^>]+>/g, '') : fue);
        if (ed < 0) empiezaReposo(id);
        ed = -1; fila = propuesta(); repinta();
      }
      else if (b.dataset.esf) { const it = item(); if (!it) return; it.esf = it.esf === b.dataset.esf ? '' : b.dataset.esf; gGuardar(); h.querySelectorAll('[data-esf]').forEach(q => q.classList.toggle('on', q.dataset.esf === it.esf)); }
      else if (b.id === 'hInfo') { cierraHoja(); detalle(id); }
      else if (b.id === 'hListo') {
        const sets = hechas();
        $('hoja').innerHTML = `<h2>${esc(e.n)}</h2><p class="sub">${sets.length} ${sets.length === 1 ? 'serie guardada' : 'series guardadas'} en ${fechaLarga(f).toLowerCase()}. Así te fue:</p>${logroMeta || conU(u, () => revisaMetaEj(id, sets))}${conU(u, () => evaluar(id, f))}
          <div class="pie"><button class="btn btn-claro" id="hOtro">Anotar otro ejercicio</button><button class="btn btn-tinta" id="hFin">Listo</button></div>`;
        $('hFin').onclick = () => { cierraHoja(); refrescaDia(f); };
        $('hOtro').onclick = () => { cierraHoja(); refrescaDia(f); elegirEj(f); };
      }
    };
  });
}
/* elegir qué ejercicio anotar: primero los de tu rutina y los que más haces */
function elegirEj(f) {
  biblioteca(id => { pilaPanel.length = 0; muestraPanel(); hojaEj(id, f); }, 'Anotar ejercicio');
}
/* marcar músculos del día sin poner ejercicios (registro general: "pecho, tríceps, hombro") */
function hojaMusculos(f) {
  const s = diaLibre(f); let sel = (s && s.mus || []).slice();
  abreHoja(`<h2>¿Qué entrenaste ${f === hoyF() ? 'hoy' : 'ese día'}?</h2><p class="sub">Para un registro rápido, sin poner cada ejercicio. Sale en tu calendario.</p>
    <div class="chips grandes" id="hmC">${GR.map(g => `<button class="chip${sel.includes(g[0]) ? ' on' : ''}" data-gr="${g[0]}">${icoG(g[0])} ${g[1]}</button>`).join('')}</div>
    <div class="pie"><button class="btn btn-tinta" id="hmOk">Guardar</button></div>`, h => {
    $('hmC').onclick = ev => { const b = ev.target.closest('[data-gr]'); if (!b) return; const g = b.dataset.gr;
      sel = sel.includes(g) ? sel.filter(z => z !== g) : sel.concat(g); b.classList.toggle('on'); };
    $('hmOk').onclick = () => { const x = diaLibre(f, true); x.mus = sel; cierraDia(x); gGuardar(); cierraHoja(); refrescaDia(f); if (sel.length && f === hoyF()) premioUnaVez('dia-' + f, 20, 'gSes'); };
  });
}

// ---------- calendario ----------
function calendario(mes) {
  const hoy = new Date(); let m = mes || { a: hoy.getFullYear(), m: hoy.getMonth() };
  const html = () => {
    const pri = new Date(m.a, m.m, 1), nd = new Date(m.a, m.m + 1, 0).getDate(), off = (pri.getDay() + 6) % 7;
    let cel = '', fueron = 0; const cuenta = {};
    for (let i = 0; i < off; i++) cel += '<span></span>';
    for (let d = 1; d <= nd; d++) {
      const f = m.a + '-' + pad(m.m + 1) + '-' + pad(d), gs = gruposDia(f), futuro = f > hoyF(), plan = planDe(f);
      if (gs.length) { fueron++; gs.forEach(g => cuenta[g] = (cuenta[g] || 0) + 1); }
      cel += `<button class="h-cel${gs.length ? ' ok' : ''}${f === hoyF() ? ' hoy' : ''}${futuro ? ' fut' : ''}" data-hdia="${f}" ${futuro ? 'disabled' : ''}>
        <b>${d}</b><span>${gs.length ? gs.slice(0, 3).map(g => icoG(g)).join('') : futuro && plan && (plan.mus || []).length ? '<i class="h-plan">' + icoG(plan.mus[0]) + '</i>' : ''}</span></button>`;
    }
    const top = Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a]);
    return `<div class="h-mes"><button class="ico" data-hmes="-1" aria-label="Mes anterior"><svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>
        <b>${MESES[m.m].replace(/^./, c => c.toUpperCase())} ${m.a}</b><button class="ico" data-hmes="1" aria-label="Mes siguiente" ${m.a === hoy.getFullYear() && m.m === hoy.getMonth() ? 'disabled' : ''}><svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></div>
      <div class="h-cal"><i>L</i><i>M</i><i>M</i><i>J</i><i>V</i><i>S</i><i>D</i>${cel}</div>
      <div class="cifras g-cifras"><div><b>${fueron}</b><small>${fueron === 1 ? 'día' : 'días'} de gym</small></div><div><b>${rachaSemanas()}</b><small>semanas de racha</small></div>
        <div><b>${top.length ? icoG(top[0]) : '–'}</b><small>${top.length ? 'lo que más hiciste' : 'sin datos'}</small></div></div>
      ${top.length ? `<div class="h-leyenda">${top.map(g => `<span>${icoG(g)} ${GRI[g][1]} <b>${cuenta[g]}</b></span>`).join('')}</div>` : ''}
      <p class="sub">Toca un día para ver lo que hiciste, agregar o quitar cosas. Los íconos tenues son lo que toca según tu rutina.</p>`;
  };
  abrePanel('Calendario', html, c => {
    c.onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.hmes) { const d = new Date(m.a, m.m + +b.dataset.hmes, 1); m = { a: d.getFullYear(), m: d.getMonth() }; c.innerHTML = html(); }
      else if (b.dataset.hdia) verDia(b.dataset.hdia); };
  });
}
function verDia(f) {
  abrePanel(fechaLarga(f), `<article class="h-hoy en-panel" id="hDiaPanel">${tarjetaDia(f, true)}</article>`);
}

// ---------- mi rutina semanal ----------
const PRESETS = [
  ['Empuje · Jalón · Pierna', '6 días, el clásico para ganar músculo', [['pecho', 'hombro', 'triceps'], ['espalda', 'biceps'], ['pierna', 'gluteo', 'abdomen'], ['pecho', 'hombro', 'triceps'], ['espalda', 'biceps'], ['pierna', 'gluteo'], null], [4, 5, 3, 4, 5, 3]],
  ['Torso · Pierna', '4 días, ideal para avanzar sin vivir en el gym', [['pecho', 'espalda', 'hombro', 'biceps', 'triceps'], ['pierna', 'gluteo', 'abdomen'], null, ['pecho', 'espalda', 'hombro', 'biceps', 'triceps'], ['pierna', 'gluteo', 'abdomen'], null, null], [2, 3, null, 2, 3]],
  ['Cuerpo completo', '3 días, para empezar o con poco tiempo', [['pecho', 'espalda', 'pierna', 'hombro'], null, ['pecho', 'espalda', 'pierna', 'gluteo'], null, ['pecho', 'espalda', 'pierna', 'abdomen'], null, null], [0, null, 1, null, 0]],
  ['Bro split', '5 días, un músculo por día', [['pecho'], ['espalda'], ['hombro', 'abdomen'], ['pierna', 'gluteo'], ['biceps', 'triceps'], null, null], [null, null, null, null, null]],
];
function ejDeGrupos(gs) {   // 1–2 ejercicios populares por grupo
  const out = [];
  for (const g of gs) { const ms = GRI[g][3]; const c = G_POP.map(id => EJI[id]).filter(e => e && e.c !== 'estira' && ms.includes(e.m[0]) && !out.includes(e.id));
    c.slice(0, gs.length > 3 ? 1 : 2).forEach(e => out.push(e.id)); }
  return out;
}
/* La rutina puede ser por días de la semana o POR ORDEN (Día A, B, C…): en orden, te toca el siguiente
   al último que hiciste, sin importar qué día vayas. Si faltas el viernes y vas el sábado, no se descuadra. */
const letra = i => 'Día ' + String.fromCharCode(65 + i);
const enOrden = () => G.rutModo === 'orden';
const slotGet = i => enOrden() ? (G.ciclo || [])[i] : (G.plan || {})[i];
const slotSet = (i, p) => { if (enOrden()) { G.ciclo = G.ciclo || []; G.ciclo[i] = p; } else { G.plan = G.plan || {}; G.plan[i] = p; } };
const slotNom = i => enOrden() ? letra(i) : DSEMG[i];
function proximoCiclo(antesDe) {
  const c = G.ciclo || []; if (!c.length) return 0;
  const s = G.ses.filter(x => x.libre && x.rut != null && ymd(x.ini) < (antesDe || hoyF())).sort((a, b) => b.ini - a.ini)[0];
  return s ? (s.rut + 1) % c.length : 0;
}
function tarjetaPlan() {
  const P = G.plan || {}, C = G.ciclo || [];
  const hay = enOrden() ? C.length : Object.keys(P).some(k => P[k] && ((P[k].mus || []).length || (P[k].ej || []).length));
  if (!hay) return `<article class="tarjeta h-plan-card"><div class="h-fila-tit"><b>${icoDuo('calendario')} Mi rutina</b></div><p class="sub">Arma tu rutina: por días de la semana o por orden (A, B, C…) para que se acomode a los días que de verdad vas.</p>
    <div class="pie"><button class="btn btn-tinta" data-h="plan">Armar mi rutina</button></div></article>`;
  if (enOrden()) { const sig = proximoCiclo(), hoyS = diaLibre(hoyF()), hoyI = hoyS && hoyS.rut != null ? hoyS.rut : sig;
    return `<button class="tarjeta h-plan-card" data-h="plan"><div class="h-fila-tit"><b>${icoDuo('repetir')} Mi rutina por orden</b><span>Editar <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
      <ul class="h-semplan">${C.map((p, i) => `<li class="${i === hoyI ? 'hoy' : ''}"><b>${String.fromCharCode(65 + i)}</b><span>${p.n ? esc(p.n) + ': ' : ''}${(p.mus || []).map(musG).join(' ')}${i === hoyI ? ' <em class="h-tt">Te toca</em>' : ''}</span></li>`).join('')}</ul></button>`; }
  const d0 = diaSem(hoyF());
  return `<button class="tarjeta h-plan-card" data-h="plan"><div class="h-fila-tit"><b>${icoDuo('calendario')} Mi rutina</b><span>Editar <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
    <ul class="h-semplan">${DSEMG.map((n, i) => { const p = P[i]; return `<li class="${i === d0 ? 'hoy' : ''}"><b>${n.slice(0, 3)}</b><span>${p && (p.mus || []).length ? (p.n ? esc(p.n) + ': ' : '') + p.mus.map(musG).join(' ') : '<em>Descanso</em>'}</span></li>`; }).join('')}</ul></button>`;
}
function plan() {
  G.plan = G.plan || {}; G.ciclo = G.ciclo || [];
  const fila = (p, i) => `<li><button data-hpd="${i}"><b>${slotNom(i)}</b>
      <span>${p && (p.mus || []).length ? (p.n ? `<em>${esc(p.n)}</em> ` : '') + p.mus.map(musG).join('') : 'Descanso'}</span>
      <small>${p && (p.ej || []).length ? p.ej.length + ' ejercicios: ' + p.ej.slice(0, 3).map(id => EJI[id] ? EJI[id].n : '').join(', ') + (p.ej.length > 3 ? '…' : '') : p && (p.mus || []).length ? 'Sin ejercicios fijos' : ''}</small></button>
      ${enOrden() ? `<div class="h-orden"><button data-hsube="${i}" aria-label="Subir" ${i ? '' : 'disabled'}>↑</button><button data-hbaja="${i}" aria-label="Bajar" ${i < G.ciclo.length - 1 ? '' : 'disabled'}>↓</button></div>` : ''}</li>`;
  const html = () => `<div class="chips h-modo"><button class="chip${!enOrden() ? ' on' : ''}" data-hmodo="semana">Por días de la semana<small>lunes pecho, martes espalda…</small></button>
      <button class="chip${enOrden() ? ' on' : ''}" data-hmodo="orden">Por orden<small>A, B, C… el día que vayas</small></button></div>
    <p class="sub">${enOrden() ? 'Cada vez que vas al gym te toca el siguiente de la lista, sin importar el día. Si un día quieres hacer otro, lo cambias desde "Hoy".' : 'Toca un día para elegir músculos y ejercicios. Si un día haces algo distinto, lo cambias solo en ese día desde "Hoy".'}</p>
    <ul class="h-planlista">${enOrden() ? G.ciclo.map(fila).join('') : DSEMG.map((n, i) => fila(G.plan[i], i)).join('')}</ul>
    ${enOrden() ? `<button class="btn btn-claro ancho" data-hnuevoc="1">+ Agregar ${letra(G.ciclo.length)}</button>` : ''}
    ${G.planPrev ? `<button class="btn btn-claro ancho" data-hprev="1">Volver a mi rutina anterior</button>` : ''}
    <section class="grupo"><h3>O empieza con una plantilla</h3><div class="chips grandes">${PRESETS.map((p, i) => `<button class="chip" data-hpre="${i}">${p[0]}<small>${p[1]}</small></button>`).join('')}</div></section>`;
  abrePanel('Mi rutina', html, c => {
    const re = () => { c.innerHTML = html(); };
    c.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.hmodo) { G.rutModo = d.hmodo; gGuardar(); re(); }
      else if (d.hpd) hojaDiaPlan(+d.hpd, re);
      else if (d.hnuevoc) hojaDiaPlan(G.ciclo.length, re);
      else if (d.hprev && G.planPrev) { const a = { plan: G.plan || {}, ciclo: G.ciclo || [], rutModo: G.rutModo || 'semana', t: Date.now() };
        G.plan = G.planPrev.plan; G.ciclo = G.planPrev.ciclo; G.rutModo = G.planPrev.rutModo; G.planPrev = a; gGuardar(); re(); toast('Volviste a tu rutina anterior'); }
      else if (d.hsube || d.hbaja) { const i = +(d.hsube || d.hbaja), j = d.hsube ? i - 1 : i + 1; [G.ciclo[i], G.ciclo[j]] = [G.ciclo[j], G.ciclo[i]]; gGuardar(); re(); }
      else if (d.hpre) { const p = PRESETS[+d.hpre];
        abreHoja(`<h2>${p[0]}</h2><p class="sub">Reemplaza tu rutina actual${enOrden() ? ' por una lista en orden' : ''}. Después puedes cambiar lo que quieras.</p><div class="pie"><button class="btn btn-claro" id="pNo">Cancelar</button><button class="btn btn-tinta" id="pSi">Usar esta</button></div>`, () => {
          $('pNo').onclick = cierraHoja;
          $('pSi').onclick = () => { G.planPrev = { plan: G.plan || {}, ciclo: G.ciclo || [], rutModo: G.rutModo || 'semana', t: Date.now() }; if (enOrden()) G.ciclo = p[2].filter(Boolean).filter((gs, i, a) => a.findIndex(x => x.join() === gs.join()) === i).map(gs => ({ mus: gs, ej: ejDeGrupos(gs), n: '' }));
            else { G.plan = {}; p[2].forEach((gs, i) => { if (gs) G.plan[i] = { mus: gs, ej: ejDeGrupos(gs), n: '' }; }); }
            gGuardar(); cierraHoja(); re(); toast('Rutina lista'); };
        }); }
    };
  });
}
function hojaDiaPlan(i, alGuardar) {
  const p = Object.assign({ mus: [], ej: [], n: '' }, slotGet(i) || {}); p.mus = p.mus.slice(); p.ej = p.ej.slice();
  const lista = () => p.ej.map((id, j) => `<li><span>${gFoto(id, 'g-mini')}<b>${esc(EJI[id] ? EJI[id].n : id)}</b></span><button data-pq="${j}" aria-label="Quitar">×</button></li>`).join('') || '<li class="sub">Sin ejercicios: solo marcas los músculos.</li>';
  const borrar = () => { if (enOrden()) G.ciclo.splice(i, 1); else delete G.plan[i]; };
  abreHoja(`<h2>${slotNom(i)}</h2>
    <label class="campo"><span>Nombre (opcional)</span><input id="pdN" maxlength="24" placeholder="Ej: Día de pecho" value="${esc(p.n || '')}"></label>
    <div class="campo"><span>Músculos</span><div class="chips" id="pdM">${GR.map(g => `<button class="chip${p.mus.includes(g[0]) ? ' on' : ''}" data-gr="${g[0]}">${icoG(g[0])} ${g[1]}</button>`).join('')}</div></div>
    <div class="campo"><span>Ejercicios</span><ul class="h-pdlista" id="pdL">${lista()}</ul>
      <div class="h-btns"><button class="btn btn-claro" id="pdAdd">+ Agregar ejercicio</button><button class="btn btn-claro" id="pdAuto">Sugerir</button></div></div>
    <div class="pie"><button class="btn btn-claro" id="pdDesc">${enOrden() ? 'Quitar de la lista' : 'Descanso'}</button><button class="btn btn-tinta" id="pdOk">Guardar</button></div>`, h => {
    h.onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.gr) { const g = b.dataset.gr; p.mus = p.mus.includes(g) ? p.mus.filter(z => z !== g) : p.mus.concat(g); b.classList.toggle('on'); }
      else if (b.dataset.pq) { p.ej.splice(+b.dataset.pq, 1); $('pdL').innerHTML = lista(); }
      else if (b.id === 'pdAuto') { if (!p.mus.length) return toast('Elige primero los músculos'); p.ej = ejDeGrupos(p.mus); $('pdL').innerHTML = lista(); }
      else if (b.id === 'pdAdd') { p.n = $('pdN').value.trim(); const guarda = JSON.parse(JSON.stringify(p)); cierraHoja();
        biblioteca(id => { pilaPanel.pop(); muestraPanel(); if (!guarda.ej.includes(id)) guarda.ej.push(id);
          const g = grupoDeEj(id); if (g && !guarda.mus.includes(g)) guarda.mus.push(g); slotSet(i, guarda); hojaDiaPlan(i, alGuardar); }, 'Agregar a ' + slotNom(i).toLowerCase()); }
      else if (b.id === 'pdDesc') { borrar(); gGuardar(); cierraHoja(); alGuardar(); }
      else if (b.id === 'pdOk') { p.n = $('pdN').value.trim(); p.ej.forEach(id => { const g = grupoDeEj(id); if (g && !p.mus.includes(g)) p.mus.push(g); });
        if (p.mus.length || p.ej.length) slotSet(i, p); else if (slotGet(i)) borrar(); gGuardar(); cierraHoja(); alGuardar(); }
    };
  });
}

// ---------- músculos: puntaje y nivel ----------
const GR_FUERZA = ['pecho', 'espalda', 'hombro', 'biceps', 'triceps', 'pierna', 'gluteo'];
const COMO_EVALUAR = { pecho: 'press de banca o press con mancuernas', espalda: 'jalón al pecho, remo o dominadas', hombro: 'press militar o elevaciones laterales', biceps: 'curl con barra o mancuerna',
  triceps: 'extensión en polea o fondos', pierna: 'sentadilla, prensa o extensión', gluteo: 'hip thrust' };
/* "Esta semana: 14.200 kg (+8 % que la pasada) · Pecho 10 series, Espalda 4" */
function resumenSemana() {
  const ini = inicioSemana(), antes = ini - 7 * DIA, ahora = Date.now() - ini;
  const kgDe = l => l.reduce((t, s) => t + (s.ej || []).reduce((u, e) => u + e.s.reduce((w, z) => w + (z.kg > 0 && z.ok !== false ? z.kg * (z.r || 0) : 0), 0), 0), 0);
  const esta = G.ses.filter(s => s.ini >= ini), pasada = G.ses.filter(s => s.ini >= antes && s.ini < antes + ahora);
  const kg = kgDe(esta), kgP = kgDe(pasada);
  if (!kg) return '<small class="h-ver">Toca para ver el calendario completo</small>';
  const ser = {}; esta.forEach(s => (s.ej || []).forEach(e => { const x = EJI[e.id]; if (!x) return; const g = GR_FUERZA.find(k => GRI[k][3].includes(x.m[0])); if (g) ser[g] = (ser[g] || 0) + e.s.filter(z => z.ok !== false).length; }));
  const top = Object.entries(ser).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g, n]) => `${GRI[g][1]} ${n}`).join(', ');
  const pct = kgP > 0 ? Math.round((kg - kgP) / kgP * 100) : null;
  const tot = Math.round(aU(kg)).toLocaleString('es');
  return `<p class="h-resumen">Esta semana moviste <b>${tot} ${uPesas()}</b>${pct != null ? ` <em class="${pct >= 0 ? 'sube' : 'baja'}">${pct >= 0 ? '+' : ''}${pct}% que a esta altura de la pasada</em>` : ''}.${top ? `<br>Series: ${top}.` : ''}</p>`;
}
function tarjetaMusculos() {
  const P = puntajes(), t = titulo(P.total);
  return `<button class="tarjeta h-mus" data-h="musculos"><div class="h-fila-tit"><b>Mis músculos</b><span>${P.n >= 4 ? `${insignia(t[2], 'chica')} ${t[1]} · ${P.total}` : 'Ver'} <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
    <div class="h-barras">${GR_FUERZA.map(g => { const m = P.g[g]; return `<div><span>${icoG(g)} ${GRI[g][1]}</span><i><em style="width:${m ? m.pts : 0}%" class="n${m ? Math.max(0, Math.ceil(m.pts / 20) - 1) : 0}"></em></i><b>${m ? m.pts : '–'}</b></div>`; }).join('')}</div>
    <small class="h-ver">${P.n < 4 ? `Puntaje de 0 a 100 según tu peso. Mide ${4 - P.n} ${4 - P.n === 1 ? 'grupo' : 'grupos'} más para ver tu nivel general.` : P.n < GR_FUERZA.length ? 'Puntaje de 0 a 100 según tu peso. Anota los ejercicios base para evaluar los que faltan.' : 'Puntaje de 0 a 100 según tu peso.'}</small></button>`;
}
function musculos() {
  const P = puntajes(), t = titulo(P.total);
  abrePanel('Mis músculos', `
    <div class="h-titulo">${insignia(t[2])}<div><b>${t[1]}</b><small>Puntaje general ${P.total}/100${P.n ? `, evaluado en ${P.n} de ${GR_FUERZA.length} grupos` : ''}</small></div></div>
    <p class="sub">Comparo tu mejor marca de cada grupo con tablas de fuerza para tu peso (${gPeso(G.perfil.peso)}) y sexo. 20 = principiante, 40 = novato, 60 = intermedio, 80 = avanzado, 100 = élite.</p>
    ${GR_FUERZA.map(g => { const m = P.g[g], sig = m && metaSiguiente(m.k, m);
      return `<article class="tarjeta h-musdet"><div class="h-fila-tit"><b>${icoG(g)} ${GRI[g][1]}</b><span class="g-chip">${m ? nivelDePuntaje(m.pts) + ' · ' + m.pts : 'Sin evaluar'}</span></div>
        ${m ? `<i class="h-barra"><em style="width:${m.pts}%" class="n${Math.max(0, Math.ceil(m.pts / 20) - 1)}"></em></i>
          <p>Mejor: <b>${esc(EST[m.k][0])}</b>, ${EST[m.k][2] === 'r' ? m.valor + ' repeticiones' : `${gPeso(m.kg)} × ${m.r} (1RM ${gPeso(m.e1)}, ${m.valor.toFixed(2).replace('.', ',')} × tu peso)`}.</p>
          ${sig ? `<p class="sub">Para <b>${sig.nom}</b>: ${sig.txt}.</p>` : '<p class="sub">Nivel élite: lo más alto de la tabla.</p>'}`
        : `<p class="sub">Anota ${COMO_EVALUAR[g]} para evaluarlo.</p>`}</article>`; }).join('')}
    <p class="sub">Las tablas son aproximadas: sirven para ver tu avance y compararte con amigos de forma justa (por peso corporal), no como verdad absoluta.</p>`);
}

// ---------- meta de peso ----------
function datosMeta() {
  const p = G.perfil, M = G.metas; if (!p || !M.peso) return null;
  const pesos = G.peso.slice().sort((a, b) => a[0] < b[0] ? -1 : 1), act = pesos.length ? pesos[pesos.length - 1][1] : p.peso;
  const bajar = M.peso < act, dif = Math.abs(act - M.peso), ritmo = M.ritmo || (bajar ? Math.min(0.75, Math.max(0.35, act * 0.0065)) : 0.25);
  const diasGym = Object.keys(G.plan || {}).filter(k => G.plan[k] && (G.plan[k].mus || []).length).length || G.metas.semana || 3;
  const fAct = diasGym <= 1 ? 1.3 : diasGym <= 3 ? 1.45 : diasGym <= 5 ? 1.6 : 1.7;
  const tm = 10 * act + 6.25 * p.altura - 5 * p.edad + (p.sexo === 'm' ? -161 : 5), gasto = Math.round(tm * fAct / 10) * 10;
  const minimo = p.sexo === 'm' ? 1200 : 1500;
  const kcal = Math.round(Math.max(minimo, Math.min(gasto + 500, gasto + (bajar ? -1 : 1) * ritmo * 7700 / 7)) / 10) * 10;
  const prot = Math.round((bajar ? 2.0 : 1.8) * act), grasa = Math.round(0.8 * act), carb = Math.max(0, Math.round((kcal - prot * 4 - grasa * 9) / 4));
  const semanas = dif < 0.1 ? 0 : Math.ceil(dif / ritmo), fin = new Date(Date.now() + semanas * 7 * DIA);
  const imcMeta = M.peso / Math.pow(p.altura / 100, 2), sano = [18.5 * Math.pow(p.altura / 100, 2), 24.9 * Math.pow(p.altura / 100, 2)];
  // tendencia: promedio de los últimos 7 días contra los 7 anteriores
  const prom = (a, b) => { const l = pesos.filter(([d]) => d > ymd(Date.now() - a * DIA) && d <= ymd(Date.now() - b * DIA)).map(x => x[1]); return l.length ? l.reduce((s, x) => s + x, 0) / l.length : null; };
  const p1 = prom(7, -1), p2 = prom(14, 7), tend = p1 != null && p2 != null ? p1 - p2 : null;
  const ini = M.ini || { f: pesos.length ? pesos[0][0] : hoyF(), kg: pesos.length ? pesos[0][1] : act };
  const hecho = Math.max(0, Math.min(100, Math.abs(ini.kg - act) / Math.max(0.1, Math.abs(ini.kg - M.peso)) * 100 * ((bajar ? ini.kg > act : act > ini.kg) ? 1 : 0)));
  return { act, meta: M.peso, bajar, dif, ritmo, gasto, kcal, prot, grasa, carb, semanas, fin, imcMeta, sano, tend, ini, hecho, diasGym, pesos };
}
function tarjetaMeta() {
  const d = datosMeta();
  if (!d) return `<article class="tarjeta h-meta"><div class="h-fila-tit"><b>Meta de peso</b></div><p class="sub">Dime a cuánto quieres llegar y te calculo calorías, proteína, ritmo, fecha y la rutina para lograrlo.</p>
    <div class="pie"><button class="btn btn-tinta" data-h="meta">Poner mi meta</button></div></article>`;
  return `<button class="tarjeta h-meta" data-h="meta"><div class="h-fila-tit"><b>Meta: ${gPeso(d.meta)}</b><span>${d.dif < 0.3 ? '¡Llegaste!' : `faltan ${gPeso(d.dif)}`} <svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>
    <div class="h-meta-barra"><span>${gPeso(d.ini.kg)}</span><i><em style="width:${d.hecho}%"></em></i><span>${gPeso(d.meta)}</span></div>
    <div class="cifras g-cifras"><div><b>${d.kcal.toLocaleString('es')}</b><small>kcal al día</small></div><div><b>${d.prot} g</b><small>proteína</small></div><div><b>${d.semanas ? MESES[d.fin.getMonth()].slice(0, 3) + ' ' + d.fin.getFullYear() : 'hoy'}</b><small>llegas aprox.</small></div></div></button>`;
}
function hojaMeta() {
  const d0 = datosMeta(), p = G.perfil;
  let ritmo = G.metas.ritmo || 0;
  abreHoja(`<h2>Mi meta de peso</h2><p class="sub">Con tu altura (${p.altura} cm), edad y los días que entrenas te calculo el plan.</p>
    <div class="dos"><label class="campo"><span>Peso hoy (${gU()})</span><input id="mAct" type="number" inputmode="decimal" step="0.1" value="${gNum(aU(d0 ? d0.act : p.peso))}"></label>
      <label class="campo"><span>Quiero llegar a (${gU()})</span><input id="mMeta" type="number" inputmode="decimal" step="0.1" value="${G.metas.peso ? gNum(aU(G.metas.peso)) : ''}"></label></div>
    <div class="campo"><span>Ritmo</span><div class="chips" id="mR">${[[0, 'Recomendado', 'según tu peso'], [0.25, 'Suave', '¼ kg por semana'], [0.5, 'Medio', '½ kg por semana'], [0.75, 'Rápido', '¾ kg por semana']].map(([v, t, s]) => `<button class="chip${ritmo === v ? ' on' : ''}" data-r="${v}">${t}<small>${s}</small></button>`).join('')}</div></div>
    <p class="g-nota-obj" id="mNota"></p>
    <div class="pie">${G.metas.peso ? '<button class="btn btn-claro" id="mQuitar">Quitar meta</button>' : ''}<button class="btn btn-tinta" id="mOk">Guardar</button></div>`, h => {
    const nota = () => { const m = deU(parseFloat($('mMeta').value.replace(',', '.'))), imc = m / Math.pow(p.altura / 100, 2);
      $('mNota').innerHTML = !(m > 30) ? '' : imc < 18.5 ? `<em>Ojo: ${gPeso(m)} queda por debajo de lo saludable para tu altura (desde ${gPeso(18.5 * Math.pow(p.altura / 100, 2))}). Te recomiendo una meta un poco más alta.</em>`
        : `Para ${p.altura} cm, el rango saludable va de ${gPeso(18.5 * Math.pow(p.altura / 100, 2))} a ${gPeso(24.9 * Math.pow(p.altura / 100, 2))}.`; };
    $('mMeta').oninput = nota; nota();
    $('mR').onclick = ev => { const b = ev.target.closest('[data-r]'); if (!b) return; ritmo = +b.dataset.r; h.querySelectorAll('[data-r]').forEach(x => x.classList.toggle('on', x === b)); };
    if ($('mQuitar')) $('mQuitar').onclick = () => { G.metas.peso = 0; delete G.metas.ini; gGuardar(); cierraHoja(); pilaPanel.length = 0; muestraPanel(); pinta(); };
    $('mOk').onclick = () => {
      const a = deU(parseFloat($('mAct').value.replace(',', '.'))), m = deU(parseFloat($('mMeta').value.replace(',', '.')));
      if (!(a > 30 && m > 30)) return toast('Escribe tu peso de hoy y tu meta');
      G.peso = G.peso.filter(z => z[0] !== hoyF()); G.peso.push([hoyF(), a]); G.peso.sort((x, y) => x[0] < y[0] ? -1 : 1); p.peso = a;
      if (G.metas.peso !== m || !G.metas.ini) G.metas.ini = { f: hoyF(), kg: a };
      G.metas.peso = m; G.metas.ritmo = ritmo; gGuardar(); cierraHoja(); pilaPanel.length = 0; muestraPanel(); pinta(); planMeta();
    };
  });
}
function planMeta() {
  const d = datosMeta(); if (!d) return hojaMeta();
  const plan = d.bajar ? [
    ['pesa', 'Pesas pesadas, 3 a 5 días', `No cambies las pesas por solo cardio: levantar pesado es lo que le dice a tu cuerpo que guarde el músculo mientras pierdes grasa. Series de 6 a 12 reps, cerca del fallo. Tu rutina tiene ${d.diasGym} días.`],
    ['proteina', `${d.prot} g de proteína al día`, `Unos ${Math.round(d.prot / 4)} g en 4 comidas (pollo, huevo, atún, carne, yogur griego, whey). Con déficit, 1,8 a 2,2 g por kg protegen el músculo.`],
    ['plato', `${d.kcal.toLocaleString('es')} kcal al día`, `Gastas unas ${d.gasto.toLocaleString('es')}. Comiendo ${Math.abs(d.gasto - d.kcal)} menos bajas ~${coma(d.ritmo.toFixed(2))} kg por semana. Reparto: ${d.prot} g proteína, ${d.grasa} g grasa, ${d.carb} g carbohidratos.`],
    ['pasos', '8.000 a 10.000 pasos', 'Caminar quema mucho y casi no cansa para el gym. Es la forma más fácil de aumentar el déficit sin pasar hambre.'],
    ['cardio', 'Cardio 2 o 3 veces, 20 a 30 min', 'Mejor después de las pesas o en otro momento del día. Suave o intervalos, como te guste.'],
    ['luna', 'Dormir 7 a 9 horas', 'Dormir poco aumenta el hambre y hace que pierdas más músculo y menos grasa.'],
  ] : [
    ['pesa', 'Pesas 4 o 5 días, subiendo el peso', 'Para ganar, cada semana intenta 1 repetición o un poco más de peso. Series de 6 a 15 reps.'],
    ['plato', `${d.kcal.toLocaleString('es')} kcal al día`, `Gastas unas ${d.gasto.toLocaleString('es')}; come ~${Math.abs(d.kcal - d.gasto)} más. Subir más de ½ kg por semana suele ser más grasa que músculo.`],
    ['proteina', `${d.prot} g de proteína al día`, 'Repartida en 3 o 4 comidas.'], ['luna', 'Dormir 7 a 9 horas', 'Ahí es donde crece el músculo.'],
  ];
  let ajuste = '';
  if (d.tend != null) {
    const esperado = d.ritmo * (d.bajar ? -1 : 1);
    ajuste = Math.abs(d.tend) < 0.05 && Math.abs(esperado) > 0.1 ? `Esta semana tu peso promedio no se movió. Si pasa 2 semanas seguidas, ${d.bajar ? 'baja 150 kcal o suma 2.000 pasos al día' : 'sube 150 kcal'}.`
      : (d.bajar ? d.tend < esperado * 1.6 : d.tend > esperado * 1.6) ? `Vas más rápido de lo planeado (${coma(d.tend.toFixed(2))} kg en la semana). ${d.bajar ? 'Come unas 150 kcal más para no perder músculo.' : 'Baja 150 kcal para no ganar tanta grasa.'}`
      : `Vas bien: ${coma(d.tend.toFixed(2))} kg esta semana (el plan es ${coma(esperado.toFixed(2))}).`;
  }
  const proy = d.pesos.length ? [[new Date(d.ini.f + 'T12:00').getTime(), d.ini.kg], [d.fin.getTime(), d.meta]] : [];
  abrePanel('Plan para llegar a ' + gPeso(d.meta), `
    <div class="h-meta-hero"><b>${gPeso(d.act)} → ${gPeso(d.meta)}</b><small>${d.semanas ? `${d.semanas} semanas, alrededor del ${d.fin.getDate()} de ${MESES[d.fin.getMonth()]} de ${d.fin.getFullYear()}` : '¡Ya estás en tu meta!'}</small>
      <div class="h-meta-barra"><span>${gPeso(d.ini.kg)}</span><i><em style="width:${d.hecho}%"></em></i><span>${gPeso(d.meta)}</span></div></div>
    ${ajuste ? `<div class="g-sug"><b>Cómo vas</b>${ajuste}</div>` : ''}
    ${d.pesos.length > 1 ? `<div class="tarjeta">${grafica(d.pesos.map(([f, kg]) => [new Date(f + 'T12:00').getTime(), kg]), { etiqueta: 'Peso' })}</div>` : ''}
    <div class="g-fila-in"><input id="gpPeso2" type="number" inputmode="decimal" step="0.1" placeholder="Peso de hoy (${gU()})"><button class="btn btn-tinta" id="gpOk2">Anotar</button></div>
    <p class="sub">Pésate en la mañana, después del baño. Mira el promedio de la semana, no el día a día.</p>
    <section class="grupo"><h3>Tu plan</h3>${plan.map(([i, t, x]) => `<article class="tarjeta h-paso">${icoSvg(i)}<div><b>${t}</b><p>${x}</p></div></article>`).join('')}</section>
    ${d.bajar ? `<section class="grupo"><h3>Rutina para bajar sin perder músculo</h3><p class="sub">Torso y pierna 4 días + 2 de cardio suave. ¿La pongo como tu rutina?</p>
      <button class="btn btn-claro ancho" id="mPon">Usar Torso · Pierna en mi rutina</button></section>` : ''}
    <button class="enlace" id="mEdit">Cambiar meta o ritmo</button>`, c => {
    $('mEdit').onclick = hojaMeta;
    if ($('mPon')) $('mPon').onclick = () => {
      // antes pisaba tu rutina sin preguntar: ahora pide confirmación y guarda la anterior en G.planPrev
      const tiene = Object.values(G.plan || {}).some(Boolean) || (G.ciclo || []).length;
      const poner = () => { const pr = PRESETS[1];
        G.planPrev = { plan: G.plan || {}, ciclo: G.ciclo || [], rutModo: G.rutModo || 'semana', t: Date.now() };
        G.rutModo = 'semana'; G.plan = {}; pr[2].forEach((gs, i) => { if (gs) G.plan[i] = { mus: gs, ej: ejDeGrupos(gs), n: i % 3 === 0 ? 'Torso' : 'Pierna' }; });
        G.plan[2] = { mus: ['cardio'], ej: [], n: 'Cardio suave' }; G.plan[5] = { mus: ['cardio'], ej: [], n: 'Cardio' }; gGuardar(); toast('Rutina puesta: mírala en Mi rutina'); };
      if (!tiene) return poner();
      abreHoja(`<h2>¿Cambiar tu rutina?</h2><p class="sub">Tu rutina de ahora se reemplaza por Torso · Pierna. La guardo por si quieres volver a ella desde Mi rutina.</p>
        <div class="pie"><button class="btn btn-claro" id="mpNo">Cancelar</button><button class="btn btn-tinta" id="mpSi">Sí, cambiarla</button></div>`, () => {
        $('mpNo').onclick = cierraHoja; $('mpSi').onclick = () => { cierraHoja(); poner(); }; });
    };
    $('gpOk2').onclick = () => { const v = parseFloat($('gpPeso2').value.replace(',', '.')); if (!(v > 20)) return $('gpPeso2').focus();
      const kg = deU(v); G.peso = G.peso.filter(z => z[0] !== hoyF()); G.peso.push([hoyF(), kg]); G.peso.sort((a, b) => a[0] < b[0] ? -1 : 1); G.perfil.peso = kg; gGuardar();
      cierraPanel(); planMeta(); toast('Peso anotado'); };
  });
}

// ---------- el botón + ----------
function hojaMas() {
  abreHoja(`<h2>¿Qué quieres anotar?</h2><div class="chips grandes h-mas">
    <button class="chip" data-mas="ej">${icoSvg('pesa')}<span>Ejercicio<small>pesos y repeticiones de hoy</small></span></button>
    <button class="chip" data-mas="mus">${icoSvg('calendario')}<span>Solo músculos<small>registro rápido del día</small></span></button>
    <button class="chip" data-mas="cardio">${icoSvg('cardio')}<span>Cardio<small>correr, bici, nadar…</small></span></button>
    <button class="chip" data-mas="casa">${icoSvg('casa')}<span>En casa<small>unas flexiones, abdominales… no cuenta como día de gym</small></span></button>
    <button class="chip" data-mas="comida">${icoSvg('utensils')}<span>Comida<small>desayuno, almuerzo, cena, extras</small></span></button>
    <button class="chip" data-mas="peso">${icoSvg('bascula')}<span>Mi peso de hoy<small>con todo tu historial</small></span></button>
    ${G.activa ? `<button class="chip" data-mas="vivo">${icoSvg('reloj')}<span>Entrenamiento en vivo abierto<small>toca para seguirlo o terminarlo</small></span></button>` : ''}</div>`, h => {
    h.onclick = e => { const b = e.target.closest('[data-mas]'); if (!b) return; cierraHoja(); const f = hoyF();
      ({ ej: () => elegirEj(f), mus: () => hojaMusculos(f), cardio: () => cardioDia(f), casa: () => hojaCasa(f), peso: () => pesoHist(), comida: () => comida(), vivo: () => G.activa ? abreSesion() : hojaEmpezar() })[b.dataset.mas](); };
  });
}
function cardioDia(f) { hojaCardio(c => { const x = diaLibre(f, true); x.cardio = (x.cardio || []).concat(c); cierraDia(x); gGuardar(); refrescaDia(f); toast('Cardio anotado: ' + c.kcal + ' kcal'); }); }

// ---------- eventos ----------
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.closest('#sesion') || b.closest('#hoja')) return;
  const d = b.dataset;
  if (d.h === 'calendario') calendario();
  else if (d.h === 'plan') plan();
  else if (d.h === 'musculos') musculos();
  else if (d.h === 'meta') G.metas.peso ? planMeta() : hojaMeta();
  else if (d.h === 'vivo') { if (G.activa) abreSesion(); else hojaEmpezar(); }
  else if (d.hej) hojaEj(d.hej, d.f);
  else if (d.hnuevo) elegirEj(d.hnuevo);
  else if (d.metaej) hojaMetaEj(d.metaej, () => { if (pilaPanel.length) muestraPanel(); });
  else if (d.hrepite) { const x = G.ses.find(z => z.id === d.hrepite); if (!x) return;
    G.repite = { f: hoyF(), ids: [...new Set(x.ej.filter(e => EJI[e.id] && e.s.length).map(e => e.id))] }; gGuardar(); refrescaDia(hoyF()); toast('Listo: anota cada ejercicio cuando lo hagas'); }
  else if (d.hmus) hojaMusculos(d.hmus);
  else if (d.hmas) { const f = d.hmas;
    abreHoja(`<h2>Agregar a ${f === hoyF() ? 'hoy' : fechaLarga(f).toLowerCase()}</h2><div class="chips grandes h-mas">
      <button class="chip" data-x="mus">${icoSvg('calendario')}<span>Solo músculos<small>si no quieres anotar cada ejercicio</small></span></button>
      <button class="chip" data-x="cardio">${icoSvg('cardio')}<span>Cardio<small>caminadora, bici, correr…</small></span></button>
      <button class="chip" data-x="casa">${icoSvg('casa')}<span>En casa<small>unas flexiones, abdominales… no cuenta como día de gym</small></span></button></div>`, h => {
      h.onclick = e => { const x = e.target.closest('[data-x]'); if (!x) return; cierraHoja(); ({ mus: () => hojaMusculos(f), cardio: () => cardioDia(f), casa: () => hojaCasa(f) })[x.dataset.x](); }; }); }
  else if (d.hcar) cardioDia(d.hcar);
  else if (d.hquita) { const x = diaLibre(d.f, true); x.quita = (x.quita || []).concat(d.hquita); cierraDia(x); gGuardar(); refrescaDia(d.f); toast('Quitado solo de ' + fechaLarga(d.f).toLowerCase()); }
  else if (d.hlisto) terminaRutina(d.hlisto);
  else if (d.hsigue) { const x = diaLibre(d.hsigue); if (x) { delete x.listo; gGuardar(); } refrescaDia(d.hsigue); }
  else if (d.hborra) borrarDia(d.hborra);
  else if (d.hrut) hojaRut(d.hrut);
  else if (d.hdev) { const x = diaLibre(d.hdev); if (x) { x.quita = []; cierraDia(x); gGuardar(); } refrescaDia(d.hdev); }
  else if (d.hcq) { const x = diaLibre(d.f); if (x) { x.cardio.splice(+d.hcq, 1); cierraDia(x); gGuardar(); } refrescaDia(d.f); }
});

/* ---------- metas por ejercicio: al cumplirlas ganas un sobre de cartas ---------- */
function lineaMetaEj(id) {
  const m = (G.metaEj || {})[id];
  if (!m) return `<button class="h-metaej vacia" data-metaej="${id}">${icoSvg('diana')} Ponle una meta a este ejercicio y gana un sobre de cartas</button>`;
  return `<button class="h-metaej" data-metaej="${id}">${icoSvg('diana')} <span>Meta: <b>${m.kg ? coma(aU(m.kg)) + ' ' + gU() + ' × ' : ''}${m.r} reps</b>${m.ok ? ' · cumplida' : ''}</span>${icoSvg('lapiz')}</button>`;
}
function hojaMetaEj(id, luego) {
  G.metaEj = G.metaEj || {};
  const e = EJI[id], m = G.metaEj[id] || {}, mejor = (historia(id)[0] || {}).sets || [], top = mejor.reduce((a, z) => (z.kg || 0) > (a.kg || 0) ? z : a, {});
  const u = gU(), cuerpo = e.e === 'cuerpo';
  abreHoja(`<h2>Meta en ${esc(e.n)}</h2><p class="sub">Cuando hagas una serie con este peso y estas repeticiones (o más), ganas un sobre de 7 cartas.${top.kg ? ` Tu mejor serie reciente: ${coma(aU(top.kg))} ${u} × ${top.r}.` : ''}</p>
    ${cuerpo ? '' : `<label class="campo"><span>Peso (${u}) · déjalo vacío si tu meta es solo de repeticiones</span><input id="meKg" inputmode="decimal" value="${m.kg ? gNum(aU(m.kg)) : ''}" placeholder="${top.kg ? gNum(aU(top.kg * 1.05)) : ''}"></label>`}
    <label class="campo"><span>Repeticiones</span><input id="meR" inputmode="numeric" value="${m.r || ''}" placeholder="${top.r || 10}"></label>
    <div class="pie">${m.r ? '<button class="btn btn-claro" id="meQ">Quitar meta</button>' : ''}<button class="btn btn-tinta" id="meOk">Guardar meta</button></div>`, () => {
    if ($('meQ')) $('meQ').onclick = () => { delete G.metaEj[id]; gGuardar(); cierraHoja(); luego && luego(); };
    $('meOk').onclick = () => {
      const kg = $('meKg') ? parseFloat($('meKg').value.replace(',', '.')) || 0 : 0, r = parseInt($('meR').value) || 0;
      if (!r) return toast('Escribe las repeticiones');
      G.metaEj[id] = { kg: kg ? (u === 'lb' ? kg / LB : kg) : 0, r, desde: hoyF() }; gGuardar(); cierraHoja(); toast('Meta guardada'); luego && luego();
    };
  });
}
function revisaMetaEj(id, sets) {
  const m = (G.metaEj || {})[id]; if (!m || m.ok) return '';
  const hecha = sets.some(z => z.r >= m.r && (z.kg || 0) + 0.01 >= (m.kg || 0));
  if (!hecha) { const mejor = sets.reduce((a, z) => z.kg * (1 + z.r / 30) > a.kg * (1 + a.r / 30) ? z : a, sets[0]);
    return `<div class="h-logro falta">${icoSvg('diana')}<span>Vas por tu meta de ${m.kg ? coma(aU(m.kg)) + ' ' + gU() + ' × ' : ''}${m.r}. Hoy: ${mejor.kg ? coma(aU(mejor.kg)) + ' × ' : ''}${mejor.r}.</span></div>`; }
  m.ok = hoyF(); const n = typeof darXp === 'function' ? darXp('meta-' + id + '-' + m.desde + '-' + m.kg + '-' + m.r, XP.meta) : 0; gGuardar();
  return `<div class="h-logro">${icoSvg('trofeo')}<span><b>¡Meta cumplida!</b> ${n ? `+${n} XP para tu pase de cartas.` : ''} Ponte una nueva cuando quieras.</span>${n ? '<button class="btn btn-rojo-lleno chico" data-ka="pase">Ver mi pase</button>' : ''}</div>`;
}
