'use strict';
/* Puntos, niveles, logros, recompensas propias y juegos de memoria.
   Solo declara funciones: las usa app.js (que se carga después). */

// ---------- niveles ----------
const NIVELES = ['Chispa', 'Hilo', 'Nudo', 'Lazo', 'Cuerda', 'Ancla', 'Brújula', 'Faro', 'Reloj suizo', 'Memoria de elefante', 'Leyenda'];
const necesita = n => 50 * n * (n + 1);   // puntos totales para pasar del nivel n al n+1: 100, 300, 600, 1000…
function nivelDe(pts) {
  let n = 0; while (pts >= necesita(n + 1) - 0 && n < 60) n++;
  // nivel 1 empieza en 0 puntos
  const nv = n + 1, desde = n ? necesita(n) : 0, hasta = necesita(n + 1);
  return { nv, nombre: NIVELES[Math.min(n, NIVELES.length - 1)], desde, hasta, pct: Math.min(100, Math.round((pts - desde) / (hasta - desde) * 100)) };
}
const P = () => D.pr || {};
const saldo = () => (P().pts || 0) - (P().gast || 0);
const jg = k => (P().jg || {})[k] || {};

// ---------- logros ----------
const LOGROS = [
  ['primer', 'Primer nudo', 'Marca tu primera cosa como hecha', p => [p.hechas, 1]],
  ['diez', 'Diez cumplidas', 'Marca 10 cosas como hechas', p => [p.hechas, 10]],
  ['cincuenta', 'Medio centenar', 'Marca 50 cosas como hechas', p => [p.hechas, 50]],
  ['cien', 'Cien cumplidas', 'Marca 100 cosas como hechas', p => [p.hechas, 100]],
  ['puntual', 'Puntual', 'Haz 5 cosas a tiempo, sin posponer', p => [p.aTiempo, 5]],
  ['siempre', 'Siempre a tiempo', 'Haz 25 cosas a tiempo, sin posponer', p => [p.aTiempo, 25]],
  ['primera', 'A la primera', 'Haz 10 cosas con el primer aviso', p => [p.alPrimero, 10]],
  ['racha3', 'Tres días seguidos', 'Cumple algo 3 días seguidos', p => [p.mejor, 3]],
  ['racha7', 'Semana completa', 'Cumple algo 7 días seguidos', p => [p.mejor, 7]],
  ['racha30', 'Un mes sin soltar el hilo', 'Cumple algo 30 días seguidos', p => [p.mejor, 30]],
  ['temprano', 'Antes de las 9', 'Haz 5 cosas antes de las 9 a.m.', p => [p.temprano, 5]],
  ['imp', 'Lo importante primero', 'Haz 5 cosas marcadas como importantes', p => [p.imp, 5]],
  ['mente', 'Primera partida', 'Juega cualquier juego de memoria', p => [Object.values(p.jg || {}).reduce((a, g) => a + (g.veces || 0), 0), 1]],
  ['mente7', 'Mente en forma', 'Entrena la memoria 7 días distintos', p => [p.mDias, 7]],
  ['span7', 'Siete en fila', 'Llega a 7 en Secuencia', () => [jg('sec').mejor, 7]],
  ['lista', 'Memoria de elefante', 'Acierta 12 palabras sin errores en Lista', () => [jg('lis').mejor, 12]],
  ['nback', 'Tres atrás', 'Llega al nivel 3 en Atrás', p => [p.nb, 3]],
  ['parejas', 'Ojo fino', 'Termina Parejas en 14 jugadas o menos', () => [jg('par').mejor, 20]],
  ['canje', 'Te lo ganaste', 'Canjea tu primera recompensa', p => [p.canjes, 1]],
  ['gym1', 'A darle', 'Termina tu primer entrenamiento', p => [p.gSes, 1]],
  ['gym10', 'Constancia de hierro', 'Termina 10 entrenamientos', p => [p.gSes, 10]],
  ['gym50', 'Cincuenta sesiones', 'Termina 50 entrenamientos', p => [p.gSes, 50]],
  ['pr1', 'Nueva marca', 'Supera tu mejor peso en un ejercicio', p => [p.gPR, 1]],
  ['pr10', 'Rompe récords', 'Logra 10 marcas personales', p => [p.gPR, 10]],
  ['pasos1', 'Caminante', 'Llega a tu meta de pasos', p => [p.gPasos, 1]],
  ['pasos7', 'Siete metas de pasos', 'Llega a tu meta de pasos 7 días', p => [p.gPasos, 7]],
];
const avance = l => { const [v, meta] = l[3](P()); return [Math.min(v || 0, meta), meta]; };
const logrado = l => { const [v, m] = avance(l); return v >= m; };

