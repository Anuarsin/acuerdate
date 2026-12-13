"""Arma www/gym/cartas.js: las colecciones del álbum con imágenes OFICIALES enlazadas (no se copian a la app):
Pokémon (TCGdex), One Piece (lista de optcgapi.com, imágenes de onepiece-cardgame.com, Bandai), Dragon Ball Super (dbs-cardgame.com, Bandai), Naruto (Deckodex) y fútbol (figuritas Panini de Wikimedia Commons).
Las cartas y su arte son de sus dueños; esto es para uso personal entre amigos. uso: python armar.py  (y después python futbol.py, que pone la colección de fútbol de los Mundiales)"""
import json, re, subprocess
from pathlib import Path
OUT = Path(__file__).resolve().parents[2] / 'www' / 'gym' / 'cartas.js'
get = lambda u: subprocess.run(['curl', '-s', '-m', '60', '-A', 'AcuerdateApp/1.0 (uso personal)' if 'wikimedia' in u else 'Mozilla/5.0', u], capture_output=True, check=True).stdout.decode('utf-8')
R = {'C': 1, 'UC': 1, 'R': 2, 'SR': 3, 'L': 4, 'SEC': 4, 'SP': 4}
cols = []

# Pokémon: set Base (1999)
d = json.loads(get('https://api.tcgdex.net/v2/en/sets/base1'))
elegidos = [1, 2, 4, 6, 7, 8, 10, 13, 14, 15, 16, 10, 58, 44, 46, 63, 25, 24, 39, 49, 57, 60, 61, 30, 55, 52, 70]
c = {int(x['localId']): x for x in d['cards']}
vistos, cartas = set(), []
for n in elegidos:
    if n in vistos or n not in c: continue
    vistos.add(n); x = c[n]
    cartas.append(['pk' + str(n), x['name'], x['image'] + '/low.webp', x['image'] + '/high.webp', 4 if n <= 4 else 3 if n <= 16 else 2 if n <= 32 else 1])
cols.append({'id': 'pk', 'n': 'Pokémon', 's': 'Set Base 1999', 'c': cartas[:24]})

# One Piece: Romance Dawn (OP-01)
d = json.loads(get('https://optcgapi.com/api/sets/OP-01/'))
vistos, cartas = set(), []
pri = {'Monkey.D.Luffy': 0, 'Roronoa Zoro': 0, 'Nami': 0, 'Sanji': 0, 'Usopp': 0, 'Tony Tony.Chopper': 0, 'Nico Robin': 0, 'Franky': 0, 'Brook': 0, 'Jinbe': 0, 'Trafalgar Law': 0, 'Shanks': 0, 'Kaido': 0, 'Yamato': 0, 'Eustass"Captain"Kid': 0, 'Killer': 0, 'Kouzuki Oden': 0, 'Charlotte Linlin': 0, 'Donquixote Doflamingo': 0, 'Crocodile': 0, 'Boa Hancock': 0, 'Perona': 0, 'Kin\'emon': 0, 'Koby': 0, 'Dracule Mihawk': 0}
d.sort(key=lambda x: (x['card_name'] not in pri, -R.get(x['rarity'], 1)))
for x in d:
    x['card_name'] = re.sub(r'\s*\(\d+\)$', '', x['card_name'])
    if x['card_name'] in vistos or x['card_type'] not in ('Character', 'Leader') or '_p' in x['card_image_id']: continue
    vistos.add(x['card_name'])
    img = 'https://en.onepiece-cardgame.com/images/cardlist/card/' + x['card_set_id'] + '.png'
    cartas.append(['op' + x['card_set_id'][5:], x['card_name'], img, img, R.get(x['rarity'], 1)])
cols.append({'id': 'op', 'n': 'One Piece', 's': 'Romance Dawn', 'c': cartas[:24]})

# Dragon Ball Super: Galactic Battle (BT1)
h = get('https://www.dbs-cardgame.com/us-en/cardlist/?search=true&category=428001')
vistos, cartas = set(), []
for m in re.finditer(r'<dd class="cardName">([^<]+)</dd>.*?cardimg/(BT1-\d+)\.png', h, re.S):
    nom, cid = m.group(1).strip(), m.group(2)
    if cid in vistos or nom in vistos or "'s " in nom: continue
    vistos.add(cid); vistos.add(nom)
    if any(k in nom for k in ('Goku', 'Vegeta', 'Gohan', 'Frieza', 'Beerus', 'Whis', 'Trunks', 'Piccolo', 'Hit', 'Champa', 'Cell', 'Broly', 'Zamasu', 'Black', 'Krillin', 'Android', 'Majin', 'Buu', 'Goten', 'Cabba', 'Vados', 'Bulma', 'Caulifla')):
        cartas.append(['db' + cid[4:], nom, 'https://www.dbs-cardgame.com/images/cardlist/cardimg/' + cid + '.png', 'https://www.dbs-cardgame.com/images/cardlist/cardimg/' + cid + '.png', 1])
