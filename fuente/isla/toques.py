"""Pruebas de toques reales sobre la isla (clics del mouse = toques): botones, Luego, +más, deslizar, tocar fuera, interrumpir.
uso: python fuente/isla/toques.py"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

DEMO = (Path(__file__).resolve().parent.parent.parent / 'www' / 'isla-demo.html').as_uri()
fallas = []
sys.stdout.reconfigure(encoding='utf-8')


def ok(cond, txt):
    print(('ok    ' if cond else 'FALLA ') + txt)
    if not cond: fallas.append(txt)


with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--disable-gpu'])
    ctx = b.new_context(viewport={'width': 760, 'height': 900})

    def abrir_demo(q):
        pg = ctx.new_page()
        errores = []
        pg.on('pageerror', lambda e: errores.append(str(e)))
        pg.goto(DEMO, wait_until='domcontentloaded')
        pg.evaluate(f"cargar('{q}')"); pg.wait_for_timeout(250)
        f = [x for x in pg.frames if 'isla.html' in x.url][0]
        f.wait_for_function("window.__isla && document.fonts.status === 'loaded'")
        return pg, f, errores

    modo = lambda f: f.evaluate("__isla.estado().modo")
    registro = lambda pg: pg.locator('#registro').inner_text()

    # 1. Hecho con un toque real
    pg, f, err = abrir_demo('n=1'); pg.wait_for_timeout(1500)
    ok(modo(f) == 'abierta', 'se abre sola al llegar')
    pg.frame_locator('#ventana').locator('[data-a=hecho]').click(); pg.wait_for_timeout(250)
    ok(modo(f) == 'confirma', 'Hecho → confirmación')
    ok('accion(a, hecho)' in registro(pg), 'Hecho llama a accion(id, "hecho")')
    ok('+' in f.locator('#confA').inner_text(), 'muestra los puntos: ' + f.locator('#confA').inner_text())
    ok('Deshacer' in f.locator('#deshacer').inner_text() and f.locator('#deshacer').is_visible(), 'Hecho ofrece Deshacer')
    pg.wait_for_timeout(4600)   # v2: la confirmación de Hecho dura 4 s (para poder deshacer)
    ok('cerrar(' in registro(pg), 'sin nada más: se va y llama a cerrar(ep)')
    ok(not err, 'sin errores de JS ' + str(err)); pg.close()

    # 2. Luego → En 1 hora
    pg, f, err = abrir_demo('n=1'); pg.wait_for_timeout(1500)
    fl = pg.frame_locator('#ventana')
    fl.locator('[data-a=luego]').click(); pg.wait_for_timeout(450)
    ok(f.evaluate("document.getElementById('isla').classList.contains('luego')"), 'Luego muestra 15 min / 1 hora')
    fl.locator('[data-a=p60]').click(); pg.wait_for_timeout(300)
    ok('accion(a, p60)' in registro(pg), 'En 1 hora → accion(id, "p60")')
    ok('Te aviso a las' in f.locator('#confA').inner_text(), 'confirma la hora: ' + f.locator('#confA').inner_text())
    pg.close()

    # 3. Luego → volver (×)
    pg, f, err = abrir_demo('n=1'); pg.wait_for_timeout(1500)
    fl = pg.frame_locator('#ventana')
    fl.locator('[data-a=luego]').click(); pg.wait_for_timeout(450)
    fl.locator('[data-a=volver]').click(); pg.wait_for_timeout(450)
    ok(not f.evaluate("document.getElementById('isla').classList.contains('luego')"), '‹ vuelve a los tres botones')
    pg.close()

    # 4. Varias: +2 más pasa a la siguiente; Hecho sigue con la próxima
    pg, f, err = abrir_demo('n=3'); pg.wait_for_timeout(1500)
    fl = pg.frame_locator('#ventana')
    t1 = f.locator('#tit').inner_text()
    fl.locator('[data-a=mas]').click(); pg.wait_for_timeout(600)
    t2 = f.locator('#tit').inner_text()
    ok(t1 != t2, f'+2 más cambia de tarea ({t1} → {t2})')
    fl.locator('[data-a=hecho]').click(); pg.wait_for_timeout(4700)
    ok(modo(f) == 'abierta' and f.locator('#mas').inner_text() == '+1 más', 'después de Hecho sigue con la próxima (+1 más)')
    pg.close()

    # 5. Tocar el título abre la pantalla completa
    pg, f, err = abrir_demo('n=1'); pg.wait_for_timeout(1500)
    pg.frame_locator('#ventana').locator('#abrir').click(); pg.wait_for_timeout(200)
    ok('abrir(a)' in registro(pg), 'tocar el título llama a abrir(id)')
    pg.close()

    # 6. Tocar fuera la cierra; tocar la pastilla la vuelve a abrir
    pg, f, err = abrir_demo('n=1'); pg.wait_for_timeout(1500)
    pg.mouse.click(300, 600); pg.wait_for_timeout(700)
    ok(modo(f) == 'mini', 'tocar fuera la cierra')
    v = pg.locator('#ventana').bounding_box()
    ok(v['width'] < 160 and v['height'] < 90, f"cerrada, la ventana se encoge ({v['width']:.0f}×{v['height']:.0f})")
    pg.mouse.click(v['x'] + 30, v['y'] + 25); pg.wait_for_timeout(800)
    ok(modo(f) == 'abierta', 'tocar la pastilla la abre')
    pg.close()

    # 7. Deslizar hacia arriba: abierta → cerrada; cerrada → se guarda
    pg, f, err = abrir_demo('n=1'); pg.wait_for_timeout(1500)
    v = pg.locator('#ventana').bounding_box()
    x, y = v['x'] + 200, v['y'] + 60
    pg.mouse.move(x, y); pg.mouse.down()
    for i in range(1, 8): pg.mouse.move(x, y - i * 9); pg.wait_for_timeout(12)
    pg.mouse.up(); pg.wait_for_timeout(700)
    ok(modo(f) == 'mini', 'deslizar arriba la cierra')
    v = pg.locator('#ventana').bounding_box()
    x, y = v['x'] + 30, v['y'] + 25
    pg.mouse.move(x, y); pg.mouse.down()
    for i in range(1, 8): pg.mouse.move(x, y - i * 8); pg.wait_for_timeout(12)
    pg.mouse.up(); pg.wait_for_timeout(1100)
    ok(modo(f) == 'borde', 'deslizar arriba la pastilla la guarda en el borde')
    v = pg.locator('#ventana').bounding_box(); t = pg.locator('#tel').bounding_box()
    ok(v['x'] - t['x'] < 1 and v['width'] <= 16 and v['height'] <= 64, f"en el borde la ventana es la pestaña ({v['x'] - t['x']:.0f}, {v['y'] - t['y']:.0f}, {v['width']:.0f}×{v['height']:.0f})")
    pg.mouse.click(v['x'] + 6, v['y'] + v['height'] / 2); pg.wait_for_timeout(1300)
    ok(modo(f) == 'abierta', 'tocar la pestaña la trae abierta')
    pg.close()

    # 8. Se cierra sola a los 6 s
    pg, f, err = abrir_demo('n=1'); pg.wait_for_timeout(7600)
    ok(modo(f) == 'mini', 'se cierra sola después de ~6 s')
    pg.close()

    # 9. Interrumpir: tocar fuera a mitad de abrirse y volver a abrirla en pleno cierre (sin saltos)
    pg, f, err = abrir_demo('n=1&noauto'); pg.wait_for_timeout(1100)
    f.evaluate("__isla.abrir(); 0"); pg.wait_for_timeout(120)
    w1 = f.evaluate("__isla.estado().F.w")
    f.evaluate("__isla.plegar(); 0"); pg.wait_for_timeout(16)
    w2 = f.evaluate("__isla.estado().F.w")
    ok(abs(w2 - w1) < 40, f'al interrumpir no salta (ancho {w1:.0f} → {w2:.0f} en un cuadro)')
    pg.wait_for_timeout(90); f.evaluate("__isla.abrir(); 0"); pg.wait_for_timeout(900)
    ok(modo(f) == 'abierta' and abs(f.evaluate("__isla.estado().F.w") - f.evaluate("__isla.estado().W")) < 1, 'termina abierta y quieta')
    ok(not err, 'sin errores de JS ' + str(err))
    pg.close()

    # 9b. Deshacer con un toque real
    pg, f, err = abrir_demo('n=1'); pg.wait_for_timeout(1500)
    fl = pg.frame_locator('#ventana')
    fl.locator('[data-a=hecho]').click(); pg.wait_for_timeout(900)
    fl.locator('[data-a=deshacer]').click(); pg.wait_for_timeout(1200)
    ok('deshacer(a)' in registro(pg) and modo(f) == 'abierta' and f.locator('#tit').inner_text() == 'Tomar la pastilla de la presión', 'Deshacer vuelve la tarea y la abre')
    ok(not err, 'sin errores de JS ' + str(err))
    pg.close()

    # 9c. La pastilla ignorada se va al borde a los 10 s y la flecha atrás de la app queda libre
    pg, f, err = abrir_demo('n=1&noauto'); pg.wait_for_timeout(11000)
    ok(modo(f) == 'borde', 'ignorada 10 s: se va al borde')
    pg.click('#atras'); pg.wait_for_timeout(200)
    ok('atrás' in registro(pg), 'la flecha atrás de la app recibe el toque')
    pg.close()

    # 10. Llega otra mientras está abierta
    pg, f, err = abrir_demo('n=1'); pg.wait_for_timeout(1500)
    pg.click('#otra'); pg.wait_for_timeout(700)
    ok(f.locator('#mas').inner_text() == '+1 más', 'llega otra: aparece +1 más')
    pg.close()

    b.close()
print('\n' + ('TODO BIEN' if not fallas else f'{len(fallas)} fallas'))