let celebrando = false;
function revisarLogros() {
  if (celebrando || hojaAbierta || !$('juego').hidden || !$('panel').hidden || !$('sesion').hidden) return;
  const vistos = P().vistos || [];
  const nuevo = LOGROS.find(l => logrado(l) && !vistos.includes(l[0]));
  if (!nuevo) return;
  celebrando = true;
  usar(N.guardarPr(JSON.stringify({ vistos: vistos.concat(nuevo[0]) })));
  abreHoja(`<div class="festejo"><div class="medalla">${ICO_MEDALLA}</div><p class="sub">Logro nuevo</p><h2>${nuevo[1]}</h2><p>${nuevo[2]}.</p>
    <div class="pie"><button class="btn btn-tinta" id="bFestejo">Seguir</button></div></div>`, () => { $('bFestejo').onclick = cierraHoja; });
  celebrando = false;
}
const ICO_MEDALLA = '<svg class="ff" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 15a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0z"/><path d="M12 12.5l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z"/><path d="M8.5 10.75L6 3h4l2 5M15.5 10.75L18 3h-4l-2 5"/></svg>';

// ---------- la pastilla de puntos en la cabecera ----------
function pintaPuntos() {
  const p = P(), n = nivelDe(p.pts || 0);
  $('bPuntos').innerHTML = `<span class="nv">Nivel ${n.nv}</span><span class="barra"><i style="width:${n.pct}%"></i></span><span>${saldo()} pts${p.racha > 1 && p.ultDia === ymd(Date.now()) ? `, racha de ${p.racha}` : ''}</span>`;
}

