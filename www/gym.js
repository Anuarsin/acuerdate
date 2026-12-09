'use strict';
/* Gimnasio: registrar series y cardio, sugerir el peso de la próxima vez, niveles de fuerza, pasos, metas y calculadoras.
   Los datos se guardan aparte de los recordatorios (N.gymLeer / N.gymGuardar). Solo declara: lo arranca app.js. */

const G_MUS = { pec: 'Pecho', dor: 'Dorsales', esp: 'Espalda media', lum: 'Zona lumbar', tra: 'Trapecios', hom: 'Hombros', bic: 'Bíceps', tri: 'Tríceps',
  ant: 'Antebrazos', abd: 'Abdomen', cua: 'Cuádriceps', fem: 'Femorales', glu: 'Glúteos', pan: 'Pantorrillas', adu: 'Aductores', abu: 'Abductores', cue: 'Cuello' };
const G_EQ = { barra: 'Barra', mancuerna: 'Mancuernas', maquina: 'Máquina', polea: 'Polea', cuerpo: 'Sin equipo', pesarusa: 'Pesa rusa', banda: 'Banda',
  barraz: 'Barra Z', balon: 'Balón medicinal', pelota: 'Pelota', rodillo: 'Rodillo', otro: 'Otro' };
const G_CAT = { fuerza: 'Fuerza', estira: 'Estiramiento', plio: 'Pliometría', olimp: 'Halterofilia', strong: 'Strongman', cardio: 'Cardio' };
const G_NIV = ['', 'Principiante', 'Intermedio', 'Avanzado'];
const EJI = {}; EJ.forEach(e => { EJI[e.id] = e; });
const gSin = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
EJ.forEach(e => { e.b = gSin(e.n + ' ' + e.en + ' ' + e.m.map(m => G_MUS[m]).join(' ')); });

/* Cardio: METs del Compendio de Actividades Físicas (Ainsworth y otros 2011; Herrmann y otros 2024). kcal = MET x kg x horas */
const G_CARDIO = [
  ['caminar', 'Caminar', [2.8, 3.5, 4.8], 'Walking_Treadmill', 'cam'], ['correr', 'Correr', [8.3, 9.8, 11.5], 'Running_Treadmill', 'cor'],
  ['bici', 'Bicicleta estática', [4.8, 6.8, 8.8], 'Bicycling_Stationary'], ['bicicalle', 'Bicicleta en la calle', [5.8, 8.0, 10.0], 'Bicycling'],
  ['eliptica', 'Elíptica', [4.6, 5.0, 6.5], 'Elliptical_Trainer'], ['remo', 'Remo en máquina', [4.8, 7.0, 8.5], 'Rowing_Stationary'],
  ['escaladora', 'Escaladora', [5.0, 8.0, 9.5], 'Stairmaster'], ['cuerda', 'Saltar la cuerda', [8.8, 11.8, 12.3], 'Rope_Jumping'],
  ['nadar', 'Nadar', [5.8, 7.0, 9.8], ''], ['hiit', 'HIIT o circuito', [6.0, 8.0, 10.0], 'Burpees'],
  ['boxeo', 'Boxeo o saco', [5.5, 7.8, 9.0], 'Shadow_Boxing'], ['baile', 'Baile o zumba', [5.0, 7.3, 8.0], ''],
  ['futbol', 'Fútbol', [5.0, 7.0, 10.0], ''], ['basquet', 'Básquet', [4.5, 6.5, 8.0], ''],
  ['senderismo', 'Senderismo', [5.3, 6.0, 7.8], 'Trail_Running_Walking'], ['yoga', 'Yoga o estiramiento', [2.3, 3.0, 4.0], ''],
  ['otro', 'Otra actividad', [3.5, 5.0, 8.0], ''],
];
const G_CI = {}; G_CARDIO.forEach(c => { G_CI[c[0]] = c; });
// MET según velocidad (km/h) para caminar y correr: más preciso si pones la distancia
const MET_CAM = [[3.2, 2.8], [4.0, 3.0], [4.8, 3.5], [5.6, 4.3], [6.4, 5.0], [7.2, 7.0]];
const MET_COR = [[6.4, 6.0], [8.0, 8.3], [9.7, 9.8], [11.3, 11.0], [12.9, 11.8], [14.5, 12.8], [16.1, 14.5]];
const interp = (t, v) => { if (v <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (v <= t[i][0]) { const [a, b] = [t[i - 1], t[i]]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]); } return t[t.length - 1][1]; };

/* Niveles de fuerza: 1RM estimado / peso corporal. Tablas de referencia aproximadas (estándares de fuerza usados en entrenamiento). */
const G_EST = {
  'Barbell_Bench_Press_-_Medium_Grip': ['Press de banca', [.5, .75, 1, 1.5, 2], [.25, .5, .75, 1, 1.25]],
  'Barbell_Squat': ['Sentadilla', [.75, 1.25, 1.5, 2.25, 2.75], [.5, .75, 1.25, 1.5, 2]],
  'Barbell_Full_Squat': ['Sentadilla', [.75, 1.25, 1.5, 2.25, 2.75], [.5, .75, 1.25, 1.5, 2]],
  'Barbell_Deadlift': ['Peso muerto', [1, 1.5, 2, 2.5, 3], [.5, 1, 1.25, 1.75, 2.5]],
  'Standing_Military_Press': ['Press militar', [.35, .55, .8, 1.05, 1.35], [.2, .35, .5, .75, 1]],
  'Barbell_Hip_Thrust': ['Hip thrust', [.75, 1.25, 1.75, 2.5, 3.25], [.5, 1, 1.5, 2.25, 3]],
};
const G_NF = ['Principiante', 'Novato', 'Intermedio', 'Avanzado', 'Élite'];

/* Rutinas sugeridas */
const G_RUT = [
  { n: 'Cuerpo completo A', d: 'Principiantes, 3 días por semana alternando A y B', ej: ['Barbell_Squat', 'Barbell_Bench_Press_-_Medium_Grip', 'Bent_Over_Barbell_Row', 'Dumbbell_Shoulder_Press', 'Lying_Leg_Curls', 'Plank'] },
  { n: 'Cuerpo completo B', d: 'Principiantes, alterna con la A', ej: ['Romanian_Deadlift', 'Incline_Dumbbell_Press', 'Wide-Grip_Lat_Pulldown', 'Dumbbell_Lunges', 'Side_Lateral_Raise', 'Cable_Crunch'] },
  { n: 'Torso', d: '4 días: torso y pierna, dos veces por semana', ej: ['Barbell_Bench_Press_-_Medium_Grip', 'Seated_Cable_Rows', 'Seated_Dumbbell_Press', 'Wide-Grip_Lat_Pulldown', 'Side_Lateral_Raise', 'Barbell_Curl', 'Triceps_Pushdown_-_Rope_Attachment'] },
  { n: 'Pierna', d: '4 días: alterna con Torso', ej: ['Barbell_Squat', 'Romanian_Deadlift', 'Leg_Press', 'Seated_Leg_Curl', 'Leg_Extensions', 'Standing_Calf_Raises', 'Hanging_Leg_Raise'] },
  { n: 'Empuje', d: 'Empuje, jalón y pierna: 3 o 6 días', ej: ['Barbell_Bench_Press_-_Medium_Grip', 'Incline_Dumbbell_Press', 'Seated_Dumbbell_Press', 'Side_Lateral_Raise', 'Triceps_Pushdown_-_Rope_Attachment', 'Cable_Rope_Overhead_Triceps_Extension'] },
  { n: 'Jalón', d: 'Espalda y bíceps', ej: ['Pullups', 'Seated_Cable_Rows', 'One-Arm_Dumbbell_Row', 'Face_Pull', 'Barbell_Curl', 'Hammer_Curls'] },
  { n: 'Glúteos y piernas', d: 'Enfocada en glúteos', ej: ['Barbell_Hip_Thrust', 'Romanian_Deadlift', 'Split_Squat_with_Dumbbells', 'Leg_Press', 'One-Legged_Cable_Kickback', 'Thigh_Abductor'] },
  { n: 'En casa, sin equipo', d: 'Para cuando no puedes ir al gimnasio', ej: ['Pushups', 'Bodyweight_Squat', 'Inverted_Row', 'Bodyweight_Walking_Lunge', 'Butt_Lift_Bridge', 'Plank', 'Mountain_Climbers'] },
].map(r => Object.assign(r, { ej: r.ej.filter(id => EJI[id]) }));
const G_POP = [...new Set(G_RUT.flatMap(r => r.ej).concat(EJ.filter(e => e.t.length).map(e => e.id)))];

// ---------- datos ----------
let G = null;
function gLeer() {
  try { G = JSON.parse(N.gymLeer() || '{}'); } catch (e) { G = {}; }
  G.ses = G.ses || []; G.peso = G.peso || []; G.rut = G.rut || [];
  G.metas = Object.assign({ pasos: 8000, semana: 3, peso: 0, marcas: [] }, G.metas);
  G.perfil = G.perfil || null;
  return G;
}
const gGuardar = () => N.gymGuardar(JSON.stringify(G));
const gUid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- unidades ----------
const LB = 2.20462;
const gU = () => (G.perfil && G.perfil.u) || 'kg';
const aU = kg => gU() === 'lb' ? kg * LB : kg;                 // kg → unidad que ves
const deU = v => gU() === 'lb' ? v / LB : v;                   // lo que escribes → kg
const gNum = n => (Math.round(n * 10) / 10).toString().replace(/\.0$/, '');
const gPeso = kg => gNum(aU(kg)) + ' ' + gU();
const redondea = kg => gU() === 'lb' ? Math.round(kg * LB / 2.5) * 2.5 / LB : Math.round(kg / 1.25) * 1.25;
const e1rm = (kg, r) => r <= 1 ? kg : kg * (1 + r / 30);       // Epley

// ---------- historia de un ejercicio ----------
function historia(id) {
  const out = [];
  for (const s of G.ses) for (const e of s.ej || []) if (e.id === id) { const ok = e.s.filter(x => x.ok && x.r > 0); if (ok.length) out.push({ ses: s, ej: e, sets: ok }); }
  return out;   // más reciente primero (G.ses va de nuevo a viejo)
}
function mejorDe(id, antesDe) {
  let m = { e1: 0, kg: 0, r: 0 };
  for (const s of G.ses) { if (antesDe && s.ini >= antesDe) continue;
    for (const e of s.ej || []) if (e.id === id) for (const x of e.s) if (x.ok && x.r > 0) {
      const v = e1rm(x.kg || 0, x.r); if (v > m.e1) m.e1 = v; if ((x.kg || 0) > m.kg || ((x.kg || 0) === m.kg && x.r > m.r)) { m.kg = x.kg || 0; m.r = x.r; } } }
  return m;
}

// ---------- objetivos: hasta 2 a la vez ----------
const OBJ_NOM = { hip: 'ganar músculo', fue: 'más fuerza', grasa: 'perder grasa', res: 'resistencia', salud: 'salud general' };
const objs = () => { const p = G.perfil || {}; return p.objs && p.objs.length ? p.objs : [p.obj || 'hip']; };
const tiene = o => objs().includes(o);
/* nombre y explicación de cada combinación (lo que dicen los estudios) */
function combo(l) {
  const k = [...l].sort().join('+');
  return ({
    'grasa+hip': ['Recomposición', 'Ganar músculo y perder grasa a la vez sí se puede, sobre todo si estás empezando, volviendo después de una pausa o tienes grasa de más. Pesas pesadas, mucha proteína y un déficit pequeño (Barakat y otros, 2020).'],
    'fue+hip': ['Fuerza y músculo', 'Básicos pesados (3 a 6 reps) para la fuerza y accesorios en 8 a 15 para el músculo.'],
    'fue+grasa': ['Definir sin perder fuerza', 'Mantener cargas pesadas mientras bajas de peso es lo que mejor conserva la fuerza y el músculo (Helms y otros, 2014).'],
    'grasa+res': ['Perder grasa con aguante', 'Series de 10 a 15 con descansos cortos y cardio. Separa cardio y pesas unas horas si puedes.'],
    'hip+res': ['Músculo y resistencia', 'Funcionan juntos: el cardio casi no frena el músculo si no es excesivo y lo separas de las pesas (Wilson y otros, 2012; Schumann y otros, 2022).'],
    'fue+res': ['Fuerza y resistencia', 'Se pueden combinar: la fuerza máxima casi no se afecta. Haz el cardio en otro momento del día o en otro día (Schumann y otros, 2022).'],
  })[k] || null;
}
const objTexto = () => { const l = objs(), c = l.length > 1 && combo(l); return c ? c[0].toLowerCase() : l.map(o => OBJ_NOM[o]).join(' y '); };

