/* Navegación común (pestañas de arriba, recargar halando) y Ajustes: una lista corta de temas; cada tema se abre aparte. */

// ---------- pestañas de arriba dentro de una sección ----------
const SEG = { gym: 'entreno', logros: 'premios' };   // la que está abierta en cada sección (se recuerda mientras la app siga abierta)
const SEG_GYM = [['entreno', 'Entreno'], ['progreso', 'Progreso'], ['comida', 'Comida'], ['amigos', 'Amigos']];
const segmentos = (id, ops, activa) => `<div class="seg" role="tablist" style="--n:${ops.length}">${ops.map(([k, t, n]) =>
  `<button role="tab" aria-selected="${k === activa}" data-seg="${id}:${k}">${t}${n ? ` <em>${n}</em>` : ''}</button>`).join('')}</div>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-seg]'); if (!b) return;
  const [id, k] = b.dataset.seg.split(':');
  if (id === 'pend') return ir(k);
  SEG[id] = k; pinta(); scrollTo(0, 0);
});

// ---------- halar hacia abajo para recargar (halar.js) ----------
/* llama a algo del celular y espera su respuesta, que llega por una función de window */
const conRespuesta = (vuelta, pedir) => new Promise((ok, mal) => {
  const antes = window[vuelta];
  window[vuelta] = r => { window[vuelta] = antes; antes(r); r && r.error ? mal(new Error(r.error)) : ok(); };
  pedir();
});
async function recargaVista() {
  refrescar(true);
  const t = [];
  if (N.actualizar) t.push(conRespuesta('alActualizar', () => N.actualizar()));   // también dice si hay internet
  if (conectado()) t.push(vista === 'resenas' && N.resenas ? rzCarga(false, true).then(ok => { if (!ok) throw new Error('sin internet'); }) : conRespuesta('alNube', () => N.cuentaSync()));
  if (vista === 'gym' && G && G.perfil) { gRefrescarPasos(); if (G.amigos && G.amigos.alias) pedirAmigos(null); }
  await Promise.all(t);
}
let jalador = null;
addEventListener('load', () => { jalador = halar($('zona'), { recargar: recargaVista, activo: () => libre() && scrollY <= 0 && $('barraAct').hidden }); });

// ---------- Ajustes ----------
const permisosDe = () => { try { return JSON.parse(N.permisos()); } catch (e) { return {}; } };
function permisosFaltan() {
  const p = permisosDe(), a = D.aj.pantalla !== false;
  return [p.notis === false, p.exactas === false, p.bateria === false, a && p.encima === false, a && p.completa === false, autoinicio() && !localStorage.getItem('auto-ok')].filter(Boolean).length;
}
const sw = (t, s, on, attr) => `<div class="interruptor"><div><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div><button class="sw" role="switch" aria-label="${t}" aria-checked="${!!on}" ${attr}></button></div>`;
const filaHora = (t, s, k) => `<label class="fila-hora"><div><b>${t}</b><small>${s}</small></div><input type="time" value="${D.aj[k]}" data-hora="${k}"></label>`;
const LETRAS = [['1', 'Normal'], ['1.1', 'Grande'], ['1.2', 'Más grande']];
const letraDe = () => localStorage.getItem('letra') || '1';
const inicioDe = () => { const i = localStorage.getItem('inicio') || 'hoy'; return seccionesOff().includes(i) ? 'hoy' : i; };
const NOMBRE_SEC = { hoy: 'Pendientes', gym: 'Gym', mente: 'Mente', logros: 'Logros', resenas: 'Reseñas' };

const AJ = {
  cuenta: { t: 'Mi cuenta', i: 'user-circle', s: () => { const c = cuentaDe(); return c.conectada ? esc(c.correo || 'Conectada') : 'Guarda tus cosas por si cambias de celular'; }, html: () => tarjetaCuenta() },
  avisos: { t: 'Avisos y permisos', i: 'bell', s: () => { const n = permisosFaltan(); return n ? `<span class="rojo">${n === 1 ? 'Falta 1 permiso' : `Faltan ${n} permisos`}</span>` : 'Todo listo'; }, html: () => {
    const p = permisosDe(), a = D.aj.pantalla !== false;
    const est = (ok, t, s, perm, b) => `<div class="estado${ok ? '' : ' mal'}"><span class="punto">${ok ? ICO.check : ICO.imp}</span><div><b>${t}</b><small>${s}</small></div>${ok ? '' : `<button data-perm="${perm}">${b}</button>`}</div>`;
    const auto = !!localStorage.getItem('auto-ok');
    return `<h3 class="aj-h">Permisos del celular</h3><p class="aj-p">Con todo en verde no se pierde ningún aviso.</p>
    <div class="tarjeta">
      ${est(p.notis !== false, 'Notificaciones', p.notis !== false ? 'Activadas' : 'Apagadas: no te puedo avisar', 'notis', 'Activar')}
      ${est(p.exactas !== false, 'Avisar a la hora exacta', p.exactas !== false ? 'Permitido' : 'Los avisos pueden llegar tarde', 'exactas', 'Permitir')}
      ${est(p.bateria !== false, 'Seguir con la app cerrada', p.bateria !== false ? 'El celular no la apaga' : 'El celular la puede apagar para ahorrar batería', 'bateria', 'Arreglar')}
      ${autoinicio() ? est(auto, 'Inicio automático', auto ? 'Lo activaste' : 'En este celular hay que activarlo a mano', 'auto', 'Activar') : ''}
      ${a ? est(p.encima !== false, 'Aparecer sobre otras apps', p.encima !== false ? 'Te aviso aunque estés usando el celular' : 'Solo verás la notificación', 'encima', 'Permitir')
        + est(p.completa !== false, 'Aparecer con el celular bloqueado', p.completa !== false ? 'Prende la pantalla y te avisa' : 'No prende la pantalla', 'completa', 'Permitir') : ''}
    </div>
    <h3 class="aj-h">Cómo te aviso</h3>
    <div class="tarjeta">
      ${sw('Pantalla completa', 'El aviso ocupa la pantalla hasta que elijas «Hecho» o «Posponer»', a, 'data-aj="pantalla"')}
      ${sw('Pendientes siempre a la vista', 'Una notificación fija, sin sonido, con lo que te falta', D.aj.fija, 'data-aj="fija"')}
      ${N.mirarRespuestas ? sw('Cuando te respondan', 'Si alguien contesta tu reseña o tu comentario. Con la app cerrada puede tardar unos 15 minutos', D.aj.respuestas !== false, 'data-aj="respuestas"') : ''}
    </div>
    <h3 class="aj-h">Probar</h3>
    <div class="tarjeta aj-bots">
      <button class="btn btn-claro" id="bProbar">Mandarme un aviso ahora</button>
      ${a ? '<button class="btn btn-claro" id="bProbarPantalla">Ver el aviso en pantalla completa</button>' : ''}
      <button class="btn btn-claro" id="bProbarCerrada">Avisarme en 1 minuto con la app cerrada</button>
    </div>`; } },
  horas: { t: 'Horarios', i: 'clock', s: () => `Silencio de ${horaCorta(D.aj.silIni)} a ${horaCorta(D.aj.silFin)}`, html: () => `
    <h3 class="aj-h">No molestar</h3><p class="aj-p">A estas horas no te insisto. Solo suena lo que marques como importante.</p>
    <div class="tarjeta">${filaHora('Desde', 'Cuando te vas a dormir', 'silIni')}${filaHora('Hasta', 'Cuando te levantas', 'silFin')}</div>
    <h3 class="aj-h">Resumen del día</h3>
    <div class="tarjeta">${sw('Recibir el resumen', 'En la mañana lo que tienes hoy; en la noche lo que viene', D.aj.resumen, 'data-aj="resumen"')}
      ${D.aj.resumen ? filaHora('En la mañana', 'Tu plan del día', 'manana') + filaHora('En la noche', 'Repaso antes de dormir', 'noche') : ''}</div>` },
  aspecto: { t: 'Apariencia', i: 'palette', s: () => ({ auto: 'Automática', claro: 'Clara', oscuro: 'Oscura' })[temaElegido()] + ', letra ' + (LETRAS.find(l => l[0] === letraDe()) || LETRAS[0])[1].toLowerCase(), html: () => `
    <h3 class="aj-h">Color de la pantalla</h3><div class="tarjeta">${selectorTema()}</div>
    <h3 class="aj-h">Tamaño de la letra</h3>
    <div class="tarjeta"><div class="aj-letras">${LETRAS.map(([k, t], i) => `<button data-letra="${k}" class="${letraDe() === k ? 'on' : ''}" aria-pressed="${letraDe() === k}"><i style="font-size:${20 + i * 5}px">Aa</i>${t}</button>`).join('')}</div></div>` },
  ver: { t: 'Personalizar', i: 'sliders', s: () => 'Elige qué secciones y tarjetas ves', html: () => {
    const off = seccionesOff(), g = G && G.perfil && !off.includes('gym'), o = g ? ocultos() : [];
    return `<h3 class="aj-h">Secciones de abajo</h3><p class="aj-p">Apaga las que no uses. No se borra nada: al prenderlas vuelve todo.</p>
    <div class="tarjeta" id="ajSecciones">${SECCIONES.map(([k, t, s]) => sw(t, s, !off.includes(k), `data-seccion="${k}"`)).join('')}</div>
    <h3 class="aj-h">Al abrir la app, mostrar</h3>
    <div class="chips aj-inicio">${Object.keys(NOMBRE_SEC).filter(k => !off.includes(k)).map(k => `<button class="chip${inicioDe() === k ? ' on' : ''}" data-inicio="${k}" aria-pressed="${inicioDe() === k}">${NOMBRE_SEC[k]}</button>`).join('')}</div>
    ${g ? `<h3 class="aj-h">Tarjetas del gym</h3><p class="aj-p">Deja solo lo que te interesa.</p>
      ${SEG_GYM.map(([sg, tit]) => `<div class="tarjeta"><p class="aj-sub">${tit}</p>${PARTES_GYM.filter(x => x[3] === sg).map(([k, t]) => sw(t, '', !o.includes(k), `data-gv="${k}"`)).join('')}</div>`).join('')}
      <div class="tarjeta">${sw('Tiempo de descanso', 'Un reloj entre series cuando anotas', !G.sinReposo, 'data-swreposo')}</div>` : ''}`; } },
  copia: { t: 'Copia de seguridad', i: 'cloud-arrow-up', s: () => cuentaDe().conectada ? 'Se guarda sola en tu cuenta' : 'Guarda o recupera tus pendientes', html: () => `
    <p class="aj-p">${cuentaDe().conectada ? 'Tu cuenta ya guarda todo sola. Esto es una copia aparte, solo de tus pendientes.' : 'Lo más fácil es crear una cuenta: guarda todo sola. Si no quieres, usa una copia.'}</p>
    <div class="tarjeta aj-bots">${cuentaDe().conectada ? '' : '<button class="btn btn-tinta" data-cta="crear">Crear una cuenta</button>'}
      <button class="btn btn-claro" id="bExportar">Guardar una copia</button><button class="btn btn-claro" id="bImportar">Recuperar desde una copia</button></div>` },
};
const horaCorta = v => { const [h, m] = String(v || '0:00').split(':').map(Number); return hora(new Date(2020, 0, 1, h, m).getTime()); };
const icoFlecha = () => icoLinea('chevron-right', 'aj-fl');

function pintaAjustes() {
  if (!G) gLeer();
  const fila = k => { const a = AJ[k]; return `<button class="aj-fila" data-aj-abrir="${k}"><i>${icoDuo(a.i)}</i><span><b>${a.t}</b><small>${a.s()}</small></span>${icoFlecha()}</button>`; };
  $('vAjustes').innerHTML = `
    <div class="tarjeta aj-lista">${fila('cuenta')}</div>
    <div class="tarjeta aj-lista">${fila('avisos')}${fila('horas')}</div>
    <div class="tarjeta aj-lista">${fila('ver')}${fila('aspecto')}</div>
    <div class="tarjeta aj-lista">${fila('copia')}</div>
    <p class="aj-version">${(() => { try { const v = JSON.parse(N.versiones()); return `Versión ${v.apk}.${v.web}`; } catch (e) { return 'Acuérdate'; } })()}. Se actualiza sola.</p>`;
  refrescaAj();
}
function refrescaAj() { const e = $('ajCuerpo'); if (e && AJ[e.dataset.k]) e.innerHTML = AJ[e.dataset.k].html(); }
const abreAj = k => abrePanel(AJ[k].t, () => `<div id="ajCuerpo" data-k="${k}">${AJ[k].html()}</div>`);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(refrescaAj, 300); });   // vuelve de los permisos del celular
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const ds = b.dataset;
  if (b.closest('#ajCuerpo')) setTimeout(refrescaAj);   // también cuando se abrió desde el gym
  if (ds.ajAbrir) abreAj(ds.ajAbrir);
  else if (ds.inicio) { guardaPref('inicio', ds.inicio); refrescaAj(); }
  else if (ds.letra) { guardaPref('letra', ds.letra); aplicaLetra(); refrescaAj(); pinta(); }
});