// ---------- vista de logros y recompensas ----------
const ICO_LOGRO = {"primer": "circle-check", "diez": "circle-check", "cincuenta": "award", "cien": "crown", "puntual": "clock", "siempre": "alarm-clock", "primera": "bell", "racha3": "fire", "racha7": "fire", "racha30": "fire", "temprano": "lightbulb", "imp": "star", "mente": "gamepad", "mente7": "brain", "span7": "layer-group", "lista": "list-check", "nback": "puzzle", "parejas": "cards", "canje": "gift", "gym1": "dumbbell", "gym10": "dumbbell", "gym50": "trophy", "pr1": "medal", "pr10": "medal", "pasos1": "shoe-prints", "pasos7": "person-running"};
const cercaDe = l => { const [v, m] = avance(l); return Math.min(1, v / m); };
const medallaDe = (l, i) => `<button class="lg${logrado(l) ? ' ok' : ''}" data-logro="${i}" style="--p:${Math.round(cercaDe(l) * 100)}"><i>${icoDuo(ICO_LOGRO[l[0]])}</i><b>${l[1]}</b></button>`;
function pintaLogros() {
  const p = P(), n = nivelDe(p.pts || 0), rec = p.rec || [], s = saldo(), hechos = LOGROS.filter(logrado).length;
  const hoy = ymd(Date.now()), ayer = ymd(Date.now() - DIA), viva = p.ultDia === hoy || p.ultDia === ayer;
  const premios = () => `
      <div class="fila-tit"><h3>Mis premios</h3><button class="mini" id="bNuevaRec">+ Agregar</button></div>
      <p class="aj-p">Ponte premios de verdad y cámbialos por los puntos que ganas cumpliendo.</p>
      ${rec.length ? `<ul class="lista">${rec.map((r, i) => `<li class="fila premio-fila"><div class="txt"><b>${esc(r.t)}</b><small>${r.c} puntos${r.n ? `, canjeado ${r.n} ${r.n === 1 ? 'vez' : 'veces'}` : ''}</small></div>
        <button class="btn ${s >= r.c ? 'btn-tinta' : 'btn-claro'} canjear" data-canjear="${i}" ${s >= r.c ? '' : 'disabled'}>${s >= r.c ? 'Canjear' : 'Faltan ' + (r.c - s)}</button>
        <button class="quitar" data-quitarrec="${i}" aria-label="Quitar ${esc(r.t)}">${icoLinea('x')}</button></li>`).join('')}</ul>`
      : `<div class="tarjeta aj-lista">${[['Ver un capítulo', 60], ['Un antojo', 100], ['Una salida', 300], ['Algo que quieres comprar', 800]].map(r => `<button class="aj-fila" data-sugerida="${r[0]}|${r[1]}"><i>${icoDuo('regalo')}</i><span><b>${r[0]}</b><small>${r[1]} puntos</small></span><em>Agregar</em></button>`).join('')}</div>`}`;
  const cerca = LOGROS.map((l, i) => [l, i]).filter(([l]) => !logrado(l)).sort((a, b) => cercaDe(b[0]) - cercaDe(a[0]));
  const logros = () => `
      ${cerca.length ? `<h3 class="aj-h">Los más cerca</h3><div class="tarjeta aj-lista">${cerca.slice(0, 3).map(([l, i]) => { const [v, m] = avance(l);
        return `<button class="aj-fila" data-logro="${i}"><i>${icoDuo(ICO_LOGRO[l[0]])}</i><span><b>${l[1]}</b><small>${l[2]}</small><span class="barra"><i style="width:${Math.round(cercaDe(l) * 100)}%"></i></span></span><em>${Math.min(v, m)}/${m}</em></button>`; }).join('')}</div>` : ''}
      <h3 class="aj-h">Todos <span>${hechos} de ${LOGROS.length}</span></h3>
      <div class="lgs">${LOGROS.map(medallaDe).join('')}</div>`;
  const reglas = () => `<h3 class="aj-h">Así ganas puntos</h3><div class="tarjeta puntos-l">${[['10', 'Marcar algo como hecho'], ['+10', 'Hacerlo a tiempo, sin posponer'], ['+5', 'Si era importante'], ['+1 a +10', 'Por los días seguidos que llevas cumpliendo'], ['20', 'Terminar un entrenamiento'], ['+10', 'Superar una marca en el gym'], ['15', 'Llegar a tu meta de pasos'], ['Hasta 15', 'Cada juego de memoria, 3 veces al día']].map(([a, b]) => `<p><span>${b}</span><b>${a}</b></p>`).join('')}</div>`;
  $('vLogros').innerHTML = `
    <article class="nivel">
      <div class="nv-top"><span class="nv-n">${n.nv}</span><div><p class="sub">Nivel ${n.nv}</p><h2>${n.nombre}</h2></div></div>
      <div class="barra grande"><i style="width:${n.pct}%"></i></div>
      <p class="sub">Te faltan ${Math.max(0, n.hasta - (p.pts || 0))} puntos para el nivel ${n.nv + 1}</p>
      <div class="cifras">
        <div><b>${s}</b><small>puntos</small></div>
        <div><b>${viva ? p.racha || 0 : 0}</b><small>días seguidos</small></div>
        <div><b>${p.hechas || 0}</b><small>cosas hechas</small></div>
      </div>
    </article>
    ${segmentos('logros', [['premios', 'Premios'], ['logros', 'Logros'], ['reglas', 'Cómo ganar']], SEG.logros)}
    <section class="grupo">${{ premios, logros, reglas }[SEG.logros]()}</section>`;
}
function hojaLogro(i) {
  const l = LOGROS[i], [v, m] = avance(l), ok = logrado(l);
  abreHoja(`<div class="festejo"><div class="medalla${ok ? ' ok' : ''}">${icoDuo(ICO_LOGRO[l[0]])}</div><h2>${l[1]}</h2><p>${l[2]}</p>
    ${ok ? '<p class="sub">Ya lo lograste</p>' : `<div class="barra grande"><i style="width:${Math.round(cercaDe(l) * 100)}%"></i></div><p class="sub">Vas en ${Math.min(v, m)} de ${m}</p>`}</div>`);
}

