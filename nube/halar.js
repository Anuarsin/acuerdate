// Halar hacia abajo para recargar en web, PWA, Capacitor o WebView. Sin dependencias. Va con halar.css.
// Mismo comportamiento y medidas que Halar.tsx; mando y withlove lo hacen en React Native: esta versión web es añadida.
//
//   <div class="halar"><div class="halar-lista">…contenido…</div></div>
//   const h = halar(document.querySelector('.halar'), { recargar: traerDatos, activo: () => !hojaAbierta });
//   h.recargar()  // para un botón «Recargar»        h.quitar()  // al desmontar
//
// `recargar` trae los datos de ESTA pantalla (no location.reload()) y falla (throw) si no se pudo.
function halar(caja, { recargar, activo = () => true, limite = 15000 }) {
  const UMBRAL = 64, RESISTENCIA = 0.5, MAXIMO = 120, REPOSO = 44, MINIMO = 500;
  const lista = caja.querySelector('.halar-lista');
  const texto = Object.assign(document.createElement('div'), { className: 'halar-texto', textContent: 'Hala para recargar' });
  texto.setAttribute('role', 'status');
  const barra = Object.assign(document.createElement('div'), { className: 'halar-barra', innerHTML: '<i></i>' });
  caja.prepend(texto); caja.append(barra);
  const relleno = barra.firstChild, espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cargando = false, dedo = null, y = 0;

  const decir = (t) => { if (texto.textContent !== t) texto.textContent = t; };
  const poner = (n, ms = 0) => {
    y = n;
    const t = ms && !quieto() ? `${ms}ms cubic-bezier(.2,.8,.3,1)` : '0s';
    lista.style.transition = `transform ${t}`; texto.style.transition = `opacity ${t}`;
    lista.style.transform = n ? `translateY(${n}px)` : '';
    texto.style.opacity = Math.min(1, Math.max(0, (n - 30) / 14));
  };
  const llenar = (n, ms) => { relleno.style.transition = `transform ${ms}ms cubic-bezier(.2,.8,.3,1)`; relleno.style.transform = `scaleX(${n})`; };

  async function hacer() {
    if (cargando) return; // nunca dos a la vez
    cargando = true; lista.setAttribute('aria-busy', 'true');
    decir('Recargando…'); poner(REPOSO, 250);
    barra.style.transition = '0s'; barra.style.opacity = 1;
    llenar(0, 0); relleno.getBoundingClientRect(); llenar(0.85, 2500); // espera en 85 %: el final solo llega al terminar
    const t0 = Date.now();
    let bien = true, reloj;
    try { await Promise.race([recargar(), new Promise((_, no) => { reloj = setTimeout(() => no(new Error('tiempo')), limite); })]); }
    catch { bien = false; } finally { clearTimeout(reloj); }
    await espera(Math.max(0, MINIMO - (Date.now() - t0)));
    if (bien) { llenar(1, 250); await espera(250); } else { decir('No se pudo recargar'); await espera(1200); }
    poner(0, 250); barra.style.transition = 'opacity 250ms'; barra.style.opacity = 0;
    await espera(250);
    llenar(0, 0); lista.removeAttribute('aria-busy'); decir('Hala para recargar'); cargando = false;
  }

  // Algo con scroll propio (una lista dentro de la página) manda mientras no esté arriba del todo.
  const todoArriba = (e) => { for (; e && e !== caja; e = e.parentElement) if (e.scrollTop > 0) return false; return true; };
  const inicio = (e) => {
    if (dedo?.va) poner(0, 250);  // entró otro dedo: se cancela
    dedo = null;
    if (e.touches.length !== 1 || cargando || !activo()) return;
    if (e.target.closest?.('[data-no-halar], input[type=range], canvas')) return; // mapas, firmas, controles
    if (!todoArriba(e.target)) return;
    dedo = { x: e.touches[0].clientX, y: e.touches[0].clientY, va: false };
  };
  const movio = (e) => {
    if (!dedo) return;
    const dx = e.touches[0].clientX - dedo.x, dy = e.touches[0].clientY - dedo.y;
    if (!dedo.va) {
      if (!dx && !dy) return;
      // Se decide en el primer movimiento: si no se frena ahí, el navegador empieza a desplazar y ya no deja frenarlo.
      if (dy <= 0 || dy <= Math.abs(dx) * 1.5 || !e.cancelable) { dedo = null; return; }
      dedo.va = true;
    }
    if (e.cancelable) e.preventDefault();
    poner(Math.min(MAXIMO, Math.max(0, dy) * RESISTENCIA));
    decir(y >= UMBRAL ? 'Suelta para recargar' : 'Hala para recargar');
  };
  const solto = () => { const va = dedo?.va; dedo = null; if (va) { if (y >= UMBRAL) hacer(); else poner(0, 250); } };
  const cancelo = () => { const va = dedo?.va; dedo = null; if (va) poner(0, 250); };

  const oye = [['touchstart', inicio, { passive: true }], ['touchmove', movio, { passive: false }], ['touchend', solto], ['touchcancel', cancelo]];
  for (const [t, f, o] of oye) caja.addEventListener(t, f, o);
  return { recargar: hacer, quitar() { for (const [t, f, o] of oye) caja.removeEventListener(t, f, o); texto.remove(); barra.remove(); poner(0); } };
}
if (typeof module !== 'undefined') module.exports = { halar };
