"""Capturas del gym en el simulador del navegador. uso: python ver.py nombre [js extra]"""
import sys, json, time
from pathlib import Path
from playwright.sync_api import sync_playwright
APP = Path(__file__).resolve().parents[3] / 'www' / 'index.html'
nom = sys.argv[1] if len(sys.argv) > 1 else 'gym'; extra = sys.argv[2] if len(sys.argv) > 2 else ''
DIA = 86400000; ahora = int(time.time() * 1000)
def ses(d, nom, ej): return {'id': 's%d' % d, 'ini': ahora - d * DIA - 3600e3, 'fin': ahora - d * DIA, 'nom': nom, 'ej': ej, 'cardio': [], 'kcal': 300}
S = lambda kg, r: {'kg': kg, 'r': r, 'ok': True}
G = {'perfil': {'sexo': 'h', 'edad': 24, 'altura': 172, 'peso': 70, 'objs': ['grasa', 'hip'], 'obj': 'grasa', 'u': 'kg', 'expMeses': 12, 'constancia': 'bastante', 'dias': '3-4', 'ahora': 'activo'},
     'ses': [ses(1, 'Pecho y tríceps', [{'id': 'Barbell_Bench_Press_-_Medium_Grip', 's': [S(50, 12), S(50, 11), S(50, 10)]}]),
             ses(3, 'Espalda', [{'id': 'Wide-Grip_Lat_Pulldown', 's': [S(45, 10), S(45, 10)]}]),
             ses(8, 'Pecho y tríceps', [{'id': 'Barbell_Bench_Press_-_Medium_Grip', 's': [S(47.5, 10), S(47.5, 9)]}])],
     'peso': [['2026-11-20', 71.5], ['2026-12-01', 70.6], ['2026-12-12', 70]], 'rut': [], 'metas': {'pasos': 8000, 'semana': 3, 'peso': 60, 'marcas': [], 'ini': {'f': '2026-11-20', 'kg': 71.5}},
     'plan': {'0': {'mus': ['pecho', 'triceps', 'hombro'], 'ej': ['Barbell_Bench_Press_-_Medium_Grip', 'Incline_Dumbbell_Press', 'Triceps_Pushdown'], 'n': 'Empuje'}, '2': {'mus': ['espalda', 'biceps'], 'ej': ['Wide-Grip_Lat_Pulldown', 'Barbell_Curl'], 'n': ''}, '4': {'mus': ['pierna', 'gluteo'], 'ej': ['Barbell_Squat'], 'n': ''}, '6': {'mus': ['pecho', 'hombro'], 'ej': ['Barbell_Bench_Press_-_Medium_Grip', 'Side_Lateral_Raise'], 'n': ''}},
     'amigos': {'alias': 'Anuar'}}
if '--vacio' in sys.argv: G = {}
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome'); pg = b.new_page(viewport={'width': 400, 'height': 860}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.add_init_script('if(!sessionStorage.getItem("ya")){sessionStorage.setItem("ya",1);localStorage.clear();localStorage.setItem("acuerdate-gym", %s);localStorage.setItem("sim-cuenta",JSON.stringify({conectada:true,correo:"x@y.z"}))}' % json.dumps(json.dumps(G)))
    pg.goto(APP.as_uri()); pg.wait_for_timeout(800)
    pg.evaluate("ir('gym')"); pg.wait_for_timeout(500)
    for paso in [x for x in extra.split('||') if x]:
        pg.evaluate(paso); pg.wait_for_timeout(700)
    pg.screenshot(path=str(Path(__file__).parent / (nom + '.png')), full_page='--alto' not in sys.argv)
    print('errores:', errs or 'ninguno')
    b.close()