function hojaRecompensa(t = '', c = 100) {
  abreHoja(`<h2>Nueva recompensa</h2><p class="sub">Algo que de verdad te guste. Cuanto más grande, más puntos.</p>
    <label class="campo"><span>Qué te regalas</span><input id="rT" maxlength="60" value="${esc(t)}" placeholder="Ej.: pedir comida, ir al cine"></label>
    <label class="campo"><span>Cuántos puntos cuesta</span><input id="rC" type="number" inputmode="numeric" min="10" max="99999" value="${c}"></label>
    <p class="texto-tenue">Como referencia: una cosa hecha a tiempo da unos 20 puntos.</p>
    <div class="pie"><button class="btn btn-tinta" id="rOk">Guardar</button></div>`, () => {
    $('rOk').onclick = () => {
      const tt = $('rT').value.trim(), cc = Math.max(10, Math.round(+$('rC').value || 0));
      if (!tt) return $('rT').focus();
      usar(N.guardarPr(JSON.stringify({ rec: (P().rec || []).concat({ t: tt, c: cc, n: 0 }) }))); cierraHoja(); toast('Recompensa guardada');
    };
  });
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const ds = b.dataset;
  if (b.id === 'bNuevaRec') hojaRecompensa();
  else if (ds.logro !== undefined) hojaLogro(+ds.logro);
  else if (ds.sugerida) { const [t, c] = ds.sugerida.split('|'); hojaRecompensa(t, +c); }
  else if (ds.quitarrec !== undefined) { const r = (P().rec || []).slice(); r.splice(+ds.quitarrec, 1); usar(N.guardarPr(JSON.stringify({ rec: r }))); }
  else if (ds.canjear !== undefined) {
    const r = (P().rec || []).slice(), i = +ds.canjear, x = r[i]; if (!x || saldo() < x.c) return;
    r[i] = Object.assign({}, x, { n: (x.n || 0) + 1 });
    usar(N.guardarPr(JSON.stringify({ rec: r, gast: (P().gast || 0) + x.c, canjes: (P().canjes || 0) + 1 })));
    abreHoja(`<div class="festejo"><div class="medalla">${ICO_MEDALLA}</div><p class="sub">Canjeaste ${x.c} puntos</p><h2>${esc(x.t)}</h2><p>Disfrútalo sin culpa: te lo ganaste.</p>
      <div class="pie"><button class="btn btn-tinta" id="bFestejo">Listo</button></div></div>`, () => { $('bFestejo').onclick = cierraHoja; });
  }
  else if (ds.jugar) abrirJuego(ds.jugar);
});

