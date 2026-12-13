"""Arma www/gym/cartas.js: las colecciones del álbum con imágenes OFICIALES enlazadas (no se copian a la app):
Pokémon (TCGdex: sets clásicos Base, Jungle, Fossil, Team Rocket, Gym y Neo), One Piece (lista de optcgapi.com, imágenes de
onepiece-cardgame.com, Bandai), Dragon Ball Super (dbs-cardgame.com, Bandai, series 1 a 4) y Naruto (Deckodex).
La colección de fútbol NO se arma aquí: se conserva la que ya está en cartas.js (la hace futbol.py).
Las cartas y su arte son de sus dueños; esto es para uso personal entre amigos. uso: python armar.py"""
import json, re, subprocess
from pathlib import Path
OUT = Path(__file__).resolve().parents[2] / 'www' / 'gym' / 'cartas.js'
get = lambda u: subprocess.run(['curl', '-s', '-m', '90', '-A', 'Mozilla/5.0', u], capture_output=True, check=True).stdout.decode('utf-8')
TOPE = {'pk': 250, 'op': 180, 'db': 150, 'na': 99}

def rarezas(cartas, score, leg):
    """reparte la rareza por posición: 4 % legendarias, 10 % épicas, 25 % raras y el resto comunes; las de `leg` siempre legendarias"""
    n = len(cartas); orden = sorted(range(n), key=lambda i: (cartas[i][1] not in leg, -score[i]))
    nl, ne, nr = max(2, round(n * .04)), round(n * .10), round(n * .25)
    for pos, i in enumerate(orden): cartas[i][4] = 4 if pos < nl else 3 if pos < nl + ne else 2 if pos < nl + ne + nr else 1

cols = []
# Pokémon: sets clásicos; una carta por Pokémon (la primera que aparece)
RP = {'Common': 1, 'Uncommon': 2, 'Rare': 3}
cartas, score, vistos = [], [], set()
for s in ['base1', 'base2', 'base3', 'base5', 'gym1', 'gym2', 'neo1', 'neo2', 'neo3', 'neo4']:
    for r, v in RP.items():
        for x in json.loads(get(f'https://api.tcgdex.net/v2/en/cards?category=Pokemon&set.id={s}&rarity=eq:{r}')):
            if x['name'] in vistos or not x.get('image'): continue
            vistos.add(x['name'])
            cartas.append(['pk-' + x['id'], x['name'], x['image'] + '/low.webp', x['image'] + '/high.webp', 1])
            score.append(v * 1000 - int(re.sub(r'\D', '', x['localId']) or 0))   # en los sets viejos las holo van primero
cartas, score = cartas[:TOPE['pk']], score[:TOPE['pk']]
rarezas(cartas, score, {'Charizard', 'Mewtwo', 'Dark Charizard', 'Lugia'})
cols.append({'id': 'pk', 'n': 'Pokémon', 's': 'Base, Jungle, Fossil, Rocket, Gym y Neo', 'c': cartas})

# One Piece: Romance Dawn, Paramount War, Pillars of Strength, Kingdoms of Intrigue
R = {'C': 1, 'UC': 2, 'R': 3, 'SR': 4, 'L': 4, 'SEC': 5, 'SP': 5}
cartas, score, vistos = [], [], set()
for s in ['OP-01', 'OP-02', 'OP-03', 'OP-04']:
    for x in json.loads(get(f'https://optcgapi.com/api/sets/{s}/')):
        nom = re.sub(r'\s*\(\d+\)$', '', x['card_name'])
        if x['card_type'] not in ('Character', 'Leader') or '_p' in x['card_image_id'] or x['card_set_id'] in vistos: continue
        clave = (nom, x['card_set_id'][:4])
        if clave in vistos: continue
        vistos.update([clave, x['card_set_id']])
        img = 'https://en.onepiece-cardgame.com/images/cardlist/card/' + x['card_set_id'] + '.png'
        cartas.append(['op' + x['card_set_id'].replace('-', ''), nom, img, img, 1]); score.append(R.get(x['rarity'], 1))
