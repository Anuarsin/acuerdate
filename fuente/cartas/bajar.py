"""Baja las imágenes de todas las cartas a www/gym/cartas/<id>.webp (440 px de ancho, webp), para que vengan DENTRO del .apk
y se vean sin internet. publicar.py no las sube (igual que las fotos de ejercicios). Si una carta no tiene su archivo,
la app usa la imagen de internet (gym-cartas.js). Las figuritas 2026 de Coca-Cola se recortan a la carta (vienen sobre fondo rojo).
uso: python bajar.py   (solo baja las que faltan; borra una .webp para volver a bajarla)"""
import io, json, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
APP = Path(__file__).resolve().parents[2]
DEST = APP / 'www' / 'gym' / 'cartas'; DEST.mkdir(exist_ok=True)
CARTAS = json.loads((APP / 'www' / 'gym' / 'cartas.js').read_text(encoding='utf-8').split('const CARTAS = ', 1)[1].rstrip().rstrip(';'))
ANCHO = 440

def bajar(u):
    for i in range(6):
        ua = 'AcuerdateApp/1.0 (uso personal)' if 'wikimedia' in u else 'Mozilla/5.0'
        r = subprocess.run(['curl', '-s', '-L', '-m', '90', '-A', ua, '-w', '%{http_code}', '-o', '-', u], capture_output=True)
        cod, datos = r.stdout[-3:].decode(), r.stdout[:-3]
        if cod == '200' and len(datos) > 500: return datos
        time.sleep(4 + i * 6 if cod == '429' else 1)
    raise Exception('HTTP ' + cod)

def una(x):
    f = DEST / (x[0] + '.webp')
    if f.exists(): return None
    fuentes = [x[2]] if 'wikimedia' in x[2] else [x[3], x[2]]   # Commons: la miniatura (el original pesa mucho y limita)
    for u in dict.fromkeys(fuentes):
        try:
            im = Image.open(io.BytesIO(bajar(u))).convert('RGB')
            if 'content-card_' in u:   # carta centrada sobre fondo rojo
                w, h = im.size; im = im.crop((int(w * .228), int(h * .02), int(w * .772), int(h * .98)))
            if im.width > ANCHO: im = im.resize((ANCHO, round(im.height * ANCHO / im.width)), Image.LANCZOS)
            im.save(f, 'WEBP', quality=78, method=6); return None
        except Exception as e: err = f'{x[0]} {x[1]}: {e} ({u})'
    return err

todas = [x for c in CARTAS for x in c['c']]
with ThreadPoolExecutor(6) as ex: malas = [m for m in ex.map(una, todas) if m]
print(len(todas), 'cartas;', len(malas), 'sin imagen'); [print(' ', m) for m in malas]
print('peso total: %.1f MB' % (sum(f.stat().st_size for f in DEST.glob('*.webp')) / 1e6))
