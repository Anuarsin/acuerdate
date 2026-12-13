"""Arma www/gym/comida.js (tabla de alimentos) y www/gym/iconos.js (íconos Lucide) para la app.
Alimentos: USDA FoodData Central, SR Legacy (dominio público). Valores por 100 g.
uso: python armar.py RUTA_A_FoodData_Central_sr_legacy_food_csv RUTA_A_lucide-static/package"""
import csv, re, json, sys
from pathlib import Path
from lista import L
D, LUC = Path(sys.argv[1]), Path(sys.argv[2])
WWW = Path(__file__).resolve().parents[2] / 'www'
foods = [(r['fdc_id'], r['description']) for r in csv.DictReader(open(D / 'food.csv', encoding='utf-8'))]
sel = {}
for n, rx, ic, por, g in L:
    m = sorted([f for f in foods if re.search(rx, f[1])], key=lambda f: len(f[1]))
    if not m: sys.exit('falta ' + n)
    sel[n] = m[0][0]
want = {'1008': 'k', '1003': 'p', '1005': 'c', '1004': 'g', '1079': 'f', '2000': 'a', '1093': 's'}
nut = {}
for r in csv.DictReader(open(D / 'food_nutrient.csv', encoding='utf-8')):
    if r['fdc_id'] in sel.values() and r['nutrient_id'] in want: nut.setdefault(r['fdc_id'], {})[want[r['nutrient_id']]] = float(r['amount'])
fila = lambda n, ic, por, g: [n, ic, por, g] + [round(nut[sel[n]].get(k, 0), 1) for k in 'kpcgfas']
out = [fila(n, ic, por, g) for n, rx, ic, por, g in L]
(WWW / 'gym').mkdir(exist_ok=True)
(WWW / 'gym' / 'comida.js').write_text('/* Alimentos: USDA FoodData Central, SR Legacy 2018 (dominio público). Por 100 g:\n   [nombre, ícono, porción, gramos de la porción, kcal, proteína, carbohidratos, grasa, fibra, azúcar, sodio mg] */\nconst COMIDA = '
  + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
# íconos
usados = sorted(set(x[2] for x in L) | set('''heart-pulse dumbbell trophy trending-up trending-down minus sparkles target arrow-right flame footprints scale timer calendar crown users swords share-2 pencil
 trash-2 search plus x book-open gift package lock repeat ruler coffee sun moon sunrise cookie utensils drumstick leaf droplet star arrow-left-right check chevron-right rotate-ccw sticker hand'''.split()))
ic = {}
for n in usados:
    t = (LUC / 'icons' / (n + '.svg')).read_text(encoding='utf-8')
    ic[n] = re.sub(r'\s+', ' ', re.search(r'<svg[^>]*>(.*)</svg>', t, re.S).group(1)).strip()
(WWW / 'gym' / 'iconos.js').write_text('/* Íconos Lucide (licencia ISC, Lucide Icons and Contributors) */\nconst LUCIDE = ' + json.dumps(ic, separators=(',', ':')) + ';\n', encoding='utf-8')
print(len(out), 'alimentos,', len(ic), 'íconos')