orden = sorted(range(len(cartas)), key=lambda i: -score[i])[:TOPE['op']]; orden.sort()   # se quedan las mejores, en orden de set
cartas, score = [cartas[i] for i in orden], [score[i] for i in orden]
rarezas(cartas, score, {'Monkey.D.Luffy', 'Shanks', 'Portgas.D.Ace', 'Roronoa Zoro'})
cols.append({'id': 'op', 'n': 'One Piece', 's': 'Romance Dawn a Kingdoms of Intrigue', 'c': cartas})

# Dragon Ball Super: series 1 a 4 (Galactic Battle, Union Force, Cross Worlds, Colossal Warfare)
RD = {'C': 1, 'UC': 2, 'R': 3, 'SR': 4, 'SPR': 5, 'SCR': 6}
cartas, score, vistos = [], [], set()
for cat in ['428001', '428002', '428003', '428004']:
    h = get('https://www.dbs-cardgame.com/us-en/cardlist/?search=true&category=' + cat)
    for m in re.finditer(r'<dl class="cardListCol[^"]*cardFront">\s*<dt class="cardNumber">([^<]+)</dt>\s*<dd class="cardName">([^<]+)</dd>.*?<dt>Rarity</dt>\s*<dd>[^<\[]*\[(\w+)\]', h, re.S):
        cid, nom, rar = m.group(1).strip(), m.group(2).strip(), m.group(3)
        if cid in vistos or (nom, rar) in vistos: continue
        vistos.update([cid, (nom, rar)])
        img = 'https://www.dbs-cardgame.com/images/cardlist/cardimg/' + cid + '.png'
        cartas.append(['db' + cid.replace('-', ''), nom, img, img, 1]); score.append(RD.get(rar, 1))
orden = sorted(range(len(cartas)), key=lambda i: -score[i])[:TOPE['db']]; orden.sort()
cartas, score = [cartas[i] for i in orden], [score[i] for i in orden]
rarezas(cartas, score, {'Super Saiyan Blue Son Goku', 'Super Saiyan Blue Vegeta'})
cols.append({'id': 'db', 'n': 'Dragon Ball', 's': 'Series 1 a 4', 'c': cartas})

# Naruto Card Game (Bandai): todas las que hay
R = {'C': 1, 'UC': 1, 'R': 2, 'SR': 3, 'L': 4, 'SEC': 4, 'SP': 4}
d = json.loads(get('https://raw.githubusercontent.com/deckodex/tcg-data/main/data/naruto/cards.json'))
ch = [x for x in d['cards'] if x['type'] in ('LEADER', 'CHARACTER', 'EX CHARACTER')][:TOPE['na']]
cartas = [['na' + x['cardNumber'][2:], x['name'], x['prints'][0]['imageUrl'], x['prints'][0]['imageUrl'], 1] for x in ch]
score = [R.get(x['prints'][0]['rarity'] or 'C', 1) for x in ch]
rarezas(cartas, score, {'Naruto Uzumaki', 'Sasuke Uchiha'})
cols.append({'id': 'na', 'n': 'Naruto', 's': 'Naruto Card Game', 'c': cartas})

# fútbol: se conserva la actual (la arma futbol.py)
vieja = json.loads(OUT.read_text(encoding='utf-8').split('const CARTAS = ', 1)[1].rstrip().rstrip(';'))
cols.append(next(c for c in vieja if c['id'] == 'fc'))
OUT.write_text('/* Álbum de cartas: imágenes OFICIALES enlazadas desde sus sitios públicos (no se guardan en la app). Las cartas, nombres y arte son de sus dueños\n'
  '   (The Pokémon Company, Bandai/Toei/Shueisha, Panini/FIFA). Uso personal entre amigos. [id, nombre, imagen chica, imagen grande, rareza 1-4] */\nconst CARTAS = '
  + json.dumps(cols, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
print([(c['n'], len(c['c']), [sum(1 for x in c['c'] if x[4] == r) for r in (1, 2, 3, 4)]) for c in cols], sum(len(c['c']) for c in cols))