// ---------- vista de la mente ----------
const JUEGOS = {
  sec: { t: 'Secuencia', que: 'Repite las luces en orden', como: 'Se iluminan casillas en orden. Tócalas en el mismo orden. Cada vez que aciertas, la secuencia crece una más.', mejor: v => v ? 'Récord: ' + v + ' seguidas' : '' },
  lis: { t: 'Lista', que: 'Recuerda las palabras', como: 'Verás palabras una por una. Después de una pequeña distracción, marca las que viste. Truco: imagina cada palabra en un lugar de tu casa, siguiendo un camino.', mejor: v => v ? 'Récord: ' + v + ' palabras' : '' },
  atr: { t: 'Atrás', que: '¿Salió en el mismo lugar?', como: 'Un cuadro aparece en distintas casillas. Toca "Igual" cuando aparezca en el mismo lugar que hace N pasos. Si aciertas mucho, sube N.', mejor: () => P().nb > 1 ? 'Vas en el nivel ' + P().nb : '' },
  par: { t: 'Parejas', que: 'Encuentra las cartas iguales', como: 'Voltea dos cartas a la vez y encuentra las parejas en la menor cantidad de jugadas.', mejor: v => v ? 'Récord: ' + (34 - v) + ' jugadas' : '' },
};
function pintaMente() {
  const hoy = ymd(Date.now()), jugadosHoy = Object.keys(JUEGOS).filter(k => jg(k).dia === hoy).length, sigue = Object.keys(JUEGOS).find(k => jg(k).dia !== hoy);
  $('vMente').innerHTML = `
    <article class="nivel mente-hoy">
      <p class="sub">Entrenamiento de hoy</p>
      <h2>${jugadosHoy >= 3 ? 'Listo por hoy' : jugadosHoy + ' de 3 juegos'}</h2>
      <div class="barra grande"><i style="width:${Math.min(100, jugadosHoy / 3 * 100)}%"></i></div>
      <p class="sub">${jugadosHoy >= 3 ? 'Vuelve mañana: un poco cada día rinde más.' : 'Unos 5 minutos al día.'}</p>
      ${sigue && jugadosHoy < 3 ? `<button class="btn btn-tinta ancho" data-jugar="${sigue}">Jugar ${JUEGOS[sigue].t}</button>` : ''}
    </article>
    <h3 class="aj-h">Elige un juego</h3>
    <ul class="juegos">${Object.keys(JUEGOS).map(k => { const J = JUEGOS[k], g = jg(k), rec = J.mejor(g.mejor);
      return `<li><button data-jugar="${k}"><span class="j-ico j-${k}" aria-hidden="true"></span><span class="j-txt"><b>${J.t}</b><small>${J.que}</small>${rec ? `<em>${rec}</em>` : ''}</span>
        ${g.dia === hoy ? `<span class="j-hecho">${ICO.check} Hoy</span>` : ''}</button></li>`; }).join('')}</ul>
    <details class="ciencia">
      <summary>Lo que dice la ciencia sobre la memoria</summary>
      <p><b>Los juegos ayudan, pero no hacen magia.</b> Revisiones grandes encontraron que entrenar con juegos mejora sobre todo en el juego mismo, y poco en la memoria del día a día (Simons y otros, 2016; Melby-Lervåg y otros, 2016). Úsalos como hábito y calentamiento.</p>
      <p><b>Lo que más funciona para no olvidar pendientes:</b> sacarlos de la cabeza, anotarlos con hora y decidir dónde o después de qué los harás. Ese plan "cuando pase X, hago Y" tuvo un efecto de mediano a grande en 94 estudios (Gollwitzer y Sheeran, 2006). Por eso al anotar algo te pregunto tu plan.</p>
      <p><b>Recordar a propósito fija mejor que releer</b> (práctica de recuperación: Roediger y Karpicke, 2006). Por eso en Lista tienes que reconocer las palabras después de una distracción.</p>
      <p><b>Poco y seguido le gana a mucho de una vez</b> (práctica espaciada: Cepeda y otros, 2006). Por eso los puntos de los juegos solo cuentan 3 partidas al día.</p>
      <p><b>El palacio de la memoria funciona:</b> con 6 semanas de práctica, personas comunes pasaron de recordar unas 26 palabras a unas 62 (Dresler y otros, 2017).</p>
      <p><b>Dormir y moverte también son memoria.</b> El sueño consolida lo aprendido (Diekelmann y Born, 2010). Caminar a paso rápido 40 minutos, 3 veces por semana, durante un año aumentó el hipocampo de adultos mayores (Erickson y otros, 2011).</p>
      <p><b>Premiarte ayuda a empezar.</b> Juntar algo que te gusta con algo que te cuesta aumentó la constancia (Milkman y otros, 2014). Por eso existen tus recompensas.</p>
    </details>`;
}