// ---------- experiencia real ----------
/* Lo que cuenta no es el tiempo desde que empezaste, sino el entrenamiento efectivo: con pausas y pocas
   sesiones por semana se avanza menos. Meses efectivos = meses totales × constancia × frecuencia. */
const CONST_F = { mucha: 1, bastante: 0.8, ratos: 0.5 }, DIAS_F = { '1-2': 0.7, '3-4': 1, '5+': 1.1 };
function experiencia(p) {
  p = p || G.perfil || {};
  if (!p.expMeses && p.expMeses !== 0) return { nivel: p.exp || 'nuevo', ef: null, volviendo: false };   // perfil antiguo
  const ef = Math.min(p.expMeses, Math.round(p.expMeses * (CONST_F[p.constancia] || 0.8) * (DIAS_F[p.dias] || 1)));
  const nivel = ef < 9 ? 'nuevo' : ef < 36 ? 'medio' : 'avanzado';
  return { nivel, ef, volviendo: p.ahora === 'pausa' && p.expMeses > 0, pausa: p.pausa };
}
const NIVEL_NOM = { nuevo: 'Principiante', medio: 'Intermedio', avanzado: 'Avanzado' };
const mesesTxt = m => m < 12 ? `${m} ${m === 1 ? 'mes' : 'meses'}` : `${Math.floor(m / 12)} ${Math.floor(m / 12) === 1 ? 'año' : 'años'}${m % 12 ? ` y ${m % 12} ${m % 12 === 1 ? 'mes' : 'meses'}` : ''}`;
/* series semanales por músculo según el nivel: los principiantes crecen con menos, los avanzados necesitan más */
const seriesMeta = () => ({ nuevo: [8, 12], medio: [10, 16], avanzado: [14, 20] })[experiencia().nivel];

// ---------- la sugerencia para hoy (doble progresión) ----------
function rango(e) {
  if (e.c === 'estira' || e.c === 'cardio') return null;
  const t = tiene;
  if (t('salud')) return [8, 12];
  if (t('fue') && t('hip')) return e.k ? [3, 6] : [8, 15];
  if (t('fue')) return e.k ? [3, 6] : [6, 10];          // fuerza (sola, con grasa o con resistencia)
  if (t('hip') && t('res')) return e.k ? [6, 10] : [12, 20];
  if (t('hip')) return e.k ? [6, 10] : [8, 15];          // músculo (solo o recomposición: en déficit se entrena pesado igual)
  return [10, 15];                                        // perder grasa / resistencia
}
function incremento(e) {
  const pierna = e.m.some(m => ['cua', 'fem', 'glu'].includes(m));
  if (e.e === 'mancuerna' || e.e === 'pesarusa') return gU() === 'lb' ? 5 / LB : 2;
  const av = experiencia().nivel === 'avanzado';   // en avanzados el progreso es lento: saltos más chicos
  if (pierna && e.k) return av ? (gU() === 'lb' ? 5 / LB : 2.5) : gU() === 'lb' ? 10 / LB : 5;
  return gU() === 'lb' ? 5 / LB : av && !e.k ? 1.25 : 2.5;
}
function sugerir(id) {
  const e = EJI[id], r = rango(e);
  if (!r) return { txt: e.c === 'estira' ? 'Mantén cada estiramiento 20 a 30 segundos, sin rebotes.' : '', kg: null, r: null };
  const h = historia(id)[0], X = experiencia();
  if (!h) return { txt: X.volviendo ? `Primera vez en la app. Como vuelves de una pausa, empieza con un 60 a 70% de lo que movías antes y busca ${r[0]} a ${r[1]} repeticiones cómodas. Recuperarás rápido.`
    : `Primera vez: empieza liviano y busca ${r[0]} a ${r[1]} repeticiones dejando 2 o 3 en reserva.`, kg: null, r: r[0] };
  const W = Math.max(...h.sets.map(s => s.kg || 0)), top = h.sets.filter(s => (s.kg || 0) === W), minR = Math.min(...top.map(s => s.r)), esf = h.ej.esf;
  // si hace semanas que no haces este ejercicio, se baja la carga y se vuelve a subir rápido (memoria muscular)
  const sem = Math.floor((Date.now() - h.ses.ini) / (7 * DIA));
  if (W > 0 && sem >= 4) {
    const f = sem < 9 ? 0.9 : sem < 26 ? 0.8 : 0.7, n = redondea(W * f);
    return { txt: `Hace ${sem} semanas que no lo haces. Empieza con ${gPeso(n)} (${Math.round((1 - f) * 100)}% menos) y busca ${r[0]} a ${r[1]} repeticiones. Por la memoria muscular, en pocas semanas vuelves a ${gPeso(W)}.`, kg: n, r: r[0] };
  }
  if (W === 0) {
    const mr = Math.max(...top.map(s => s.r));
    if (mr >= 20) return { txt: `Ya haces ${mr}: agrega peso o pasa a una variante más difícil.`, kg: 0, r: mr };
    return { txt: `La vez pasada: ${top.map(s => s.r).join(', ')} repeticiones. Hoy intenta 1 más en cada serie.`, kg: 0, r: mr + 1 };
  }
  if (minR >= r[1] || (esf === 'facil' && minR >= r[0])) {
    const n = redondea(W + incremento(e));
    return { txt: `Completaste ${top.length} ${top.length === 1 ? 'serie' : 'series'} de ${minR}+ con ${gPeso(W)}${esf === 'facil' ? ' y te pareció fácil' : ''}. Sube a ${gPeso(n)} y apunta a ${r[0]} repeticiones.`, kg: n, r: r[0], sube: true };
  }
  if (minR < r[0] - 1 || (esf === 'duro' && minR < r[0])) {
    const n = redondea(W * 0.9);
    return { txt: `La vez pasada llegaste a ${minR} con ${gPeso(W)}. Baja a ${gPeso(n)} para trabajar en ${r[0]} a ${r[1]}.`, kg: n, r: r[0] };
  }
  return { txt: `Mantén ${gPeso(W)} y busca 1 repetición más por serie, hasta llegar a ${r[1]}. Luego subes el peso.`, kg: W, r: Math.min(r[1], minR + 1) };
}
const descansoDe = e => { if (tiene('fue')) return e.k ? 180 : 120; if (tiene('hip')) return e.k ? 150 : 90; if (tiene('grasa') || tiene('res')) return e.k ? 90 : 60; return e.k ? 150 : 90; };

// ---------- nivel de fuerza ----------
function nivelFuerza(id) {
  const est = G_EST[id], p = G.perfil; if (!est || !p || !p.peso) return null;
  const m = mejorDe(id); if (!m.e1) return null;
  const tabla = p.sexo === 'm' ? est[2] : est[1], rel = m.e1 / p.peso;
  let n = -1; tabla.forEach((v, i) => { if (rel >= v) n = i; });
  const sig = tabla[n + 1];
  return { t: est[0], rel, n, nom: n < 0 ? 'Empezando' : G_NF[n], e1: m.e1, falta: sig ? sig * p.peso - m.e1 : 0, sigNom: G_NF[n + 1] || '', pct: sig ? Math.max(0, Math.min(100, ((rel - (tabla[n] || 0)) / (sig - (tabla[n] || 0))) * 100)) : 100 };
}

// ---------- calorías y pasos ----------
function tmb() {   // Mifflin-St Jeor (1990)
  const p = G.perfil; if (!p) return 0;
  return 10 * p.peso + 6.25 * p.altura - 5 * p.edad + (p.sexo === 'm' ? -161 : 5);
}
const pesoKg = () => (G.perfil && G.perfil.peso) || 70;
const kcalFuerza = min => 5.0 * pesoKg() * min / 60;
function kcalCardio(c) {
  const a = G_CI[c.a] || G_CI.otro;
  let met = a[2][c.int == null ? 1 : c.int];
  if (c.km && c.min && (c.a === 'caminar' || c.a === 'correr')) { const v = c.km / (c.min / 60); met = interp(v < 7.5 && c.a === 'caminar' ? MET_CAM : MET_COR, v); }
  return Math.round(met * pesoKg() * c.min / 60);
}
let gPasosCache = { dias: {}, perm: false, sensor: false };
function gPasos() { try { gPasosCache = JSON.parse(N.pasos()); } catch (e) { } return gPasosCache; }
const pasosDe = d => (gPasosCache.dias || {})[d] || 0;
const zancadaKm = () => { const p = G.perfil; return ((p && p.altura) || 165) * (p && p.sexo === 'm' ? 0.413 : 0.415) / 100000; };
const kcalPasos = n => Math.round(n * pesoKg() * 0.0005);

// ---------- semana ----------
function inicioSemana(t = Date.now()) { const d = new Date(t); d.setHours(0, 0, 0, 0); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return d.getTime(); }
function sesionesSemana() { const i = inicioSemana(); return G.ses.filter(s => s.ini >= i); }
function volumenSemana() {
  const v = {}; for (const k in G_MUS) v[k] = 0;
  for (const s of sesionesSemana()) for (const e of s.ej || []) { const x = EJI[e.id]; if (!x) continue;
    const n = e.s.filter(z => z.ok).length; x.m.forEach(m => v[m] += n); x.s.forEach(m => v[m] += n / 2); }
  return v;
}

// ---------- imágenes ----------
const gImg = (id, i = 0) => EJI[id] && EJI[id].i > i ? `gym/img/${id}_${i}.webp` : '';
const gFoto = (id, cls = '') => { const s = gImg(id); return s ? `<img class="${cls}" src="${s}" alt="" loading="lazy">` : `<span class="${cls} sin-foto" aria-hidden="true"></span>`; };

