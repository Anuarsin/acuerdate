"""Arma la base de ejercicios del gimnasio: www/gym/ejercicios.js + www/gym/img/*.webp
Fuente: free-exercise-db (github.com/yuhonas/free-exercise-db), dominio público (Unlicense), fotos reales.
uso: python fuente/gym/armar.py RUTA_A_free-exercise-db   (la carpeta con dist/exercises.json o exercises.json y exercises/)"""
import json, sys, re
from pathlib import Path
from PIL import Image

AQUI = Path(__file__).resolve().parent
APP = AQUI.parent.parent
FUENTE = Path(sys.argv[1])
SALIDA = APP / 'www' / 'gym'
IMG = SALIDA / 'img'
IMG.mkdir(parents=True, exist_ok=True)

datos = json.loads((FUENTE.parent / 'fedb.json').read_text(encoding='utf-8')) if (FUENTE.parent / 'fedb.json').exists() else json.loads((FUENTE / 'dist' / 'exercises.json').read_text(encoding='utf-8'))
nombres = dict(l.split('|', 1) for l in (AQUI / 'nombres_es.txt').read_text(encoding='utf-8').splitlines() if '|' in l)
tecnica = {}
for l in (AQUI / 'tecnica_es.txt').read_text(encoding='utf-8').splitlines():
    if '|' in l: k, v = l.split('|', 1); tecnica[k.strip()] = [x.strip() for x in v.split(' / ') if x.strip()]

MUS = {'quadriceps': 'cua', 'shoulders': 'hom', 'abdominals': 'abd', 'chest': 'pec', 'hamstrings': 'fem', 'triceps': 'tri', 'biceps': 'bic',
       'lats': 'dor', 'middle back': 'esp', 'calves': 'pan', 'lower back': 'lum', 'forearms': 'ant', 'glutes': 'glu', 'traps': 'tra',
       'adductors': 'adu', 'neck': 'cue', 'abductors': 'abu'}
EQ = {'barbell': 'barra', 'dumbbell': 'mancuerna', 'other': 'otro', 'body only': 'cuerpo', 'cable': 'polea', None: 'otro', 'machine': 'maquina',
      'kettlebells': 'pesarusa', 'bands': 'banda', 'medicine ball': 'balon', 'exercise ball': 'pelota', 'foam roll': 'rodillo', 'e-z curl bar': 'barraz'}
CAT = {'strength': 'fuerza', 'stretching': 'estira', 'plyometrics': 'plio', 'powerlifting': 'fuerza', 'olympic weightlifting': 'olimp',
       'strongman': 'strong', 'cardio': 'cardio'}
NIV = {'beginner': 1, 'intermediate': 2, 'expert': 3}

faltan = [d['name'] for d in datos if d['name'] not in nombres]
if faltan: sys.exit('faltan nombres: ' + ', '.join(faltan[:20]))
sin_uso = set(tecnica) - set(d['id'] for d in datos)
if sin_uso: print('técnica con id inexistente:', sin_uso)

lista = []
for d in datos:
    imgs = 0
    for i, rel in enumerate(d['images'][:2]):
        src = FUENTE / 'exercises' / rel
        dst = IMG / f"{d['id']}_{i}.webp"
        if src.exists():
            if not dst.exists():
                im = Image.open(src).convert('RGB'); w, h = im.size
                im = im.resize((360, round(h * 360 / w)), Image.LANCZOS)
                im.save(dst, 'WEBP', quality=52, method=6)
            imgs += 1
    lista.append({
        'id': d['id'], 'n': nombres[d['name']], 'en': d['name'],
        'm': [MUS[m] for m in d['primaryMuscles']], 's': [MUS[m] for m in d['secondaryMuscles'] if m in MUS],
        'e': EQ[d['equipment']], 'c': CAT[d['category']], 'l': NIV[d['level']], 'k': 1 if d.get('mechanic') == 'compound' else 0,
        'i': imgs, 't': tecnica.get(d['id'], []), 'x': d['instructions'],
    })

# ejercicios propios (fuente/gym/extras.json): 'f' = usa las fotos de otro ejercicio
lista += json.loads((AQUI / 'extras.json').read_text(encoding='utf-8')) if (AQUI / 'extras.json').exists() else []

(SALIDA / 'ejercicios.js').write_text('/* free-exercise-db (dominio público, Unlicense): nombres y técnica en español por Acuérdate */\nconst EJ = '
                                      + json.dumps(lista, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
tam = sum(f.stat().st_size for f in IMG.glob('*.webp'))
print(len(lista), 'ejercicios,', len(list(IMG.glob('*.webp'))), 'fotos,', tam // 1024, 'KB en fotos,', (SALIDA / 'ejercicios.js').stat().st_size // 1024, 'KB de datos')
