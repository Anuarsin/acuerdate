/* ---------- En casa: flexiones, abdominales o lo que hagas por tu cuenta ----------
   Va aparte en G.casa = [{ id, f: 'AAAA-MM-DD', ej, n, s: [reps o segundos] }]: no es un día de gym,
   no suma a la racha, a la semana, a los músculos ni a lo que ven tus amigos. Solo queda anotado. */
const CASA = [['flex', 'Flexiones'], ['sent', 'Sentadillas'], ['abd', 'Abdominales'], ['plancha', 'Plancha', 's'], ['domi', 'Dominadas'],
  ['fondos', 'Fondos'], ['zanc', 'Zancadas'], ['puente', 'Puente de glúteo'], ['burpee', 'Burpees'], ['escal', 'Escaladores'],
  ['tijera', 'Saltos de tijera'], ['otro', 'Otro']];
ICONOS.casa = '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>';
const CASAI = Object.fromEntries(CASA.map(c => [c[0], c]));
const casaDe = f => (G.casa || []).filter(x => x.f === f);
const casaSeg = x => x.ej === 'plancha' || x.seg;
const casaTxt = x => x.s.join(' · ') + (casaSeg(x) ? ' s' : '');

/* en la tarjeta del día */
function casaDia(f) {
  const l = casaDe(f); if (!l.length) return '';
  return `<div class="h-casa"><small>${icoSvg('casa')} En casa</small>${l.map(x => `<button data-hcasaed="${x.id}"><b>${esc(x.n)}</b> ${casaTxt(x)}</button>`).join('')}</div>`;
}
/* en Mi semana: el total de lo hecho en casa */
function casaSemana() {
  const ini = ymd(inicioSemana() + 3600e3), t = {};
  (G.casa || []).filter(x => x.f >= ini).forEach(x => { const k = x.n.toLowerCase(); t[k] = t[k] || { n: 0, seg: casaSeg(x) }; t[k].n += x.s.reduce((a, b) => a + b, 0); });
  const l = Object.entries(t); if (!l.length) return '';
  return `<p class="h-resumen h-casa-sem">En casa: ${l.map(([k, v]) => v.seg ? `${k} ${v.n} s` : `${v.n} ${k}`).join(', ')}.</p>`;
}

function hojaCasa(f, idEd) {
  G.casa = G.casa || [];
  const ed = idEd ? G.casa.find(x => x.id === idEd) : null;
  let ej = ed ? ed.ej : (G.casaUlt || 'flex'), series = ed ? ed.s.slice() : [];
  const ultimo = k => { const x = G.casa.filter(z => z.ej === k).sort((a, b) => a.f < b.f ? 1 : -1)[0]; return x ? x.s[0] : ''; };
  const pinta = h => {
    const seg = ej === 'plancha';
    h.querySelector('#csEj').innerHTML = CASA.map(c => `<button type="button" class="chip${c[0] === ej ? ' on' : ''}" data-cej="${c[0]}">${c[1]}</button>`).join('');
    h.querySelector('#csOtro').hidden = ej !== 'otro';
    h.querySelector('#csTit').textContent = seg ? 'Segundos de cada serie' : 'Repeticiones de cada serie';
    if (!series.length) series = [ultimo(ej) || ''];
    h.querySelector('#csSer').innerHTML = series.map((v, i) => `<div class="cs-fila"><span>Serie ${i + 1}</span>
      <input type="number" inputmode="numeric" min="1" value="${v}" data-cs="${i}" aria-label="Serie ${i + 1}">
      ${series.length > 1 ? `<button type="button" class="cs-x" data-csx="${i}" aria-label="Quitar serie ${i + 1}">×</button>` : ''}</div>`).join('');
  };
  abreHoja(`<h2>${ed ? 'Editar lo de casa' : 'Ejercicio en casa'}</h2>
    <p class="sub">Para lo que haces por tu cuenta, como unas flexiones. Queda anotado aparte: no cuenta como día de gym.</p>
    <div class="chips" id="csEj"></div>
    <label class="campo" id="csOtro" hidden style="margin-top:12px"><span>¿Qué hiciste?</span><input id="csNom" maxlength="40" placeholder="Ej. sentadilla búlgara" value="${ed && ed.ej === 'otro' ? esc(ed.n) : ''}"></label>
    <p class="cs-tit" id="csTit"></p>
    <div id="csSer"></div>
    <button type="button" class="enlace" id="csMas">+ Otra serie</button>
    <div class="pie">${ed ? '<button class="btn btn-claro rojo" id="csBorra">Borrar</button>' : ''}<button class="btn btn-tinta" id="csOk">Guardar</button></div>`, h => {
    pinta(h);
    h.oninput = e => { const i = e.target.dataset.cs; if (i != null) series[+i] = e.target.value; };
    h.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.cej) { if (b.dataset.cej !== ej) { ej = b.dataset.cej; if (!series.some(v => +v > 0)) series = []; } pinta(h); if (ej === 'otro') $('csNom').focus(); }
      else if (b.dataset.csx) { series.splice(+b.dataset.csx, 1); pinta(h); }
      else if (b.id === 'csMas') { series.push(series[series.length - 1] || ''); pinta(h); const l = h.querySelectorAll('[data-cs]'); l[l.length - 1].focus(); }
      else if (b.id === 'csBorra') { G.casa = G.casa.filter(x => x !== ed); gGuardar(); cierraHoja(); refrescaDia(f); toast('Borrado'); }
      else if (b.id === 'csOk') {
        const s = series.map(v => Math.round(+String(v).replace(',', '.'))).filter(v => v > 0);
        if (!s.length) return h.querySelector('[data-cs]').focus();
        const n = ej === 'otro' ? ($('csNom').value.trim() || 'Otro') : CASAI[ej][1];
        if (ed) Object.assign(ed, { ej, n, s });
        else { const ya = casaDe(f).find(x => x.ej === ej && x.n === n);   // el mismo ejercicio el mismo día: se suman las series
          if (ya) ya.s = ya.s.concat(s); else G.casa.push({ id: gUid(), f, ej, n, s }); }
        G.casaUlt = ej; gGuardar(); cierraHoja(); refrescaDia(f);
        toast(`${n} en casa: ${s.join(' · ')}${ej === 'plancha' ? ' s' : ''}`);
      }
    };
  });
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.closest('#hoja')) return;
  if (b.dataset.hcasaed) { const x = (G.casa || []).find(z => z.id === b.dataset.hcasaed); if (x) hojaCasa(x.f, x.id); }
});