// =====================================================================
//  VISTA PRINCIPAL
// =====================================================================
function pintaGym() {
  if (!G) gLeer();
  const el = $('vGym');
  if (!G.perfil) { el.innerHTML = `<div class="vacio"><h2>Tu entrenador de bolsillo</h2><p>Registra tus pesos y repeticiones, te digo con cuánto intentar la próxima vez, cuento tus pasos y calorías, y te muestro tu nivel.</p>
    <div class="pie"><button class="btn btn-tinta" data-g="perfil">Empezar: mis datos</button></div></div>`; return; }
  const hoy = ymd(Date.now());
  gPasos();
  const sem = sesionesSemana(), metaSem = G.metas.semana || 3, act = G.activa;
  const dias = [...Array(7)].map((_, i) => { const t = inicioSemana() + i * DIA, d = ymd(t), c = G.ses.filter(s => ymd(s.ini) === d).length;
    return { l: ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'][i], n: new Date(t).getDate(), hoy: d === hoy, ok: c > 0, c }; });
  const vol = volumenSemana(), grandes = ['pec', 'dor', 'esp', 'hom', 'bic', 'tri', 'cua', 'fem', 'glu', 'pan', 'abd'];
  const niveles = Object.keys(G_EST).map(nivelFuerza).filter(Boolean).filter((n, i, a) => a.findIndex(x => x.t === n.t) === i);
  const rec = recuperacion(), minSem = minutosSemana(), racha = rachaSemanas();
  const RA = 100, ARC = 2 * Math.PI * RA * 0.75;
  el.innerHTML = `
    ${act ? `<button class="g-continuar" data-g="continuar"><b>Entrenamiento en curso</b><span>${esc(act.nom || 'Libre')}, ${Math.round((Date.now() - act.ini) / 60000)} min. Toca para seguir</span></button>` : ''}
    <div class="g-recu" id="gRecu">${rec.map(m => `<section class="g-gauge">
        <svg viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="${RA}" class="g-arco" style="stroke-dasharray:${ARC} 999"/>
          <circle cx="120" cy="120" r="${RA}" class="g-arco valor ${m.pct >= 90 ? 'listo' : ''}" style="stroke-dasharray:${Math.max(6, ARC * m.pct / 100)} 999"/></svg>
        <div><b>${G_MUS[m.k]}</b><strong>${m.pct}%</strong><em class="${m.pct >= 90 ? 'listo' : ''}">${m.pct >= 90 ? 'Listo para entrenar' : m.falta}</em><small>${m.ult ? 'Último: ' + diaTxt(m.ult) : 'Sin entrenar todavía'}</small></div>
      </section>`).join('')}</div>
    <div class="g-puntos" id="gDots">${rec.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>

    <div class="g-acciones">
      <button class="btn btn-tinta" data-g="${act ? 'continuar' : 'vacio'}">${act ? 'Seguir' : 'Empezar libre'}</button>
      <button class="btn btn-violeta" data-g="generar"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.4L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.6z"/></svg> Generar</button>
    </div>

    <article class="tarjeta g-semana">
      <button class="g-sem-tit" data-g="progreso"><b>Mi semana</b><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>
      <div class="g-dias">${dias.map(d => `<span class="${d.ok ? 'ok' : ''}${d.hoy ? ' hoy' : ''}"><i>${d.ok ? ICO_PESA : d.n}${d.c > 1 ? `<sup>${d.c}</sup>` : ''}</i>${d.l}</span>`).join('')}</div>
      <div class="g-sem-pie">
        <div class="g-racha"><svg viewBox="0 0 24 24"><path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12z"/></svg><p><b>${racha}</b> ${racha === 1 ? 'semana' : 'semanas'}<small>de racha</small></p></div>
        <div class="g-minutos"><span class="mini-anillo" style="--p:${Math.min(100, minSem / 150 * 100)}"><svg viewBox="0 0 24 24"><path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12z"/></svg></span><p><b>${minSem}</b> / 150<small>minutos</small></p></div>
      </div>
    </article>

    <article class="tarjeta g-pasos" id="gPasosCard">${tarjetaPasos()}</article>

    <section class="grupo">
      <div class="g-tit"><h3>Mis rutinas</h3><button class="enlace" data-g="todas">Ver todas</button></div>
      <div class="g-rutinas">${G.rut.map((r, i) => rutinaCard(r, 'u' + i)).join('')}${G_RUT.map((r, i) => rutinaCard(r, 's' + i)).join('')}</div>
    </section>

    <section class="grupo">
      <h3>Series por músculo esta semana</h3>
      <div class="tarjeta g-vol">
        ${grandes.map(m => { const v = Math.round(vol[m]), sm = seriesMeta(); return `<div class="g-vfila"><span>${G_MUS[m]}</span><div class="g-vbar"><i style="width:${Math.min(100, v / 20 * 100)}%" class="${v >= sm[0] ? 'ok' : ''}"></i><em style="left:${sm[0] / 20 * 100}%"></em></div><b>${v}</b></div>`; }).join('')}
        <p class="sub">Para tu nivel (${NIVEL_NOM[experiencia().nivel].toLowerCase()}) la marca es ${seriesMeta()[0]} series por semana en cada grupo, y hasta ${seriesMeta()[1]} si te recuperas bien.</p>
      </div>
    </section>

    ${niveles.length ? `<section class="grupo"><h3>Tu nivel de fuerza</h3><div class="tarjeta">${niveles.map(n => `<div class="g-nivel"><div><b>${n.t}</b><small>1RM estimado ${gPeso(n.e1)}, ${n.rel.toFixed(2).replace('.', ',')} × tu peso corporal</small>
      <span class="barra"><i style="width:${n.pct}%"></i></span><small>${n.sigNom ? `Te faltan ${gPeso(n.falta)} para ${n.sigNom}` : 'Nivel máximo de la tabla'}</small></div><span class="g-chip">${n.nom}</span></div>`).join('')}</div></section>` : ''}

    <section class="grupo">
      <h3>Últimos entrenamientos</h3>
      ${G.ses.length ? `<ul class="lista">${G.ses.slice(0, 8).map((s, i) => `<li class="fila"><button class="txt g-ses" data-gses="${i}"><b>${esc(s.nom || (s.ej && s.ej.length ? 'Entrenamiento' : 'Cardio'))}</b>
        <small><span>${diaTxt(s.ini).replace(/^./, c => c.toUpperCase())}</span><span>${Math.max(1, Math.round((s.fin - s.ini) / 60000))} min</span><span>${s.kcal || 0} kcal</span>${s.prs ? `<span class="rojo">${s.prs} ${s.prs === 1 ? 'marca' : 'marcas'}</span>` : ''}</small></button></li>`).join('')}</ul>`
      : '<div class="vacio"><p>Aquí verás tus entrenamientos. Empieza uno y registra tus series.</p></div>'}
    </section>

    <div class="g-menu">
      ${[['cardio', 'Cardio', 'registrar y calorías'], ['biblio', 'Ejercicios', '880 con fotos'], ['progreso', 'Progreso', 'peso y marcas'], ['metas', 'Metas', 'pasos, semana, marcas'], ['calc', 'Calculadoras', '1RM, discos, calorías'], ['guia', 'Guía', 'lo que dice la ciencia']]
        .map(([k, t, s]) => `<button data-g="${k}"><b>${t}</b><small>${s}</small></button>`).join('')}
    </div>
    <button class="enlace g-misdatos" data-g="perfil">Mis datos: ${gPeso(G.perfil.peso)}, ${objTexto()}. Cambiar</button>`;
  const car = $('gRecu');
  car.onscroll = () => { const i = Math.round(car.scrollLeft / car.clientWidth); document.querySelectorAll('#gDots i').forEach((d, j) => d.classList.toggle('on', i === j)); };
}
function hojaMas() {
  abreHoja(`<h2>¿Qué quieres anotar?</h2><div class="chips grandes">
    <button class="chip" data-mas="ent">Entrenamiento<small>elige rutina o vacío</small></button>
    <button class="chip" data-mas="gen">Generar uno<small>según tu recuperación</small></button>
    <button class="chip" data-mas="cardio">Cardio<small>correr, bici, nadar…</small></button>
    <button class="chip" data-mas="peso">Mi peso de hoy<small>para ver la tendencia</small></button></div>`, h => {
    h.onclick = e => { const b = e.target.closest('[data-mas]'); if (!b) return; cierraHoja();
      ({ ent: () => G.activa ? abreSesion() : hojaEmpezar(), gen: () => G.activa ? abreSesion() : generar(), cardio: cardioSuelto, peso: progreso })[b.dataset.mas](); };
  });
}
const ICO_PESA = '<svg viewBox="0 0 24 24"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>';
const ICO_CORAZON = '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/><path d="M8 12h2l1.5-2.5L13 14l1-2h2"/></svg>';
function rutinaCard(r, k) {
  const mus = [...new Set(r.ej.flatMap(id => EJI[id] ? EJI[id].m : []))].map(m => G_MUS[m]);
  return `<button class="g-rut" data-grut="${k}"><span class="g-rut-foto">${gFoto(r.ej[0])}</span><b>${esc(r.n)}</b>
    <small>${mus.slice(0, 2).join(', ')}${mus.length > 2 ? ' y ' + (mus.length - 2) + ' más' : ''}</small><em class="g-dur">${duracion(r)} min</em></button>`;
}
/* duración estimada: cada serie ~40 s de trabajo + su descanso */
function duracion(r) {
  const seg = r.ej.reduce((t, id) => { const e = EJI[id]; return e ? t + 3 * (40 + (e.c === 'estira' ? 20 : descansoDe(e))) : t; }, 0);
  return Math.max(5, Math.round(seg / 60 / 5) * 5);
}

/* ---------- recuperación muscular ----------
   Un músculo trabajado con más series necesita más tiempo: 24 h + 8 h por serie, entre 36 y 96 h.
   Se suele recomendar 48 a 72 h antes de volver a trabajar fuerte el mismo grupo (ACSM, 2009). */
function recuperacion() {
  const orden = ['cua', 'pec', 'dor', 'glu', 'fem', 'hom', 'esp', 'bic', 'tri', 'pan', 'abd'], ahora = Date.now();
  return orden.map(k => {
    let ult = 0, n = 0;
    for (const s of G.ses) { let x = 0; for (const e of s.ej || []) { const ej = EJI[e.id]; if (!ej) continue; const ok = e.s.filter(z => z.ok !== false).length;
        if (ej.m.includes(k)) x += ok; else if (ej.s.includes(k)) x += ok / 2; }
      if (x > 0) { ult = s.fin || s.ini; n = x; break; } }
    if (!ult) return { k, pct: 100, ult: 0, falta: '' };
    const h = Math.min(96, Math.max(36, 24 + 8 * n)), pas = (ahora - ult) / 3600000, pct = Math.min(100, Math.round(pas / h * 100)), quedan = Math.max(0, h - pas);
    return { k, pct, ult, falta: quedan >= 24 ? 'Le faltan ' + Math.ceil(quedan / 24) + (Math.ceil(quedan / 24) === 1 ? ' día' : ' días') : 'Le faltan ' + Math.ceil(quedan) + ' h' };
  }).sort((a, b) => (a.ult ? 0 : 1) - (b.ult ? 0 : 1) || a.pct - b.pct);
}

/* ---------- generar un entrenamiento con lo que ya se recuperó y lo que menos has trabajado esta semana ---------- */
function generar() {
  const rec = recuperacion(), vol = volumenSemana();
  const listos = rec.filter(m => m.pct >= 85 && m.k !== 'abd').sort((a, b) => vol[a.k] - vol[b.k]);
  if (!listos.length) return toast('Todo está recuperándose. Hoy toca descanso o cardio suave.');
  const elegidos = listos.slice(0, 3).map(m => m.k), ej = [];
  const lugar = (G.perfil && G.perfil.lugar) || 'gym';
  for (const k of elegidos) {
    const cands = G_POP.map(id => EJI[id]).filter(e => e && e.m.includes(k) && e.c !== 'estira' && (lugar === 'casa' ? ['cuerpo', 'mancuerna', 'banda'].includes(e.e) : true) && !ej.includes(e.id));
    const comp = cands.find(e => e.k), ais = cands.find(e => !e.k && e !== comp);
    [comp, ais].filter(Boolean).forEach(e => ej.push(e.id));
  }
  if (rec.find(m => m.k === 'abd').pct >= 85) { const a = G_POP.map(id => EJI[id]).find(e => e && e.m.includes('abd') && !ej.includes(e.id)); if (a) ej.push(a.id); }
  const r = { n: elegidos.map(k => G_MUS[k]).join(', ').replace(/, ([^,]*)$/, ' y $1'), d: 'Generado con tus músculos recuperados', ej };
  abrePanel('Entrenamiento generado', `<p class="sub">Elegí los músculos que ya se recuperaron y que menos series llevan esta semana: <b>${esc(r.n.toLowerCase())}</b>. Unos ${duracion(r)} minutos.</p>
    <ul class="g-lista">${ej.map(id => `<li><button data-ej="${id}">${gFoto(id, 'g-mini')}<span><b>${esc(EJI[id].n)}</b><small>${esc(sugerir(id).txt)}</small></span></button></li>`).join('')}</ul>
    <div class="pie"><button class="btn btn-claro" id="genOtra">Otra opción</button><button class="btn btn-tinta" id="genEmp">Empezar</button></div>`, c => {
    c.querySelector('.g-lista').onclick = e => { const b = e.target.closest('[data-ej]'); if (b) detalle(b.dataset.ej); };
    $('genEmp').onclick = () => { pilaPanel.length = 0; muestraPanel(); empezar(r); };
    $('genOtra').onclick = () => { G_POP.push(...G_POP.splice(0, 6)); cierraPanel(); generar(); };
  });
}

function minutosSemana() {
  const i = inicioSemana();
  return Math.round(G.ses.filter(s => s.ini >= i).reduce((t, s) => t + (s.fin - s.ini) / 60000, 0));
}
function rachaSemanas() {
  const meta = G.metas.semana || 3; let n = 0, w = inicioSemana();
  const cuenta = t => G.ses.filter(s => s.ini >= t && s.ini < t + 7 * DIA).length;
  if (cuenta(w) >= meta) n++;
  for (w -= 7 * DIA; cuenta(w) >= meta && n < 520; w -= 7 * DIA) n++;
  return n;
}
function tarjetaPasos() {
  const ps = gPasosCache, hoy = ymd(Date.now()), pasos = pasosDe(hoy), meta = G.metas.pasos || 8000, pct = Math.min(100, pasos / meta * 100);
  if (pasos >= meta && ps.perm) setTimeout(() => premioUnaVez('pasos-' + hoy, 15, 'gPasos', 'Llegaste a tu meta de pasos'), 0);
  if (!ps.sensor) return '<p class="sub">Este celular no tiene contador de pasos.</p>';
  if (!ps.perm) return `<div class="g-pasos-off"><p><b>Cuenta tus pasos</b><small>Con el celular encima, sin abrir la app.</small></p><button class="btn btn-tinta chico" data-g="pasos">Activar</button></div>`;
  return `<span class="mini-anillo grande coral" style="--p:${pct}"><svg viewBox="0 0 24 24"><path d="M8 20c-1.5 0-2.5-1-2.5-2.6 0-2 1-3.4 2.6-3.4 1.4 0 2 1 2 2.6S9.4 20 8 20zM16 13c-1.5 0-2.5-1-2.5-2.6 0-2 1-3.4 2.6-3.4 1.4 0 2 1 2 2.6S17.4 13 16 13z"/></svg></span>
    <p class="g-pasos-n"><b>${pasos.toLocaleString('es')}</b> / ${meta.toLocaleString('es')}<small>pasos hoy</small></p>
    <p class="g-pasos-x"><b>${gNum(pasos * zancadaKm())} km</b><small>${kcalPasos(pasos)} kcal</small></p>`;
}
function gRefrescarPasos() { if (!G || !G.perfil || !$('gPasosCard')) return; gPasos(); $('gPasosCard').innerHTML = tarjetaPasos(); }
const rutinaDe = k => k[0] === 'u' ? G.rut[+k.slice(1)] : G_RUT[+k.slice(1)];

function premioUnaVez(clave, pts, stat, motivo) {
  const dados = (D.pr && D.pr.gymDados) || {};
  if (dados[clave]) return 0;
  usar(N.premioGym(clave, pts, stat));
  if (motivo) toast(motivo + ': +' + pts + ' puntos');
  return pts;
}

// =====================================================================
//  PANEL (pantallas completas del gimnasio)
// =====================================================================
const pilaPanel = [];
function abrePanel(titulo, html, alAbrir, opciones = {}) {
  pilaPanel.push({ titulo, html, alAbrir, opciones });
  muestraPanel();
}
function muestraPanel() {
  const p = pilaPanel[pilaPanel.length - 1], el = $('panel');
  if (!p) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = `<header class="p-top"><button class="ico" id="pAtras" aria-label="Volver"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${p.titulo}</h2>${p.opciones.derecha || ''}</header><div class="p-cuerpo" id="pCuerpo">${typeof p.html === 'function' ? p.html() : p.html}</div>`;
  el.scrollTop = 0;
  $('pAtras').onclick = cierraPanel;
  if (p.alAbrir) p.alAbrir($('pCuerpo'));
}
function cierraPanel() { pilaPanel.pop(); muestraPanel(); if (!pilaPanel.length && vista === 'gym' && $('sesion').hidden) pinta(); }

// ---------- biblioteca y elegir ejercicio ----------
function biblioteca(alElegir, titulo = 'Ejercicios') {
  let filtroM = '', filtroE = '', q = '';
  const usados = {}; G.ses.forEach(s => (s.ej || []).forEach(e => usados[e.id] = (usados[e.id] || 0) + 1));
  abrePanel(titulo, `
    <div class="g-buscar"><input id="bQ" placeholder="Buscar: sentadilla, press, remo…" autocomplete="off" enterkeyhint="search"></div>
    <div class="chips g-filtros" id="bM"><button class="chip on" data-m="">Todos</button>${Object.keys(G_MUS).map(k => `<button class="chip" data-m="${k}">${G_MUS[k]}</button>`).join('')}</div>
    <div class="chips g-filtros" id="bE"><button class="chip on" data-e="">Todo el equipo</button>${['barra', 'mancuerna', 'maquina', 'polea', 'cuerpo', 'pesarusa', 'banda', 'barraz'].map(k => `<button class="chip" data-e="${k}">${G_EQ[k]}</button>`).join('')}</div>
    <p class="sub" id="bN"></p><ul class="g-lista" id="bL"></ul>`, c => {
    const pinta2 = () => {
      const qq = gSin(q.trim()), palabras = qq.split(/\s+/).filter(Boolean);
      let l = EJ.filter(e => (!filtroM || e.m.includes(filtroM)) && (!filtroE || e.e === filtroE) && palabras.every(w => e.b.includes(w)));
      const orden = e => (usados[e.id] ? -1000 - usados[e.id] : 0) + (G_POP.includes(e.id) ? -500 + G_POP.indexOf(e.id) : 0) + (e.c === 'estira' ? 300 : 0) + (e.c === 'strong' ? 200 : 0);
      l.sort((a, b) => orden(a) - orden(b) || a.n.localeCompare(b.n));
      $('bN').textContent = l.length + (l.length === 1 ? ' ejercicio' : ' ejercicios');
      $('bL').innerHTML = l.slice(0, 160).map(e => `<li><button data-ej="${e.id}">${gFoto(e.id, 'g-mini')}<span><b>${esc(e.n)}</b><small>${e.m.map(m => G_MUS[m]).join(', ')}, ${G_EQ[e.e].toLowerCase()}</small></span>${usados[e.id] ? `<em>${usados[e.id]}×</em>` : ''}</button></li>`).join('')
        + (l.length > 160 ? '<li class="sub">Escribe o filtra para ver más.</li>' : '');
    };
    $('bQ').oninput = e => { q = e.target.value; pinta2(); };
    c.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { filtroM = b.dataset.m; c.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x === b)); pinta2(); });
    c.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { filtroE = b.dataset.e; c.querySelectorAll('[data-e]').forEach(x => x.classList.toggle('on', x === b)); pinta2(); });
    $('bL').onclick = e => { const b = e.target.closest('[data-ej]'); if (!b) return; detalle(b.dataset.ej, alElegir); };
    pinta2();
  });
}