// ---------- motor de juegos ----------
let jTimers = [], jVivo = 0, jActual = null;
const luego = (fn, ms) => { const id = jVivo; jTimers.push(setTimeout(() => { if (id === jVivo) fn(); }, ms)); };
const mezcla = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function cierraJuego() { jVivo++; jTimers.forEach(clearTimeout); jTimers = []; $('juego').hidden = true; jActual = null; pinta(); }
document.getElementById('jCerrar').onclick = cierraJuego;

function abrirJuego(k) {
  const J = JUEGOS[k]; jVivo++; jActual = k;
  $('jTit').textContent = J.t; $('jInfo').textContent = '';
  $('juego').hidden = false;
  $('jCuerpo').innerHTML = `<div class="j-intro"><span class="j-ico j-${k} grande" aria-hidden="true"></span><p class="sub">${J.que}</p><p>${J.como}</p>
    <button class="btn btn-tinta" id="jEmpezar">Empezar</button></div>`;
  $('jEmpezar').onclick = () => ({ sec: secuencia, lis: lista, atr: atrasJ, par: parejas })[k]($('jCuerpo'));
}

function finJuego(k, puntaje, pts, titulo, texto) {
  const antes = jg(k).mejor || 0;
  usar(N.juego(k, puntaje, pts));
  const dado = P().ultJ || 0, record = puntaje > antes && antes > 0;
  $('jInfo').textContent = '';
  $('jCuerpo').innerHTML = `<div class="j-fin"><p class="sub">${record ? 'Nuevo récord' : 'Terminaste'}</p><h2>${titulo}</h2><p>${texto}</p>
    <p class="j-pts">${dado ? '+' + dado + ' puntos' : 'Ya ganaste los puntos de hoy en este juego. Igual cuenta como práctica.'}</p>
    <div class="pie"><button class="btn btn-claro" id="jSalir">Salir</button><button class="btn btn-tinta" id="jOtra">Otra vez</button></div></div>`;
  $('jSalir').onclick = cierraJuego; $('jOtra').onclick = () => abrirJuego(k);
}

// ----- Secuencia (bloques de Corsi): la secuencia crece hasta fallar dos veces seguidas -----
function secuencia(c) {
  let largo = 3, fallos = 0, mejor = 0, seq = [], pos = 0, turno = false;
  c.innerHTML = `<p class="j-msg" id="sMsg">Mira…</p><div class="rejilla">${'<button class="celda"></button>'.repeat(9)}</div>`;
  const cel = [...c.querySelectorAll('.celda')], msg = $('sMsg');
  const destella = (el, cl, ms) => { el.classList.add(cl); luego(() => el.classList.remove(cl), ms); };
  cel.forEach((b, i) => b.onclick = () => {
    if (!turno) return;
    if (i !== seq[pos]) {
      turno = false; destella(b, 'mal', 600); fallos++;
      if (fallos >= 2) return luego(() => finJuego('sec', mejor, Math.min(15, mejor * 2), mejor ? 'Recordaste ' + mejor + ' en fila' : 'Sigue practicando',
        'La mayoría de los adultos recuerda entre 5 y 7. Con práctica diaria, ese número sube.'), 800);
      msg.textContent = 'Casi. Otra vez con ' + largo; return luego(ronda, 1300);
    }
    destella(b, 'toque', 220); pos++;
    if (pos === seq.length) { turno = false; mejor = largo; fallos = 0; largo++; msg.textContent = 'Bien. Ahora ' + largo; $('jInfo').textContent = 'Récord ' + Math.max(mejor, jg('sec').mejor || 0); luego(ronda, 1000); }
  });
  function ronda() {
    seq = []; while (seq.length < largo) { const r = Math.floor(Math.random() * 9); if (seq[seq.length - 1] !== r) seq.push(r); }
    pos = 0; msg.textContent = 'Mira…';
    seq.forEach((n, k) => luego(() => destella(cel[n], 'luz', 520), 700 + k * 820));
    luego(() => { turno = true; msg.textContent = 'Ahora tú, en el mismo orden'; }, 700 + seq.length * 820);
  }
  ronda();
}