cartas = cartas[:24]
for i, x in enumerate(cartas):
    x[4] = 4 if any(k in x[1] for k in ('Super Saiyan', 'God', 'Ultra')) else 3 if any(k in x[1] for k in ('Goku', 'Vegeta', 'Beerus', 'Frieza')) else 2 if i % 3 == 0 else 1
cols.append({'id': 'db', 'n': 'Dragon Ball', 's': 'Galactic Battle', 'c': cartas})

# Naruto Card Game (Bandai)
d = json.loads(get('https://raw.githubusercontent.com/deckodex/tcg-data/main/data/naruto/cards.json'))
cartas = [['na' + x['cardNumber'][2:], x['name'], x['prints'][0]['imageUrl'], x['prints'][0]['imageUrl'], R.get(x['prints'][0]['rarity'] or 'C', 1)]
          for x in d['cards'] if x['type'] in ('LEADER', 'CHARACTER', 'EX CHARACTER')]
cols.append({'id': 'na', 'n': 'Naruto', 's': 'Naruto Card Game', 'c': cartas[:24]})

# Fútbol: figuritas PANINI originales (Mundial México 70, Alemania 74 y clubes), desde Wikimedia Commons.
# panini_cats.json = archivos de Category:Panini association football cards y subcategorías (se arma con la API de Commons).
import time, urllib.parse
cats = json.load(open(Path(__file__).with_name('panini_cats.json'), encoding='utf-8'))
def nombre(t):
    t = re.sub(r'\.(jpe?g|png|webp)$', '', t[5:], flags=re.I)
    t = re.sub(r"\s*\((cropped|Panini|\d{4}[^)]*)\)|,? 'Mexico 70.*|\s*(México|Mexico) 70.*|\s*Panini.*|\s*c?19\d\d.*|\s*Card.*", '', t)
    return t.strip(' ,')
def club(t):   # "1970–71 Milan AC - Gianni Rivera" / "Pietro Anastasi - Juventus FC 1970-71" / "Inter Milan 1971-1972 Sandro Mazzola"
    b = re.sub(r'\.(jpe?g|png)$', '', t[5:], flags=re.I); b = re.sub(r'\s*\(cropped\)', '', b)
    m = re.match(r'^[\d–-]+ (.+?) - (.+)$', b) or re.match(r'^(.+?) [\d–-]{4,} (.+)$', b)
    if m: return m.group(2).strip(), m.group(1).strip()
    m = re.match(r'^(.+?) - (.+?) [\d–-]+$', b) or re.match(r'^(.+?) \((.+?) [\d–-]+\)$', b)
    if m: return m.group(1).strip(), m.group(2).strip()
    return None
ESTRELLAS = ['Pelé', 'Beckenbauer', 'Cruyff', 'Bobby Charlton', 'Gerd Müller', 'Jairzinho', 'Gordon Banks', 'Rivellino', 'Tostão', 'Carlos Alberto', 'Facchetti', 'Rivera', 'Riva',
  'Uwe Seeler', 'Gérson', 'Cubillas', 'Mazzola', 'Dino Zoff', 'Sepp Maier', 'Geoff Hurst', 'Overath', 'Mazurkiewicz', 'Van Himst', 'Chumpitaz', 'Clodoaldo', 'Everaldo', 'Brito',
  'Piazza', 'Paulo C', 'Edu', 'Martin Peters', 'Alan Ball', 'Jack Charlton', 'Vogts', 'Schnellinger', 'Albertosi', 'Burgnich', 'Domenghini', 'De Sisti', 'Shesternyov', 'Byshovets',
  'Asparuhov', 'Dobrin', 'Lucescu', 'Ivo Viktor', 'Kindvall', 'Hellström', 'Ahmed Faras', 'Enrique Borja', 'Cubilla', 'Pedro Virgilio Rocha', 'Ancheta', 'Spiegler', 'Hristo Bonev',
  'Leão', 'Pedro Pablo León', 'Colin Bell', 'Bonetti', 'Haller', 'Van Moer', 'Anastasi', 'Juliano', 'Kuna', 'Fragoso', 'Alan Mullery', 'Labone', 'Höttges', 'Nordqvist', 'Dinu']
CLUBES = ['Altafini', 'Gianni Rivera', 'Bettega', 'Causio', 'Boninsegna', 'Di Bartolomei', 'Hamrin', 'Bulgarelli', 'Paolo Pulici', 'Furino', 'Sandro Mazzola', 'Anastasi',
  'Albertosi', 'Antonio Juliano', 'Burgnich', 'Bordon', 'Zaccarelli', "D'Amico", 'Pecci', 'Picchi', 'Giacomo Losi', 'Superchi', 'Cuccureddu', 'Felice Pulici']