let animFotos;
function detalle(id, alElegir) {
  const e = EJI[id], h = historia(id), m = mejorDe(id), nf = nivelFuerza(id), sg = sugerir(id);
  clearInterval(animFotos);
  abrePanel(esc(e.n), `
    <div class="g-fotos">${e.i ? `<img id="dFoto" src="${gImg(id, 0)}" alt="${esc(e.n)}">` : '<span class="sin-foto grande"></span>'}${e.i > 1 ? '<span class="g-fase" id="dFase">Inicio</span>' : ''}</div>
    <div class="chips g-etqs"><span class="g-chip rojo">${e.m.map(x => G_MUS[x]).join(', ')}</span>${e.s.length ? `<span class="g-chip">También: ${e.s.map(x => G_MUS[x].toLowerCase()).join(', ')}</span>` : ''}<span class="g-chip">${G_EQ[e.e]}</span><span class="g-chip">${G_NIV[e.l]}</span></div>
    ${alElegir ? `<button class="btn btn-tinta ancho" id="dElegir">${alElegir.texto || 'Agregar al entrenamiento'}</button>` : ''}
    ${sg.txt && e.c !== 'cardio' ? `<div class="g-sug"><b>Para la próxima</b>${esc(sg.txt)}</div>` : ''}
    ${e.t.length ? `<section class="grupo"><h3>Cómo hacerlo</h3><ol class="g-pasos">${e.t.map(x => `<li>${esc(x)}</li>`).join('')}</ol></section>`
      : e.x.length ? `<details class="g-ingles"><summary>Cómo hacerlo (instrucciones originales en inglés)</summary><ol class="g-pasos">${e.x.map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>` : ''}
    ${m.e1 ? `<section class="grupo"><h3>Tu historial</h3><div class="cifras g-cifras"><div><b>${gPeso(m.kg)}</b><small>mejor peso${m.r ? ' (' + m.r + ' reps)' : ''}</small></div><div><b>${gPeso(m.e1)}</b><small>1RM estimado</small></div><div><b>${h.length}</b><small>${h.length === 1 ? 'vez' : 'veces'}</small></div></div>
      ${grafica(h.slice().reverse().map(x => [x.ses.ini, Math.max(...x.sets.map(s => e1rm(s.kg || 0, s.r)))]))}
      ${nf ? `<p class="sub">Nivel: <b>${nf.nom}</b>${nf.sigNom ? `. Te faltan ${gPeso(nf.falta)} de 1RM para ${nf.sigNom}.` : ''}</p>` : ''}
      <ul class="lista g-hist">${h.slice(0, 6).map(x => `<li class="fila"><div class="txt"><b>${diaTxt(x.ses.ini).replace(/^./, c => c.toUpperCase())}</b><small>${x.sets.map(s => (s.kg ? gNum(aU(s.kg)) + '×' : '') + s.r).join('  ')}</small></div></li>`).join('')}</ul></section>`
      : `<p class="sub">Todavía no lo registras. Cuando lo hagas, aquí verás tu progreso.</p>`}`, c => {
    if (alElegir) $('dElegir').onclick = () => { clearInterval(animFotos); alElegir(id); };
    if (e.i > 1) { let f = 0; animFotos = setInterval(() => { if (!document.body.contains($('dFoto'))) return clearInterval(animFotos); f = 1 - f; $('dFoto').src = gImg(id, f); $('dFase').textContent = f ? 'Final' : 'Inicio'; }, 1100); }
  });
}

function grafica(puntos, opc = {}) {
  if (puntos.length < 2) return '';
  const W = 320, H = 120, P = 10, xs = puntos.map(p => p[0]), ys = puntos.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) * 0.97, y1 = Math.max(...ys) * 1.02;
  const X = x => P + (x - x0) / Math.max(1, x1 - x0) * (W - 2 * P), Y = y => H - P - (y - y0) / Math.max(0.001, y1 - y0) * (H - 2 * P);
  const d = puntos.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ');
  const ult = puntos[puntos.length - 1];
  return `<figure class="g-graf"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${d}" class="linea"/>${puntos.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3"/>`).join('')}</svg>
    <figcaption><span>${gNum(aU(Math.min(...ys)))}</span><span>${opc.etiqueta || '1RM estimado'}: ${gPeso(ult[1])}</span><span>${gNum(aU(Math.max(...ys)))}</span></figcaption></figure>`;
}

// =====================================================================
//  ENTRENAMIENTO EN CURSO
// =====================================================================
let relojSes, descanso = null;
function empezar(rutina) {
  if (!G.activa) {
    G.activa = { id: gUid(), ini: Date.now(), nom: rutina ? rutina.n : '', ej: (rutina ? rutina.ej : []).map(id => nuevoEj(id)) };
    gGuardar();
  } else if (rutina) toast('Ya tienes un entrenamiento abierto');
  abreSesion();
}
function nuevoEj(id) {
  const sg = sugerir(id), e = EJI[id], n = e.c === 'estira' ? 2 : 3, prev = (historia(id)[0] || {}).sets || [];
  return { id, s: [...Array(Math.max(n, Math.min(prev.length, 5)))].map(() => ({ kg: null, r: null, ok: false })), sg: sg.kg != null ? { kg: sg.kg, r: sg.r } : null };
}
function abreSesion() { const nueva = $('sesion').hidden; $('sesion').hidden = false; pintaSesion(); if (nueva) $('sesion').scrollTop = 0; clearInterval(relojSes); relojSes = setInterval(tic, 1000); }
function minimizaSesion() { $('sesion').hidden = true; clearInterval(relojSes); if (vista === 'gym') pinta(); }
const mmss = s => Math.floor(s / 60) + ':' + pad(Math.floor(s % 60));
function tic() {
  const a = G.activa; if (!a) return;
  const t = $('sReloj'); if (t) t.textContent = mmss((Date.now() - a.ini) / 1000);
  if (descanso) {
    const quedan = Math.max(0, Math.ceil((descanso.fin - Date.now()) / 1000)), b = $('sDescanso');
    if (b) { b.hidden = false; b.querySelector('b').textContent = mmss(quedan); b.querySelector('i').style.width = (100 - quedan / descanso.total * 100) + '%'; }
    if (quedan <= 0) { pita(); descanso = null; if (b) b.hidden = true; }
  }
}
function pita() {
  try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) { }
  try { const ac = new (window.AudioContext || window.webkitAudioContext)(), o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(.25, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + .6); o.start(); o.stop(ac.currentTime + .6); } catch (e) { }
  toast('Descanso terminado: siguiente serie');
}

function pintaSesion() {
  const a = G.activa; if (!a) return;
  const anterior = id => (historia(id)[0] || {}).sets || [];
  $('sesion').innerHTML = `
    <header class="s-top">
      <button class="ico" id="sMin" aria-label="Minimizar"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
      <div><input id="sNom" value="${esc(a.nom)}" placeholder="Entrenamiento" maxlength="40"><span id="sReloj">${mmss((Date.now() - a.ini) / 1000)}</span></div>
      <button class="btn btn-rojo-lleno chico" id="sFin">Terminar</button>
    </header>
    <div class="s-cuerpo">
      ${a.ej.map((x, i) => { const e = EJI[x.id], ant = anterior(x.id), sg = sugerir(x.id), r = rango(e), todos = x.s.length && x.s.every(s => s.ok);
        return `<article class="s-ej" data-i="${i}">
          <header><button class="s-ej-tit" data-det="${x.id}">${gFoto(x.id, 'g-mini')}<span><b>${esc(e.n)}</b><small>${e.m.map(m => G_MUS[m]).join(', ')}${r ? `, ${r[0]}–${r[1]} reps` : ''}</small></span></button>
            <button class="ico chico" data-quitar="${i}" aria-label="Quitar ejercicio"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
          ${sg.txt ? `<p class="s-sug ${sg.sube ? 'sube' : ''}">${esc(sg.txt)}</p>` : ''}
          <table class="s-tabla"><thead><tr><th>Serie</th><th>Anterior</th><th>${gU()}</th><th>Reps</th><th></th></tr></thead><tbody>
          ${x.s.map((s, j) => { const p = ant[j], phKg = x.sg && x.sg.kg ? gNum(aU(x.sg.kg)) : p && p.kg ? gNum(aU(p.kg)) : '', phR = x.sg && x.sg.r ? x.sg.r : p ? p.r : '';
            return `<tr class="${s.ok ? 'ok' : ''}"><td><button class="s-num" data-borrar="${i}.${j}" aria-label="Borrar serie ${j + 1}">${j + 1}</button></td><td class="s-ant">${p ? (p.kg ? gNum(aU(p.kg)) + '×' : '') + p.r : '–'}</td>
              <td><input inputmode="decimal" data-kg="${i}.${j}" value="${s.kg != null ? gNum(aU(s.kg)) : ''}" placeholder="${phKg}"></td>
              <td><input inputmode="numeric" data-r="${i}.${j}" value="${s.r != null ? s.r : ''}" placeholder="${phR}"></td>
              <td><button class="s-ok" data-ok="${i}.${j}" aria-label="Serie hecha">${ICO.check}</button></td></tr>`; }).join('')}
          </tbody></table>
          <button class="enlace" data-mas="${i}">+ Agregar serie</button>
          ${todos ? `<div class="s-esf"><span>¿Cómo se sintió?</span>${[['facil', 'Fácil'], ['justo', 'Justo'], ['duro', 'Al límite']].map(([k, t]) => `<button class="chip${x.esf === k ? ' on' : ''}" data-esf="${i}.${k}">${t}</button>`).join('')}</div>` : ''}
        </article>`; }).join('')}
      <button class="btn btn-tinta ancho" id="sAgregar">+ Agregar ejercicio</button>
      ${a.cardio && a.cardio.length ? `<div class="tarjeta">${a.cardio.map(c => `<p>${G_CI[c.a][1]}: ${c.min} min${c.km ? ', ' + c.km + ' km' : ''}, ${c.kcal} kcal</p>`).join('')}</div>` : ''}
      <button class="enlace" id="sCardio">+ Agregar cardio a este entrenamiento</button>
      <button class="enlace rojo" id="sDescartar">Descartar entrenamiento</button>
    </div>
    <div class="s-descanso" id="sDescanso" ${descanso ? '' : 'hidden'}><span>Descanso</span><b>0:00</b><button data-des="-15">−15</button><button data-des="15">+15</button><button data-des="0">Saltar</button><i></i></div>`;
  tic();
}

function sesEvento(e) {
  const a = G.activa; if (!a) return;
  const b = e.target.closest('button');
  if (e.type === 'change' || e.type === 'input') {
    const t = e.target, k = t.dataset.kg || t.dataset.r; if (!k) { if (t.id === 'sNom') { a.nom = t.value.trim(); gGuardar(); } return; }
    const [i, j] = k.split('.').map(Number), s = a.ej[i].s[j], v = parseFloat(String(t.value).replace(',', '.'));
    if (t.dataset.kg) s.kg = isNaN(v) ? null : deU(v); else s.r = isNaN(v) ? null : Math.round(v);
    if (e.type === 'change') gGuardar();
    return;
  }
  if (!b) return;
  const ds = b.dataset;
  if (b.id === 'sMin') return minimizaSesion();
  if (b.id === 'sFin') return terminar();
  if (b.id === 'sAgregar') return biblioteca(id => { a.ej.push(nuevoEj(id)); gGuardar(); pilaPanel.length = 0; muestraPanel(); pintaSesion(); toast('Agregado'); }, 'Agregar ejercicio');
  if (b.id === 'sCardio') return hojaCardio(c => { a.cardio = (a.cardio || []).concat(c); gGuardar(); pintaSesion(); });
  if (b.id === 'sDescartar') return abreHoja(`<h2>¿Descartar este entrenamiento?</h2><p class="sub">Se borran las series que anotaste hoy.</p><div class="pie"><button class="btn btn-claro" id="xNo">No</button><button class="btn btn-rojo" id="xSi">Descartar</button></div>`,
    () => { $('xNo').onclick = cierraHoja; $('xSi').onclick = () => { G.activa = null; descanso = null; gGuardar(); cierraHoja(); minimizaSesion(); toast('Entrenamiento descartado'); }; });
  if (ds.det) return detalle(ds.det);
  if (ds.quitar) { a.ej.splice(+ds.quitar, 1); gGuardar(); return pintaSesion(); }
  if (ds.mas) { const x = a.ej[+ds.mas], u = x.s[x.s.length - 1]; x.s.push({ kg: u ? u.kg : null, r: null, ok: false }); gGuardar(); return pintaSesion(); }
  if (ds.borrar) { const [i, j] = ds.borrar.split('.').map(Number); if (a.ej[i].s.length > 1) { a.ej[i].s.splice(j, 1); gGuardar(); pintaSesion(); } return; }
  if (ds.esf) { const [i, k] = ds.esf.split('.'); a.ej[+i].esf = a.ej[+i].esf === k ? '' : k; gGuardar(); return pintaSesion(); }
  if (ds.des) { if (!descanso) return; const v = +ds.des; if (!v) { descanso = null; $('sDescanso').hidden = true; } else { descanso.fin += v * 1000; descanso.total = Math.max(5, descanso.total + v); } return tic(); }
  if (ds.ok) {
    const [i, j] = ds.ok.split('.').map(Number), x = a.ej[i], s = x.s[j], fila = b.closest('tr');
    if (!s.ok) {   // si dejó vacío, usa lo sugerido (el texto gris)
      if (s.kg == null) { const ph = parseFloat(fila.querySelector('[data-kg]').placeholder); s.kg = isNaN(ph) ? 0 : deU(ph); }
      if (s.r == null) { const ph = parseInt(fila.querySelector('[data-r]').placeholder, 10); if (isNaN(ph)) { toast('Escribe cuántas repeticiones hiciste'); fila.querySelector('[data-r]').focus(); return; } s.r = ph; }
      s.ok = true; const seg = descansoDe(EJI[x.id]); descanso = { fin: Date.now() + seg * 1000, total: seg };
      // propaga el peso a las series siguientes vacías
      x.s.slice(j + 1).forEach(z => { if (z.kg == null && !z.ok) z.kg = s.kg; });
    } else s.ok = false;
    gGuardar(); pintaSesion();
  }
}

function terminar() {
  const a = G.activa, hechos = a.ej.map(x => Object.assign({}, x, { s: x.s.filter(s => s.ok && s.r > 0) })).filter(x => x.s.length);
  if (!hechos.length && !(a.cardio && a.cardio.length)) return toast('Marca al menos una serie con ✓ o agrega cardio');
  const fin = Date.now(), min = Math.max(1, Math.round((fin - a.ini) / 60000));
  const prs = [];
  for (const x of hechos) {
    const antes = mejorDe(x.id, a.ini), hoy = Math.max(...x.s.map(s => e1rm(s.kg || 0, s.r))), hoyKg = Math.max(...x.s.map(s => s.kg || 0));
    if (antes.e1 > 0 && (hoy > antes.e1 + 0.01 || hoyKg > antes.kg + 0.01)) prs.push({ id: x.id, e1: hoy, kg: hoyKg });
  }
  const vol = hechos.reduce((t, x) => t + x.s.reduce((u, s) => u + (s.kg || 0) * s.r, 0), 0);
  const kcalC = (a.cardio || []).reduce((t, c) => t + c.kcal, 0), minC = (a.cardio || []).reduce((t, c) => t + c.min, 0);
  const kcal = Math.round(kcalFuerza(Math.max(0, min - minC)) + kcalC);
  const ses = { id: a.id, ini: a.ini, fin, nom: a.nom || (hechos.length ? nombreAuto(hechos) : 'Cardio'), ej: hechos.map(x => ({ id: x.id, s: x.s, esf: x.esf || '' })), cardio: a.cardio || [], kcal, vol: Math.round(vol), prs: prs.length };
  G.ses.unshift(ses); G.activa = null; descanso = null; gGuardar();
  clearInterval(relojSes); $('sesion').hidden = true;
  abrePanel('Entrenamiento terminado', `
    <div class="g-fin">
      <p class="sub">${esc(ses.nom)}</p>
      <h2>${prs.length ? (prs.length === 1 ? '¡Nueva marca!' : '¡' + prs.length + ' marcas nuevas!') : 'Bien hecho'}</h2>
      <div class="cifras g-cifras"><div><b>${min}</b><small>minutos</small></div><div><b>${kcal}</b><small>kcal (aprox.)</small></div><div><b>${hechos.reduce((t, x) => t + x.s.length, 0)}</b><small>series</small></div></div>
      ${vol ? `<p>Moviste <b>${Math.round(aU(vol)).toLocaleString('es')} ${gU()}</b> en total.</p>` : ''}
      ${prs.length ? `<ul class="lista">${prs.map(p => `<li class="fila"><div class="txt"><b>${esc(EJI[p.id].n)}</b><small>1RM estimado ${gPeso(p.e1)}, mejor peso ${gPeso(p.kg)}</small></div></li>`).join('')}</ul>` : ''}
      <p class="j-pts" id="fPts"></p>
      <div class="pie"><button class="btn btn-claro" id="fRut">Guardar como rutina</button><button class="btn btn-tinta" id="fOk">Listo</button></div>
    </div>`, () => {
    let pts = premioUnaVez('ses-' + ses.id, 20, 'gSes');
    prs.slice(0, 3).forEach(p => { pts += premioUnaVez('pr-' + ses.id + p.id, 10, 'gPR'); });
    if (pts) $('fPts').textContent = '+' + pts + ' puntos para tus recompensas';
    $('fOk').onclick = () => { pilaPanel.length = 0; muestraPanel(); pinta(); };
    $('fRut').onclick = () => { G.rut.unshift({ n: ses.nom, d: '', ej: ses.ej.map(x => x.id) }); gGuardar(); toast('Rutina guardada'); $('fRut').disabled = true; };
  });
}
function nombreAuto(hechos) {
  const c = {}; hechos.forEach(x => EJI[x.id].m.forEach(m => c[m] = (c[m] || 0) + x.s.length));
  const top = Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 2).map(m => G_MUS[m].toLowerCase());
  return top.length ? top.join(' y ').replace(/^./, s => s.toUpperCase()) : 'Entrenamiento';
}

// ---------- cardio ----------
function hojaCardio(alGuardar) {
  let act = 'caminar', int = 1;
  abreHoja(`<h2>Registrar cardio</h2><p class="sub">Calculo las calorías con tu peso y la intensidad.</p>
    <div class="chips g-cardios" id="cA">${G_CARDIO.map(c => `<button class="chip${c[0] === act ? ' on' : ''}" data-a="${c[0]}">${c[1]}</button>`).join('')}</div>
    <div class="dos" style="margin-top:14px"><label class="campo"><span>Minutos</span><input id="cMin" type="number" inputmode="numeric" min="1" value="30"></label>
      <label class="campo"><span>Distancia en km (opcional)</span><input id="cKm" type="number" inputmode="decimal" min="0" step="0.1"></label></div>
    <div class="campo"><span>Intensidad</span><div class="chips" id="cI">${['Suave', 'Moderada', 'Intensa'].map((t, i) => `<button class="chip${i === int ? ' on' : ''}" data-int="${i}">${t}<small>${['puedes cantar', 'puedes hablar', 'casi no puedes hablar'][i]}</small></button>`).join('')}</div></div>
    <p class="g-kcal" id="cK"></p>
    <div class="pie"><button class="btn btn-tinta" id="cOk">Guardar</button></div>`, h => {
    const calc = () => { const c = { a: act, int, min: +$('cMin').value || 0, km: +$('cKm').value || 0 }; c.kcal = kcalCardio(c); $('cK').innerHTML = `<b>${c.kcal} kcal</b> aproximadas`; return c; };
    h.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { act = b.dataset.a; h.querySelectorAll('[data-a]').forEach(x => x.classList.toggle('on', x === b)); calc(); });
    h.querySelectorAll('[data-int]').forEach(b => b.onclick = () => { int = +b.dataset.int; h.querySelectorAll('[data-int]').forEach(x => x.classList.toggle('on', x === b)); calc(); });
    $('cMin').oninput = calc; $('cKm').oninput = calc; calc();
    $('cOk').onclick = () => { const c = calc(); if (!c.min) return $('cMin').focus(); cierraHoja(); alGuardar(c); };
  });
}
function cardioSuelto() {
  hojaCardio(c => {
    const fin = Date.now(), ses = { id: gUid(), ini: fin - c.min * 60000, fin, nom: G_CI[c.a][1], ej: [], cardio: [c], kcal: c.kcal, vol: 0, prs: 0 };
    G.ses.unshift(ses); gGuardar();
    const pts = c.min >= 20 ? premioUnaVez('ses-' + ses.id, 15, 'gSes') : 0;
    pinta(); toast(`${G_CI[c.a][1]}: ${c.kcal} kcal${pts ? ', +' + pts + ' puntos' : ''}`);
  });
}

// ---------- ver un entrenamiento pasado ----------
function verSesion(i) {
  const s = G.ses[i];
  abrePanel(esc(s.nom || 'Entrenamiento'), `
    <p class="sub">${diaTxt(s.ini).replace(/^./, c => c.toUpperCase())}, ${hora(s.ini)}. ${Math.round((s.fin - s.ini) / 60000)} min, ${s.kcal || 0} kcal${s.vol ? ', ' + Math.round(aU(s.vol)).toLocaleString('es') + ' ' + gU() + ' movidos' : ''}.</p>
    ${(s.ej || []).map(x => `<div class="tarjeta g-sesdet"><button class="s-ej-tit" data-det2="${x.id}">${gFoto(x.id, 'g-mini')}<span><b>${esc(EJI[x.id] ? EJI[x.id].n : x.id)}</b><small>${x.s.map(z => (z.kg ? gNum(aU(z.kg)) + gU() + ' × ' : '') + z.r).join(',  ')}</small></span></button></div>`).join('')}
    ${(s.cardio || []).map(c => `<div class="tarjeta"><p><b>${G_CI[c.a][1]}</b>: ${c.min} min${c.km ? ', ' + c.km + ' km' : ''}, ${c.kcal} kcal</p></div>`).join('')}
    <div class="pie"><button class="btn btn-claro" id="vRep">Repetir este entrenamiento</button><button class="btn btn-rojo" id="vBor">Borrar</button></div>`, c => {
    c.onclick = e => { const b = e.target.closest('[data-det2]'); if (b) detalle(b.dataset.det2); };
    $('vRep').onclick = () => { pilaPanel.length = 0; muestraPanel(); empezar({ n: s.nom, ej: (s.ej || []).map(x => x.id) }); };
    $('vBor').onclick = () => { G.ses.splice(i, 1); gGuardar(); cierraPanel(); toast('Entrenamiento borrado'); };
  });
}

function verRutina(k) {
  const r = rutinaDe(k);
  abrePanel(esc(r.n), `<p class="sub">${esc(r.d || '')}</p>
    <ul class="g-lista">${r.ej.map(id => `<li><button data-ej="${id}">${gFoto(id, 'g-mini')}<span><b>${esc(EJI[id].n)}</b><small>${esc(sugerir(id).txt)}</small></span></button></li>`).join('')}</ul>
    <button class="btn btn-rojo-lleno ancho" id="rEmp">${ICO_PESA} Empezar esta rutina</button>
    ${k[0] === 'u' ? '<button class="enlace rojo" id="rBor">Borrar rutina</button>' : ''}`, c => {
    c.querySelector('.g-lista').onclick = e => { const b = e.target.closest('[data-ej]'); if (b) detalle(b.dataset.ej); };
    $('rEmp').onclick = () => { pilaPanel.length = 0; muestraPanel(); empezar(r); };
    if ($('rBor')) $('rBor').onclick = () => { G.rut.splice(+k.slice(1), 1); gGuardar(); cierraPanel(); };
  });
}

// ---------- mis datos ----------
function hojaPerfil() {
  const p = G.perfil || { sexo: 'h', edad: 25, altura: 170, peso: 70, obj: 'hip', exp: 'nuevo', u: 'kg' };
  let x = Object.assign({}, p);
  if (x.expMeses == null) { x.expMeses = { nuevo: 3, medio: 24, avanzado: 48 }[x.exp || 'nuevo']; x.constancia = x.constancia || 'bastante'; x.dias = x.dias || '3-4'; x.ahora = x.ahora || 'activo'; }
  x.objs = (p.objs && p.objs.length ? p.objs : [p.obj || 'hip']).slice();
  const OBJS = [['hip', 'Ganar músculo', '6–15 reps'], ['fue', 'Más fuerza', '3–6 reps'], ['grasa', 'Perder grasa', 'cuidando el músculo'], ['res', 'Resistencia', '10–20 reps'], ['salud', 'Salud general', 'un poco de todo']];
  const notaObj = () => {
    const l = x.objs, c = l.length > 1 && combo(l);
    let t = c ? `<b>${c[0]}.</b> ${c[1]}` : l.length === 1 ? (l[0] === 'salud' ? 'Salud general ya incluye fuerza, músculo y cardio: va sola.' : 'Puedes elegir hasta 2 que se complementen.') : '';
    const X = experiencia(x);
    if (c && l.includes('hip') && l.includes('grasa') && X.nivel === 'avanzado' && !X.volviendo) t += ' <em>Ojo: con más de 3 años entrenando y poca grasa, la recomposición es muy lenta. Suele rendir más alternar etapas: unos meses ganando y luego definiendo.</em>';
    return t;
  };
  const pintaObjs = h => { h.querySelectorAll('[data-obj]').forEach(b => { const on = x.objs.includes(b.dataset.obj); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); h.querySelector('#pNota').innerHTML = notaObj(); };
  const ch = (k, ops) => `<div class="chips" data-campo="${k}">${ops.map(([v, t, s]) => `<button class="chip${x[k] === v ? ' on' : ''}" data-v="${v}">${t}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
  abreHoja(`<h2>Mis datos</h2><p class="sub">Para calcular calorías, tu nivel y cuánto subir cada vez. Se quedan en tu celular.</p>
    <div class="campo"><span>Sexo</span>${ch('sexo', [['h', 'Hombre'], ['m', 'Mujer']])}</div>
    <div class="dos tres"><label class="campo"><span>Edad</span><input id="pEdad" type="number" inputmode="numeric" value="${p.edad}"></label>
      <label class="campo"><span>Altura (cm)</span><input id="pAlt" type="number" inputmode="numeric" value="${p.altura}"></label>
      <label class="campo"><span>Peso (${x.u})</span><input id="pPeso" type="number" inputmode="decimal" step="0.1" value="${gNum(x.u === 'lb' ? p.peso * LB : p.peso)}"></label></div>
    <div class="campo"><span>Tus objetivos <small class="g-max">hasta 2</small></span><div class="chips" id="pObjs">${OBJS.map(([v, t, s]) => `<button class="chip" data-obj="${v}" aria-pressed="false">${t}<small>${s}</small></button>`).join('')}</div>
      <p class="g-nota-obj" id="pNota" aria-live="polite"></p></div>
    <section class="g-exp" id="pExp">
      <h3>Tu experiencia</h3>
      <div class="campo"><span>¿Cuánto tiempo has entrenado en total?</span>
        <div class="g-tiempo"><label><input id="pAnos" type="number" inputmode="numeric" min="0" max="60" value="${Math.floor(x.expMeses / 12)}"><small>años</small></label>
          <label><input id="pMeses" type="number" inputmode="numeric" min="0" max="11" value="${x.expMeses % 12}"><small>meses</small></label>
          <button class="chip${x.expMeses === 0 ? ' on' : ''}" id="pNunca" type="button">Nunca he entrenado</button></div>
        <small class="g-ayuda">Suma solo el tiempo que sí entrenabas, sin contar las pausas largas.</small></div>
      <div class="g-si-exp">
        <div class="campo"><span>¿Qué tan constante has sido?</span>${ch('constancia', [['mucha', 'Muy constante', 'casi nunca faltaba'], ['bastante', 'Bastante', 'alguna semana suelta'], ['ratos', 'A ratos', 'por temporadas']])}</div>
        <div class="campo"><span>¿Cuántos días por semana entrenabas?</span>${ch('dias', [['1-2', '1 o 2'], ['3-4', '3 o 4'], ['5+', '5 o más']])}</div>
        <div class="campo"><span>¿Y ahora?</span>${ch('ahora', [['activo', 'Sigo entrenando', 'sin parar'], ['pausa', 'Vuelvo de una pausa', '']])}</div>
        <div class="campo g-si-pausa"><span>¿Cuánto tiempo paraste?</span>${ch('pausa', [['1-3', '1 a 3 meses'], ['3-12', '3 a 12 meses'], ['12+', 'Más de 1 año']])}</div>
      </div>
      <p class="g-nivel-real" id="pNivel" aria-live="polite"></p>
    </section>
    <div class="campo"><span>Pesas en</span>${ch('u', [['kg', 'Kilos (kg)'], ['lb', 'Libras (lb)']])}</div>
    <div class="pie"><button class="btn btn-tinta" id="pOk">Guardar</button></div>`, h => {
    const pintaExp = () => {
      const a = Math.max(0, parseInt($('pAnos').value) || 0), m = Math.max(0, Math.min(11, parseInt($('pMeses').value) || 0));
      x.expMeses = a * 12 + m; $('pNunca').classList.toggle('on', x.expMeses === 0);
      h.querySelector('.g-si-exp').hidden = x.expMeses === 0; h.querySelector('.g-si-pausa').hidden = x.ahora !== 'pausa';
      if (x.ahora === 'pausa' && !x.pausa) x.pausa = '3-12';
      const X = experiencia(x); x.exp = X.nivel;
      $('pNivel').innerHTML = x.expMeses === 0 ? '<b>Principiante.</b> La mejor etapa: vas a progresar casi cada semana. Empieza liviano y aprende bien la técnica.'
        : `<b>${NIVEL_NOM[X.nivel]}</b>, con unos ${mesesTxt(Math.max(1, X.ef))} de entrenamiento efectivo${X.ef < x.expMeses ? ` (de ${mesesTxt(x.expMeses)} en total, descontando pausas y días)` : ''}. `
          + ({ nuevo: 'Subirás peso seguido: aprovecha.', medio: 'Subirás más despacio; ordénate por semanas.', avanzado: 'El progreso es lento: subo el peso de a poco y te pido más series.' })[X.nivel]
          + (X.volviendo ? ` <em>Vuelves de una pausa: bajo un poco los pesos al principio y por la memoria muscular recuperarás tu nivel mucho más rápido que la primera vez${x.pausa === '12+' ? ', aunque tras más de un año puede tomar unos meses' : ''}.</em>` : '');
      pintaObjs(h);
    };
    ['pAnos', 'pMeses'].forEach(i => $(i).oninput = pintaExp);
    $('pNunca').onclick = () => { $('pAnos').value = 0; $('pMeses').value = 0; x.ahora = 'activo'; pintaExp(); };
    pintaObjs(h); pintaExp();
    $('pObjs').onclick = e => {
      const b = e.target.closest('[data-obj]'); if (!b) return; const o = b.dataset.obj, l = x.objs;
      if (l.includes(o)) { if (l.length > 1) l.splice(l.indexOf(o), 1); else return toast('Elige al menos un objetivo'); }
      else if (o === 'salud') x.objs = ['salud'];
      else { const sin = l.filter(z => z !== 'salud'); if (sin.length >= 2) { toast('Máximo 2: quité "' + OBJ_NOM[sin[0]] + '"'); sin.shift(); } x.objs = [...sin, o]; }
      pintaObjs(h);
    };
    h.querySelectorAll('[data-campo]').forEach(g => g.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; x[g.dataset.campo] = b.dataset.v; if (['constancia', 'dias', 'ahora', 'pausa'].includes(g.dataset.campo)) pintaExp(); g.querySelectorAll('[data-v]').forEach(z => z.classList.toggle('on', z === b));
      if (g.dataset.campo === 'u') { const i = h.querySelector('#pPeso'), v = parseFloat(i.value); i.previousElementSibling.textContent = 'Peso (' + x.u + ')';
        if (v > 0 && b.dataset.v !== (i.dataset.u || p.u || 'kg')) i.value = gNum(x.u === 'lb' ? v * LB : v / LB); i.dataset.u = x.u; } });
    $('pOk').onclick = () => {
      const peso = parseFloat($('pPeso').value.replace(',', '.')), edad = +$('pEdad').value, alt = +$('pAlt').value;
      if (!(peso > 25 && edad > 10 && alt > 100)) return toast('Revisa edad, altura y peso');
      x.peso = x.u === 'lb' ? peso / LB : peso; x.edad = edad; x.altura = alt; x.obj = x.objs[0];
      const nuevo = !G.perfil; G.perfil = x;
      if (!G.peso.length || G.peso[G.peso.length - 1][1] !== x.peso) { G.peso = G.peso.filter(z => z[0] !== ymd(Date.now())); G.peso.push([ymd(Date.now()), x.peso]); }
      gGuardar(); cierraHoja(); pinta(); toast(nuevo ? 'Listo. Ahora empieza tu primer entrenamiento' : 'Datos guardados');
      if (nuevo && gPasosCache.sensor && !gPasosCache.perm) N.pedirPasos();
    };
  });
}

// ---------- progreso: peso corporal y marcas ----------
function progreso() {
  const recs = {}; for (const s of G.ses) for (const e of s.ej || []) if (EJI[e.id]) { const m = mejorDe(e.id); if (m.e1) recs[e.id] = m; }
  const ids = Object.keys(recs).sort((a, b) => recs[b].e1 - recs[a].e1);
  const pesos = G.peso.map(([d, kg]) => [new Date(d + 'T12:00').getTime(), kg]);
  const pasos7 = [...Array(7)].map((_, i) => { const d = ymd(Date.now() - (6 - i) * DIA); return [d, pasosDe(d)]; });
  const maxP = Math.max(G.metas.pasos || 8000, ...pasos7.map(x => x[1]));
  abrePanel('Progreso', `
    <section class="grupo"><h3>Peso corporal</h3>
      <div class="tarjeta">${pesos.length ? `<p class="g-grande">${gPeso(pesos[pesos.length - 1][1])}</p>${grafica(pesos, { etiqueta: 'Hoy' })}` : '<p class="sub">Anota tu peso para ver cómo cambia.</p>'}
      ${G.metas.peso ? `<p class="sub">Meta: ${gPeso(G.metas.peso)}. ${pesos.length ? 'Te faltan ' + gPeso(Math.abs(pesos[pesos.length - 1][1] - G.metas.peso)) + '.' : ''}</p>` : ''}
      <div class="g-fila-in"><input id="gpPeso" type="number" inputmode="decimal" step="0.1" placeholder="Peso de hoy (${gU()})"><button class="btn btn-tinta" id="gpOk">Anotar</button></div>
      <p class="sub">Pésate en las mismas condiciones (en la mañana, después del baño) y mira la tendencia, no el día a día.</p></div></section>
    <section class="grupo"><h3>Pasos de la semana</h3><div class="tarjeta g-barras">${pasos7.map(([d, n]) => `<div><i style="height:${Math.round(n / maxP * 100)}%" class="${n >= (G.metas.pasos || 8000) ? 'ok' : ''}"></i><small>${'DLMMJVS'[new Date(d + 'T12:00').getDay()]}</small></div>`).join('')}</div></section>
    <section class="grupo"><h3>Tus marcas</h3>${ids.length ? `<ul class="g-lista">${ids.map(id => `<li><button data-ej="${id}">${gFoto(id, 'g-mini')}<span><b>${esc(EJI[id].n)}</b><small>Mejor: ${gPeso(recs[id].kg)}${recs[id].r ? ' × ' + recs[id].r : ''}. 1RM estimado ${gPeso(recs[id].e1)}</small></span></button></li>`).join('')}</ul>` : '<p class="sub">Tus mejores pesos aparecerán aquí.</p>'}</section>`, c => {
    $('gpOk').onclick = () => { const v = parseFloat($('gpPeso').value.replace(',', '.')); if (!(v > 20)) return $('gpPeso').focus();
      const kg = deU(v); G.peso = G.peso.filter(z => z[0] !== ymd(Date.now())); G.peso.push([ymd(Date.now()), kg]); G.peso.sort((a, b) => a[0] < b[0] ? -1 : 1);
      if (G.perfil) G.perfil.peso = kg; gGuardar(); cierraPanel(); progreso(); toast('Peso anotado'); };
    const l = c.querySelector('.g-lista'); if (l) l.onclick = e => { const b = e.target.closest('[data-ej]'); if (b) detalle(b.dataset.ej); };
  });
}

// ---------- metas ----------
function metas() {
  const m = G.metas;
  const html = () => `
    <section class="grupo"><h3>Pasos al día</h3><div class="chips" id="mP">${[6000, 7000, 8000, 10000, 12000].map(v => `<button class="chip${m.pasos === v ? ' on' : ''}" data-p="${v}">${v.toLocaleString('es')}</button>`).join('')}</div>
      <p class="sub">Entre 6.000 y 8.000 en mayores de 60 y entre 8.000 y 10.000 en menores ya se asocian con mucho menos riesgo de muerte prematura.</p></section>
    <section class="grupo"><h3>Entrenamientos por semana</h3><div class="chips" id="mS">${[2, 3, 4, 5, 6].map(v => `<button class="chip${m.semana === v ? ' on' : ''}" data-s="${v}">${v}</button>`).join('')}</div>
      <p class="sub">2 o más días de fuerza por semana es lo que recomienda la OMS.</p></section>
    <section class="grupo"><h3>Peso corporal meta</h3><div class="g-fila-in"><input id="mPeso" type="number" inputmode="decimal" step="0.1" value="${m.peso ? gNum(aU(m.peso)) : ''}" placeholder="Ej.: ${gU() === 'lb' ? 150 : 68} ${gU()}"><button class="btn btn-tinta" id="mPesoOk">Guardar</button></div>
      <p class="sub">Un ritmo sano para bajar es entre 0,5% y 1% de tu peso por semana.</p></section>
    <section class="grupo"><h3>Marcas que quieres lograr</h3>
      ${m.marcas.length ? `<ul class="g-lista">${m.marcas.map((x, i) => { const best = mejorDe(x.id).kg, pct = Math.min(100, Math.round(best / x.kg * 100));
        return `<li><div class="g-marca">${gFoto(x.id, 'g-mini')}<span><b>${esc(EJI[x.id].n)}: ${gPeso(x.kg)}</b><span class="barra"><i style="width:${pct}%"></i></span><small>${best >= x.kg ? '¡Lograda!' : 'Llevas ' + gPeso(best) + ', ' + pct + '%'}</small></span><button class="ico chico" data-qm="${i}" aria-label="Quitar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></li>`; }).join('')}</ul>` : ''}
      <button class="enlace" id="mNueva">+ Agregar una marca</button></section>`;
  abrePanel('Metas', html, function montar(c) {
    c.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.p) m.pasos = +b.dataset.p; else if (b.dataset.s) m.semana = +b.dataset.s;
      else if (b.id === 'mPesoOk') { const v = parseFloat($('mPeso').value.replace(',', '.')); m.peso = v > 20 ? deU(v) : 0; toast('Meta guardada'); }
      else if (b.dataset.qm) m.marcas.splice(+b.dataset.qm, 1);
      else if (b.id === 'mNueva') return biblioteca(id => {
        cierraPanel(); cierraPanel();
        abreHoja(`<h2>${esc(EJI[id].n)}</h2><p class="sub">¿Cuánto quieres levantar?</p><label class="campo"><span>Peso (${gU()})</span><input id="mkg" type="number" inputmode="decimal" value=""></label>
          <div class="pie"><button class="btn btn-tinta" id="mkOk">Guardar</button></div>`, () => { $('mkOk').onclick = () => { const v = parseFloat($('mkg').value); if (!(v > 0)) return; m.marcas.push({ id, kg: deU(v) }); gGuardar(); cierraHoja(); cierraPanel(); metas(); }; });
      }, 'Elige el ejercicio');
      else return;
      gGuardar(); $('pCuerpo').innerHTML = html(); montar($('pCuerpo'));
    };
  });
}

// ---------- calculadoras ----------
function calculadoras() {
  abrePanel('Calculadoras', `
    <section class="grupo"><h3>Tu 1RM (máximo a una repetición)</h3><div class="tarjeta">
      <div class="dos"><label class="campo"><span>Peso (${gU()})</span><input id="c1kg" type="number" inputmode="decimal" placeholder="60"></label><label class="campo"><span>Repeticiones</span><input id="c1r" type="number" inputmode="numeric" placeholder="8"></label></div>
      <div id="c1Res" class="sub">Escribe un peso que puedas mover varias veces. Es más preciso con menos de 10 repeticiones.</div></div></section>
    <section class="grupo"><h3>Discos por lado</h3><div class="tarjeta">
      <div class="dos"><label class="campo"><span>Peso total (${gU()})</span><input id="c2kg" type="number" inputmode="decimal" placeholder="${gU() === 'lb' ? 135 : 60}"></label><label class="campo"><span>Barra (${gU()})</span><input id="c2b" type="number" inputmode="decimal" value="${gU() === 'lb' ? 45 : 20}"></label></div>
      <div id="c2Res" class="g-discos"></div></div></section>
    <section class="grupo"><h3>Calorías del día</h3><div class="tarjeta">
      ${G.perfil ? `<div class="campo"><span>¿Qué tan activo eres?</span><div class="chips" id="c3a">${[[1.2, 'Sentado casi todo el día'], [1.375, 'Ejercicio 1 a 3 días'], [1.55, '3 a 5 días'], [1.725, '6 a 7 días'], [1.9, 'Trabajo físico y entreno']].map(([v, t], i) => `<button class="chip${i === 2 ? ' on' : ''}" data-f="${v}">${t}</button>`).join('')}</div></div><div id="c3Res"></div>`
      : '<p class="sub">Completa tus datos primero.</p>'}</div></section>`, c => {
    const r1 = () => { const kg = deU(parseFloat($('c1kg').value)), r = parseInt($('c1r').value, 10); if (!(kg > 0 && r > 0)) return;
      const ep = kg * (1 + r / 30), br = r < 37 ? kg * 36 / (37 - r) : ep, rm = (ep + br) / 2;
      $('c1Res').innerHTML = `<p class="g-grande">${gPeso(rm)}</p><p class="sub">Promedio de Epley (${gPeso(ep)}) y Brzycki (${gPeso(br)}).</p>
        <table class="g-pct"><tr><th>% del 1RM</th><th>Peso</th><th>Reps aprox.</th></tr>${[[95, 2], [90, 4], [85, 6], [80, 8], [75, 10], [70, 12], [65, 15]].map(([p, n]) => `<tr><td>${p}%</td><td>${gPeso(redondea(rm * p / 100))}</td><td>${n}</td></tr>`).join('')}</table>`; };
    $('c1kg').oninput = r1; $('c1r').oninput = r1;
    const r2 = () => { const tot = parseFloat($('c2kg').value), barra = parseFloat($('c2b').value) || 0; if (!(tot > barra)) { $('c2Res').innerHTML = ''; return; }
      const discos = gU() === 'lb' ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25]; let lado = (tot - barra) / 2; const usa = [];
      for (const d of discos) while (lado >= d - 0.001) { usa.push(d); lado -= d; }
      $('c2Res').innerHTML = `<div class="g-barra-vis">${usa.map(d => `<span style="height:${30 + d / discos[0] * 60}px">${d}</span>`).join('')}</div><p class="sub">Por lado: ${usa.join(' + ') || 'nada'}${lado > 0.01 ? `. Sobran ${gNum(lado)} ${gU()} por lado que no se pueden poner.` : ''}</p>`; };
    $('c2kg').oninput = r2; $('c2b').oninput = r2;
    if (G.perfil) { const r3 = f => { const b = tmb(), t = Math.round(b * f), p = G.perfil, k = [...objs()].sort().join('+');
        // [factor de calorías, proteína mín y máx en g por kg, explicación]
        const plan = {
          'grasa+hip': [0.9, 2.0, 2.4, 'Un déficit pequeño (~10%) para bajar grasa sin frenar el músculo. La proteína alta es la clave de la recomposición.'],
          'fue+grasa': [0.85, 2.0, 2.4, 'Un déficit moderado (~15%): si bajas más rápido, la fuerza cae.'],
          'grasa+res': [0.85, 1.6, 2.2, 'Un déficit moderado (~15%) para tener energía en el cardio.'],
          'fue+hip': [1.08, 1.6, 2.2, 'Un superávit pequeño (~8%) para subir fuerza y músculo con poca grasa.'],
          'hip+res': [1.1, 1.6, 2.2, 'Un superávit pequeño (~10%): el cardio gasta más, no te quedes corto.'],
          'fue+res': [1.0, 1.6, 2.2, 'Come para mantenerte; si pierdes peso sin querer, sube un poco.'],
          grasa: [0.8, 1.8, 2.4, 'Un déficit de ~20% para bajar grasa sin perder músculo.'],
          hip: [1.1, 1.6, 2.2, 'Un superávit pequeño (~10%) para ganar músculo con poca grasa.'],
          fue: [1.05, 1.6, 2.2, 'Un poco por encima de mantenimiento para rendir con cargas pesadas.'],
        }[k] || [1, 1.4, 2.0, 'Para mantener tu peso.'];
        const meta = Math.round(t * plan[0]);
        $('c3Res').innerHTML = `<div class="cifras g-cifras"><div><b>${Math.round(b)}</b><small>en reposo</small></div><div><b>${t}</b><small>para mantenerte</small></div><div><b>${meta}</b><small>para ${objTexto()}</small></div></div>
          <p class="sub">${plan[3]} Proteína: <b>${Math.round(p.peso * plan[1])} a ${Math.round(p.peso * plan[2])} g al día</b>.</p>`; };
      c.querySelector('#c3a').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; c.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === b)); r3(+b.dataset.f); }; r3(1.55); }
  });
}

// ---------- guía con estudios ----------
function guia() {
  const S = [
    ['Ganar músculo y perder grasa a la vez', 'Se llama recomposición y sí ocurre, sobre todo en quien empieza, vuelve tras una pausa o tiene grasa de más. Requiere pesas pesadas, proteína alta (unos 2 g por kg) y un déficit pequeño. En avanzados delgados es lenta: rinde más alternar etapas.', 'Barakat y otros, 2020 (Strength and Conditioning Journal)'],
    ['Volver después de una pausa', 'La fuerza se mantiene casi intacta unas 3 semanas sin entrenar y el músculo perdido se recupera mucho más rápido que la primera vez (memoria muscular). Por eso, si hace semanas que no haces un ejercicio, te sugiero bajar 10 a 30% y subir rápido.', 'McMaster y otros, 2013 (Sports Medicine); Seaborne y otros, 2018 (Scientific Reports)'],
    ['Tu nivel y cuánto entrenar', 'Los principiantes crecen con pocas series y suben peso casi cada semana. Con los años el progreso se frena y hacen falta más series y saltos de peso más chicos.', 'Rhea y otros, 2003; Schoenfeld y otros, 2017'],
    ['Pesas y cardio juntos', 'El cardio casi no frena el músculo ni la fuerza máxima si no es excesivo. Afecta más a la potencia explosiva. Separarlos unas horas ayuda.', 'Wilson y otros, 2012 (J Strength Cond Res); Schumann y otros, 2022 (Sports Medicine)'],
    ['Cuántas series', 'Para ganar músculo, 10 o más series por semana en cada grupo muscular dan más resultado que menos de 5. Un rango práctico es de 10 a 20.', 'Schoenfeld, Ogborn y Krieger, 2017 (Journal of Sports Sciences)'],
    ['Cuántas veces por semana', 'Entrenar cada músculo al menos 2 veces por semana produce más crecimiento que 1 sola vez con el mismo trabajo total.', 'Schoenfeld, Ogborn y Krieger, 2016 (Sports Medicine)'],
    ['Cuántas repeticiones', 'Para músculo funcionan cargas livianas y pesadas si llegas cerca del fallo. Para fuerza máxima, las cargas pesadas (menos de 6 repeticiones) son mejores.', 'Schoenfeld y otros, 2017 (Journal of Strength and Conditioning Research)'],
    ['Qué tan cerca del fallo', 'Deja 0 a 3 repeticiones en reserva en la mayoría de las series. Por eso te pregunto cómo se sintió cada ejercicio.', 'Zourdos y otros, 2016; Refalo y otros, 2023'],
    ['Descansos', 'En ejercicios grandes, descansar 2 a 3 minutos logra más fuerza y músculo que 1 minuto. El cronómetro arranca solo al marcar una serie.', 'Schoenfeld y otros, 2016 (Journal of Strength and Conditioning Research)'],
    ['Sobrecarga progresiva', 'Para seguir mejorando hay que aumentar poco a poco el peso o las repeticiones. La app usa la doble progresión: primero subes repeticiones hasta el tope del rango y luego subes el peso.', 'Kraemer y Ratamess, 2004; ACSM, 2009'],
    ['Proteína', 'Unos 1,6 g de proteína por kilo de peso al día maximizan las ganancias de músculo; hasta 2,2 g puede ayudar a algunas personas.', 'Morton y otros, 2018 (British Journal of Sports Medicine)'],
    ['Perder grasa sin perder músculo', 'Baja entre 0,5% y 1% de tu peso por semana, mantén el entrenamiento de fuerza y la proteína alta.', 'Helms, Aragon y Fitschen, 2014 (JISSN)'],
    ['Calorías', 'La ecuación Mifflin-St Jeor es la más precisa para estimar tu gasto en reposo. Las calorías del ejercicio son aproximadas (METs del Compendio de Actividades Físicas).', 'Frankenfield y otros, 2005; Ainsworth y otros, 2011'],
    ['Pasos', 'Más pasos al día se asocian con menos mortalidad. El beneficio se estabiliza entre 6.000 y 8.000 pasos en mayores de 60 y entre 8.000 y 10.000 en menores.', 'Paluch y otros, 2022 (The Lancet Public Health)'],
    ['Lo mínimo para tu salud', '150 a 300 minutos de actividad moderada o 75 a 150 de intensa por semana, más fuerza 2 días o más.', 'OMS, 2020 (Bull y otros, British Journal of Sports Medicine)'],
    ['Dormir', 'Dormir 7 a 9 horas mejora la recuperación y el rendimiento. Dormir poco reduce la fuerza y aumenta el hambre.', 'Watson y otros, 2015 (AASM y SRS)'],
    ['Calentar', 'Haz 2 o 3 series de aproximación con menos peso antes de tu primera serie pesada. No las marques como series de trabajo.', 'Recomendación práctica'],
    ['Niveles de fuerza', 'Tu nivel compara tu 1RM estimado con tu peso corporal usando tablas de referencia. Son aproximadas: úsalas para ver tu avance, no para compararte con otros.', ''],
  ];
  abrePanel('Lo que dice la ciencia', `<p class="sub">Lo que respaldan los estudios, aplicado en la app.</p>${S.map(([t, x, r]) => `<article class="tarjeta g-guia"><b>${t}</b><p>${x}</p>${r ? `<small>${r}</small>` : ''}</article>`).join('')}`);
}

// ---------- eventos de la vista ----------
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.closest('#sesion')) return;   // la sesión maneja lo suyo
  const g = b.dataset.g;
  if (g === 'perfil') hojaPerfil();
  else if (g === 'pasos') N.pedirPasos();
  else if (g === 'empezar' || g === 'continuar') { if (G.activa) abreSesion(); else hojaEmpezar(); }
  else if (g === 'vacio') empezar(null);
  else if (g === 'generar') { if (G.activa) abreSesion(); else generar(); }
  else if (g === 'todas') hojaEmpezar();
  else if (g === 'cardio') cardioSuelto();
  else if (g === 'biblio') biblioteca(null);
  else if (g === 'progreso') progreso();
  else if (g === 'metas') metas();
  else if (g === 'calc') calculadoras();
  else if (g === 'guia') guia();
  else if (b.dataset.grut) verRutina(b.dataset.grut);
  else if (b.dataset.gses) verSesion(+b.dataset.gses);
});
function hojaEmpezar() {
  abreHoja(`<h2>¿Qué vas a entrenar?</h2><p class="sub">Elige una rutina o empieza vacío y agrega ejercicios.</p>
    <div class="chips grandes">${G.rut.map((r, i) => `<button class="chip" data-em="u${i}">${esc(r.n)}<small>${r.ej.length} ejercicios</small></button>`).join('')}
    ${G_RUT.map((r, i) => `<button class="chip" data-em="s${i}">${esc(r.n)}<small>${r.ej.length} ejercicios</small></button>`).join('')}</div>
    <div class="pie"><button class="btn btn-tinta" id="emVacio">Empezar vacío</button></div>`, h => {
    h.querySelectorAll('[data-em]').forEach(b => b.onclick = () => { cierraHoja(); empezar(rutinaDe(b.dataset.em)); });
    $('emVacio').onclick = () => { cierraHoja(); empezar(null); };
  });
}