// ----- Lista: palabras, distracción y reconocimiento -----
const PALABRAS = ('mesa perro lápiz nube cuchara piano tortuga escalera globo zapato limón guitarra ventana camello pelota faro ' +
  'reloj sombrero cebolla martillo bicicleta paraguas cohete mariposa tijeras volcán almohada tambor caracol espejo ' +
  'cereza llave barco jirafa vela peine botella dragón fresa linterna ancla corona puente tiburón manzana cámara ' +
  'girasol cuaderno tenedor ballena mochila trompeta castillo fresno brocha piña campana pingüino tetera canoa ' +
  'semáforo caballo estrella cactus chaqueta helado tren abeja cometa naranja pulpo libro taza burro maleta').split(' ');
function lista(c) {
  const n = Math.max(6, Math.min(16, P().lis || 8)), todas = mezcla(PALABRAS), vistas = todas.slice(0, n), nuevas = todas.slice(n, n * 2);
  let i = 0;
  c.innerHTML = `<p class="j-msg" id="lMsg">Memoriza estas ${n} palabras</p><div class="palabra" id="lPal"></div>`;
  $('jInfo').textContent = n + ' palabras';
  const muestra = () => {
    if (i >= n) return distraccion();
    $('lPal').textContent = vistas[i]; $('lPal').classList.remove('entra'); void $('lPal').offsetWidth; $('lPal').classList.add('entra');
    $('lMsg').textContent = (i + 1) + ' de ' + n; i++; luego(muestra, 2300);
  };
  luego(muestra, 900);
  function distraccion() {   // 3 sumas para vaciar la memoria inmediata
    let q = 0;
    const pregunta = () => {
      if (q >= 3) return reconocer();
      const a = 3 + Math.floor(Math.random() * 15), b = 3 + Math.floor(Math.random() * 15), r = a + b;
      const ops = mezcla([r, r + 1 + Math.floor(Math.random() * 3), r - 1 - Math.floor(Math.random() * 3)]);
      c.innerHTML = `<p class="j-msg">Antes, una cuenta rápida (${q + 1} de 3)</p><div class="palabra">${a} + ${b}</div><div class="j-ops">${ops.map(o => `<button class="btn btn-claro" data-r="${o}">${o}</button>`).join('')}</div>`;
      c.querySelectorAll('[data-r]').forEach(b2 => b2.onclick = () => { q++; pregunta(); });
    };
    pregunta();
  }
  function reconocer() {
    const sel = new Set();
    c.innerHTML = `<p class="j-msg">Marca las ${n} palabras que viste</p><div class="chips j-palabras">${mezcla(vistas.concat(nuevas)).map(w => `<button class="chip" data-w="${w}">${w}</button>`).join('')}</div>
      <div class="pie"><button class="btn btn-tinta" id="lListo">Listo</button></div>`;
    c.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const w = b.dataset.w; sel.has(w) ? sel.delete(w) : sel.add(w); b.classList.toggle('on', sel.has(w)); $('jInfo').textContent = sel.size + ' de ' + n; });
    $('lListo').onclick = () => {
      const ac = vistas.filter(w => sel.has(w)).length, err = [...sel].filter(w => !vistas.includes(w)).length, pts = Math.max(0, ac - err);
      c.querySelectorAll('[data-w]').forEach(b => { const w = b.dataset.w; b.classList.add(vistas.includes(w) ? 'era' : 'no-era'); });
      const sig = ac === n && !err ? n + 2 : pts < n / 2 ? n - 2 : n;
      usar(N.guardarPr(JSON.stringify({ lis: Math.max(6, Math.min(16, sig)) })));
      $('lListo').textContent = 'Ver resultado';
      $('lListo').onclick = () => finJuego('lis', ac === n && !err ? n : pts, Math.min(15, pts), ac + ' de ' + n + ' palabras',
        (err ? 'Marcaste ' + err + (err === 1 ? ' que no estaba. ' : ' que no estaban. ') : '') + (sig > n ? 'Perfecto: la próxima vez serán ' + Math.min(16, sig) + '.' : 'Prueba el truco: pon cada palabra en un lugar de tu casa, en orden.'));
    };
  }
}