def busca(lista, claves, n, usados, fn):
    r = []
    for k in claves:
        for t in lista:
            if k in t and t not in usados and '(cropped)' not in t:
                v = fn(t)
                if v and v[0] not in {x[1] for x in r} and v[0] not in usados: r.append((t, v[0], v[1])); usados.add(t); usados.add(v[0]); break
        if len(r) >= n: break
    return r
usados = set()
mx = cats['Category:1970 FIFA World Cup stickers']
prefer = sorted(mx, key=lambda t: ('México 70' not in t and 'Mexico 70' not in t, t))   # mejor la figurita del álbum
wc = busca(prefer, ESTRELLAS, 66, usados, lambda t: (nombre(t), 'Mundial México 70'))
d74 = [t for t in cats['Category:1974 FIFA World Cup stickers'] if '(cropped)' not in t and nombre(t) not in usados][:6]
wc += [(t, nombre(t), 'Mundial Alemania 74') for t in d74]; usados.update(d74)
cl = busca(cats['Category:Panini association football cards'], CLUBES, 100 - len(wc), usados, club)
if len(wc) + len(cl) < 100:   # completa con más del Mundial 70
    for t in prefer:
        if len(wc) + len(cl) >= 100: break
        n = nombre(t)
        if t not in usados and n not in usados and '(cropped)' not in t: wc.append((t, n, 'Mundial México 70')); usados.update([t, n])
todas = wc + cl
info = {}
for k in range(0, len(todas), 40):
    ts = '|'.join(x[0] for x in todas[k:k + 40])
    for intento in range(5):
        try:
            r = json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'titles': ts, 'prop': 'imageinfo', 'iiprop': 'url', 'iiurlwidth': 320, 'format': 'json'}))); break
        except Exception: time.sleep(10)
    norm = {x['to']: x['from'] for x in r['query'].get('normalized', [])}
    for pg in r['query']['pages'].values():
        if 'imageinfo' in pg: info[norm.get(pg['title'], pg['title'])] = pg['imageinfo'][0]
    time.sleep(2)
cartas = []
for n, (t, nom, eq) in enumerate(todas):
    ii = info.get(t)
    if not ii: continue
    nom = {'Cruyff panini card': 'Johan Cruyff'}.get(nom, nom)
    chica = ii['thumburl'].split('?')[0]
    cartas.append(['fc' + str(n + 1), nom + ' · ' + eq, chica, ii['url'].split('?')[0], 4 if n < 6 else 3 if n < 18 else 2 if n < 42 else 1])
cruyff = next(x for x in cartas if x[1].startswith('Johan Cruyff')); cruyff[4] = 4
next(x for x in cartas if x[1].startswith('Gordon Banks'))[4] = 3
cols.append({'id': 'fc', 'n': 'Fútbol Panini', 's': 'Mundiales y clubes', 'c': cartas})

# rareza pareja en todas: 2 legendarias, 4 épicas, 6 raras y el resto comunes (según la rareza original)
for col in cols:
    if col['id'] == 'fc': continue   # Panini ya viene ordenada por fama: 6 legendarias, 12 épicas, 24 raras
    orden = sorted(range(len(col['c'])), key=lambda i: -col['c'][i][4])
    for pos, i in enumerate(orden): col['c'][i][4] = 4 if pos < 2 else 3 if pos < 6 else 2 if pos < 12 else 1
# las legendarias son las más buscadas
LEG = {'pk': ['Charizard', 'Mewtwo'], 'op': ['Monkey.D.Luffy', 'Shanks'], 'db': ['Super Saiyan Blue Son Goku', 'Super Saiyan Blue Vegeta'], 'na': ['Naruto Uzumaki', 'Sasuke Uchiha'], 'fc': []}
for col in cols:
    if not LEG[col['id']]: continue
    for x in col['c']:
        if x[4] == 4: x[4] = 3
    for n in LEG[col['id']]:
        x = next(x for x in col['c'] if x[1] == n); x[4] = 4
OUT.write_text('/* Álbum de cartas: imágenes OFICIALES enlazadas desde sus sitios públicos (no se guardan en la app). Las cartas, nombres y arte son de sus dueños\n'
  '   (The Pokémon Company, Bandai/Toei/Shueisha; figuritas Panini vía Wikimedia Commons). Uso personal entre amigos. [id, nombre, imagen chica, imagen grande, rareza 1-4] */\nconst CARTAS = '
  + json.dumps(cols, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
print([(c['n'], len(c['c']), sum(1 for x in c['c'] if x[4] == 4)) for c in cols])
