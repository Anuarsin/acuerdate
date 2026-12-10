"""Capturas y medición de la isla en Chrome (sin servidor: file://).
uso: python fuente/isla/probar.py          → fuente/isla/capturas/*.png y un resumen de cuadros perdidos"""
import json, statistics, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

AQUI = Path(__file__).resolve().parent
WWW = AQUI.parent.parent / 'www'
SAL = AQUI / 'capturas'; SAL.mkdir(exist_ok=True)
DEMO = (WWW / 'isla-demo.html').as_uri()
solo = sys.argv[1:]  # nombres a capturar (vacío = todo)


def quiere(n): return not solo or any(s in n for s in solo)


with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--disable-gpu'])
    ctx = b.new_context(viewport={'width': 760, 'height': 900}, device_scale_factor=3)
    errores = []
    pg = None

    def cargar(q, oscuro=False):
        # una pestaña nueva por captura: recargar muchas veces la misma termina tumbando el renderer
        global pg
        if pg: pg.close()
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errores.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errores.append(m.text))
        pg.goto(DEMO, wait_until='domcontentloaded')
        if oscuro: pg.evaluate("document.getElementById('tel').classList.add('oscuro')")
        pg.evaluate(f"cargar({json.dumps(q)})")
        pg.wait_for_timeout(250)
        f = [x for x in pg.frames if x.url.endswith('isla.html') or 'isla.html?' in x.url][0]
        f.wait_for_function("window.__isla && document.fonts.status === 'loaded'")
        return f

    tel = lambda: pg.locator('#tel').bounding_box()

    def foto(nombre, alto=210, ancho=393):
        if not quiere(nombre): return
        bb = tel()
        pg.screenshot(path=str(SAL / f'{nombre}.png'), clip={'x': bb['x'], 'y': bb['y'], 'width': ancho, 'height': alto})

    # 1. cerrada (sin abrirse sola)
    def simple(n, q, ms, oscuro=False, luego=None):
        if not quiere(n): return
        f = cargar(q, oscuro); pg.wait_for_timeout(ms)
        if luego: f.evaluate(luego + "; 0"); pg.wait_for_timeout(600)
        foto(n)
    simple('01-cerrada', 'n=1&noauto', 1100)
    simple('02-cerrada-3', 'n=3&noauto', 1100)

    # 2. el resorte al abrirse, congelado en varios momentos
    for ms in [0, 40, 80, 120, 160, 240, 320, 400, 600]:
        n = f'03-abre-{ms:03d}ms'
        if not quiere(n): continue
        f = cargar('n=1&noauto'); pg.wait_for_timeout(1000)
        f.evaluate(f"__isla.pausarEn({ms}); __isla.abrir(); 0"); pg.wait_for_timeout(450)
        foto(n)

    # 3. abierta y quieta
    simple('04-abierta', 'n=1', 1600)
    simple('05-abierta-3', 'n=3', 1600)
    simple('06-titulo-largo', 'n=1&largo', 1600)
    simple('07-importante', 'n=2&imp', 1600)
    simple('08-en-curso', 'n=1&curso', 1600)
    simple('09-es-ahora-oscuro', 'n=1&ahora', 1600, oscuro=True)
    simple('10-luego', 'n=1', 1600, luego="__isla.luego(true)")
    simple('11-siguiente', 'n=3', 1600, luego="__isla.siguiente()")

    # 5. confirmaciones (congeladas a los 1100 ms, ya quietas)
    for tipo, q in [('hecho', 'n=1'), ('haciendo', 'n=1'), ('p15', 'n=1'), ('p60', 'n=1'), ('hecho', 'n=2')]:
        n = f'12-confirma-{tipo}' + ('-y-sigue' if q == 'n=2' else '')
        if not quiere(n): continue
        f = cargar(q); pg.wait_for_timeout(1600)
        f.evaluate(f"__isla.pausarEn(1100); __isla.actuar('{tipo}'); 0"); pg.wait_for_timeout(300)
        foto(n)
    for ms in [60, 140, 220, 320]:
        n = f'13-confirma-morph-{ms:03d}ms'
        if not quiere(n): continue
        f = cargar('n=1'); pg.wait_for_timeout(1600)
        f.evaluate(f"__isla.pausarEn({ms}); __isla.actuar('hecho')"); pg.wait_for_timeout(300)
        foto(n)

    # 6. cerrándose
    for ms in [60, 140, 240]:
        n = f'14-cierra-{ms:03d}ms'
        if not quiere(n): continue
        f = cargar('n=1'); pg.wait_for_timeout(1600)
        f.evaluate(f"__isla.pausarEn({ms}); __isla.plegar(); 0"); pg.wait_for_timeout(300)
        foto(n)

    # 7. movimiento reducido
    simple('15-sinmov', 'n=1&sinmov', 1200)
    simple('16-cerrada-oscuro', 'n=2&noauto', 1100, oscuro=True)

    # 7b. v2: Deshacer, la pestaña del borde y su vuelta
    simple('17-confirma-deshacer', 'n=1', 1600, luego="__isla.pausarEn(1400); __isla.actuar('hecho')")
    simple('18-borde', 'n=1&noauto', 900, luego="__isla.retirar()")
    for ms in [80, 200, 360]:
        n = f'19-se-retira-{ms:03d}ms'
        if not quiere(n): continue
        f = cargar('n=1&noauto'); pg.wait_for_timeout(1000)
        f.evaluate(f"__isla.pausarEn({ms}); __isla.retirar(); 0"); pg.wait_for_timeout(300)
        foto(n)
    if quiere('20-borde-completo'):
        f = cargar('n=1&noauto'); pg.wait_for_timeout(900); f.evaluate("__isla.retirar(); 0"); pg.wait_for_timeout(1200)
        foto('20-borde-completo', alto=500)
    simple('21-viejas', 'n=2&viejas=5', 1600)
    simple('22-repite-saltar', 'n=1&rep', 1600, luego="__isla.pausarEn(1100); __isla.actuar('nohare')")

    # 7c. M6: ningún borde duro. Teléfono blanco sin app; en cada cuadro congelado de cada transición se compara
    #     la fila/columna de píxeles justo DENTRO del borde de la ventana con la de justo FUERA (a 3x).
    #     Si la sombra o la forma se cortaran, adentro habría gris y afuera blanco.
    from PIL import Image, ImageChops
    import io
    bordes = []
    def dentro(x, y, R=46):   # dentro de la pantalla redondeada de la demo (radio 46): fuera es el marco del teléfono, no un borde de la isla
        cx = R if x < R else 393 - R if x > 393 - R else x
        return y >= R or (x - cx) ** 2 + (y - R) ** 2 <= (R - 1) ** 2
    def revisar(nombre):
        bb = tel(); v = pg.locator('#ventana').bounding_box()
        if not v or v['width'] < 2: return
        img = Image.open(io.BytesIO(pg.screenshot(clip={'x': bb['x'], 'y': bb['y'], 'width': 393, 'height': 600}))).convert('L')
        k = 3; x0, y0 = round((v['x'] - bb['x']) * k), round((v['y'] - bb['y']) * k)
        x1, y1 = round((v['x'] + v['width'] - bb['x']) * k), round((v['y'] + v['height'] - bb['y']) * k)
        peor = 0; donde = None
        lados = {'abajo': [(x, y1 - 1, x, y1 + 1) for x in range(x0, min(x1, 393 * k))],
                 'derecha': [(x1 - 1, y, x1 + 1, y) for y in range(y0, y1)] if x1 < 393 * k - 2 else [],
                 'arriba': [(x, y0, x, y0 - 2) for x in range(x0, min(x1, 393 * k))]}
        if x0 > 2: lados['izquierda'] = [(x0, y, x0 - 2, y) for y in range(y0, y1)]
        for lado, pares in lados.items():
            for (ax, ay, bx, by) in pares:
                if 0 <= by < img.height and 0 <= ay < img.height and 0 <= bx < img.width and 0 <= ax < img.width                         and dentro(ax / k, ay / k) and dentro(bx / k, by / k):
                    d = abs(img.getpixel((ax, ay)) - img.getpixel((bx, by)))
                    if d > peor: peor = d; donde = (lado, ax // k, ay // k, img.getpixel((ax, ay)), img.getpixel((bx, by)))
        # V4: además, la forma nunca pasa del borde de la ventana ni de la pantalla (salvo la pestaña, a la izquierda)
        fr_ = [x for x in pg.frames if 'isla.html' in x.url][0]
        r = fr_.evaluate("(() => { const r = document.getElementById('isla').getBoundingClientRect(), b = __isla.estado().ancla === 'borde'; return [(!b && r.left < -.5) || r.top < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5, r.right]; })()")
        if r[0] or (v['x'] - bb['x']) + r[1] > 393.5: peor = max(peor, 255); donde = ('forma fuera de la ventana/pantalla', r)
        bordes.append((nombre, peor, donde))
        if peor > 6:
            m = 30
            img.crop((max(0, x0 - m), max(0, y0 - m), min(img.width, x1 + m), min(img.height, y1 + m))).save(str(SAL / f'm6-{nombre}.png'))
    def blanco():
        pg.evaluate("document.getElementById('app').style.visibility = 'hidden'; document.getElementById('tel').style.background = '#fff'")
    if not solo or 'm6' in solo:
        casos = [('abre', 'n=1&noauto', 1000, "__isla.abrir()", [16, 40, 80, 120, 160, 200, 260, 320, 400, 500, 700]),
                 ('cierra', 'n=1', 1600, "__isla.plegar()", [16, 60, 120, 200, 300, 450]),
                 ('confirma', 'n=1', 1600, "__isla.actuar('hecho')", [16, 60, 120, 200, 300, 450, 700]),
                 ('siguiente', 'n=3&largo', 1600, "__isla.siguiente()", [130, 200, 300, 450]),
                 ('se-retira', 'n=1&noauto', 1000, "__isla.retirar()", [40, 120, 200, 300, 420, 600]),
                 ('vuelve', 'n=1&noauto', 1000, None, [40, 120, 250, 400, 600, 900]),
                 ('sale', 'n=1', 1600, "__isla.salir()", [40, 120, 200, 320])]
        for nom, q, ms0, js, momentos in casos:
            for ms in momentos:
                f = cargar(q); blanco(); pg.wait_for_timeout(ms0)
                if nom == 'vuelve':
                    f.evaluate("__isla.retirar(); 0"); pg.wait_for_timeout(1200)
                    f.evaluate(f"__isla.pausarEn({ms}); __isla.volver(); 0")
                else:
                    f.evaluate(f"__isla.pausarEn({ms}); {js}; 0")
                pg.wait_for_timeout(max(350, ms) if nom == 'vuelve' else 350)
                revisar(f'{nom}-{ms:04d}')
            # en reposo también
        for nom, q in [('reposo-mini', 'n=1&noauto'), ('reposo-abierta', 'n=1'), ('reposo-abierta-larga', 'n=3&largo&imp'),
                       ('reposo-borde', 'n=1&noauto')]:
            f = cargar(q); blanco(); pg.wait_for_timeout(1700)
            if nom == 'reposo-borde': f.evaluate("__isla.retirar(); 0"); pg.wait_for_timeout(1300)
            revisar(nom)
        # tiempo real, sin congelar: muestras cada cuadro de una apertura + cierre + confirmación
        f = cargar('n=2&noauto'); blanco(); pg.wait_for_timeout(1100)
        f.evaluate("setTimeout(() => __isla.abrir(), 0); setTimeout(() => __isla.actuar('hecho'), 900); 0")
        for i in range(40): revisar(f'vivo-{i:02d}'); pg.wait_for_timeout(30)
        # confirmación → siguiente (de 56 de alto a la tarjeta abierta), en tiempo real
        f = cargar('n=2&largo'); blanco(); pg.wait_for_timeout(1600)
        f.evaluate("__isla.actuar('p15'); 0"); pg.wait_for_timeout(1850)
        for i in range(30): revisar(f'sigue-{i:02d}'); pg.wait_for_timeout(25)
        # llega otra (empujón) y la pestaña que vuelve, en tiempo real
        f = cargar('n=1'); blanco(); pg.wait_for_timeout(1600)
        f.evaluate("__sim.agregar({t: 'Llamar al plomero por la fuga de la cocina antes de que se vaya'}); 0")
        for i in range(20): revisar(f'empujon-{i:02d}'); pg.wait_for_timeout(25)
        f = cargar('n=1&noauto'); blanco(); pg.wait_for_timeout(900); f.evaluate("__isla.retirar(); 0"); pg.wait_for_timeout(1300)
        f.evaluate("__isla.volver(); 0")
        for i in range(30): revisar(f'vuelve-vivo-{i:02d}'); pg.wait_for_timeout(25)
        malos = [x for x in bordes if x[1] > 6]
        for x in malos[:6]: print('   ', x)
        print(f'M6 bordes: {len(bordes)} cuadros revisados, peor diferencia {max(x[1] for x in bordes)} de 255; con borde duro (>6): {malos or "ninguno"}')
        # recortes a 3x de los límites (abajo-derecha de la ventana) para mirar a ojo
        for nom, q, js in [('m6-zoom-abierta', 'n=1', None), ('m6-zoom-mini', 'n=1&noauto', None), ('m6-zoom-confirma', 'n=1', "__isla.pausarEn(1100); __isla.actuar('hecho')"),
                           ('m6-zoom-abre-120', 'n=1&noauto', "__isla.pausarEn(120); __isla.abrir()"), ('m6-zoom-borde', 'n=1&noauto', "__isla.retirar()")]:
            f = cargar(q); blanco(); pg.wait_for_timeout(1700)
            if js: f.evaluate(js + '; 0'); pg.wait_for_timeout(1300 if 'retirar' in js else 350)
            pg.evaluate("document.getElementById('tel').classList.add('marco')")
            bb = tel(); v = pg.locator('#ventana').bounding_box()
            x, y = v['x'] + v['width'] - 70, v['y'] + v['height'] - 50
            if 'borde' in nom: x, y = v['x'], v['y'] - 10
            pg.screenshot(path=str(SAL / f'{nom}.png'), clip={'x': max(bb['x'], x), 'y': y, 'width': 100, 'height': 80})

    # 8. cuadros: se abre y se cierra en tiempo real, 3 veces
    res = []
    if not solo or 'cuadros' in solo:
        f = cargar('n=1&noauto'); pg.wait_for_timeout(1000)
        for i in range(3):
            d = f.evaluate("""async () => { const m = __isla.medir(1400); setTimeout(() => __isla.abrir(), 50); setTimeout(() => __isla.plegar(), 800); return await m; }""")
            res += d
            pg.wait_for_timeout(300)
        med = statistics.median(res)
        perdidos = sum(max(0, round(x / med) - 1) for x in res)
        print(f'cuadros: {len(res)}  mediana {med:.2f} ms  peor {max(res):.1f} ms  perdidos {perdidos}  (>{1.5*med:.1f} ms: {sum(1 for x in res if x > 1.5*med)})')
    print('errores:', errores or 'ninguno')
    b.close()