// ----- Atrás (n-back de posiciones) -----
function atrasJ(c) {
  const n = Math.max(1, P().nb || 1), total = 20 + n, pos = [];
  for (let k = 0; k < total; k++) pos.push(k >= n && Math.random() < .3 ? pos[k - n] : Math.floor(Math.random() * 9));
  let k = -1, toco = false, ok = 0, cuenta = 0;
  c.innerHTML = `<p class="j-msg">Toca "Igual" si está donde estuvo hace ${n} ${n === 1 ? 'paso' : 'pasos'}</p>
    <div class="rejilla quieta">${'<div class="celda"></div>'.repeat(9)}</div><button class="btn btn-tinta j-igual" id="aIgual">Igual</button>`;
  const cel = [...c.querySelectorAll('.celda')];
  $('jInfo').textContent = 'Nivel ' + n;
  $('aIgual').onclick = () => { if (k < n || toco) return; toco = true; $('aIgual').classList.add('pulsado'); };
  const califica = () => { if (k < n) return; const era = pos[k] === pos[k - n]; cuenta++; if (era === toco) ok++; };
  const paso = () => {
    califica(); k++; toco = false; $('aIgual').classList.remove('pulsado');
    if (k >= total) {
      const acc = Math.round(ok / cuenta * 100), sig = acc >= 80 ? n + 1 : acc < 50 && n > 1 ? n - 1 : n;
      usar(N.guardarPr(JSON.stringify({ nb: sig })));
      return finJuego('atr', n * 100 + acc, Math.min(15, Math.round(acc / 10) + n * 2), acc + '% de aciertos',
        sig > n ? 'Muy bien: la próxima vez subes al nivel ' + sig + '.' : sig < n ? 'Bajamos al nivel ' + sig + ' para afianzar. Así se avanza.' : 'Con 80% o más subes de nivel.');
    }
    cel.forEach(x => x.classList.remove('luz')); void cel[0].offsetWidth; cel[pos[k]].classList.add('luz');
    luego(() => cel[pos[k]] && cel[pos[k]].classList.remove('luz'), 600);
    luego(paso, 2400);
  };
  luego(paso, 900);
}

// ----- Parejas -----
const FIGURAS = ['🍋', '🌙', '⭐', '🎈', '🌵', '🐢', '🎲', '🔑'];
function parejas(c) {
  const cartas = mezcla(FIGURAS.concat(FIGURAS));
  let abiertas = [], jugadas = 0, hechas = 0, bloqueo = false;
  c.innerHTML = `<div class="mazo">${cartas.map((f, i) => `<button class="carta" data-i="${i}" aria-label="Carta"><span>${f}</span></button>`).join('')}</div>`;
  $('jInfo').textContent = '0 jugadas';
  c.querySelectorAll('.carta').forEach(b => b.onclick = () => {
    if (bloqueo || b.classList.contains('vuelta') || b.classList.contains('par')) return;
    b.classList.add('vuelta'); abiertas.push(b);
    if (abiertas.length < 2) return;
    jugadas++; $('jInfo').textContent = jugadas + ' jugadas';
    const [a, z] = abiertas; abiertas = [];
    if (cartas[a.dataset.i] === cartas[z.dataset.i]) {
      a.classList.add('par'); z.classList.add('par'); hechas++;
      if (hechas === FIGURAS.length) luego(() => finJuego('par', Math.max(0, 34 - jugadas), Math.max(3, Math.min(15, 30 - jugadas)), jugadas + ' jugadas',
        'Lo mínimo posible es 8. Entre 14 y 20 es muy buen resultado.'), 700);
    } else { bloqueo = true; luego(() => { a.classList.remove('vuelta'); z.classList.remove('vuelta'); bloqueo = false; }, 850); }
  });
}
