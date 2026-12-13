"""Colección de fútbol del álbum: leyendas (figuritas Panini México 70 / Alemania 74 de Wikimedia Commons) + cartas Panini
de los Mundiales Brasil 2014, Qatar 2022 y 2026. Imágenes oficiales ENLAZADAS (no se copian a la app):
- 2014 y 2022: cartas Panini Prizm y figuritas Panini publicadas en cardboardconnection.com
- 2026: figuritas Panini oficiales de la promoción de Coca-Cola (coca-cola.com) y Panini Prizm 2026 (cardboardconnection.com)
Correr DESPUÉS de armar.py (reemplaza la colección 'fc' en www/gym/cartas.js). uso: python futbol.py"""
import json, re, urllib.parse
from pathlib import Path
AQUI = Path(__file__).resolve().parent
OUT = AQUI.parents[1] / 'www' / 'gym' / 'cartas.js'
txt = OUT.read_text(encoding='utf-8')
cab, datos = txt.split('const CARTAS = ', 1)
cols = json.loads(datos.rstrip().rstrip(';'))

# leyendas: las legendarias y épicas de la colección Panini anterior (se guardan la primera vez)
LEY = AQUI / 'leyendas.json'
if not LEY.exists():
    vieja = next(c for c in cols if c['id'] == 'fc')
    LEY.write_text(json.dumps([x for x in vieja['c'] if x[4] >= 3], ensure_ascii=False, indent=0), encoding='utf-8')
leyendas = json.loads(LEY.read_text(encoding='utf-8'))

S3 = 'https://cconnect.s3.amazonaws.com/wp-content/uploads/'
CC26 = 'https://www.cardboardconnection.com/wp-content/uploads/2026/06/'
COKE = 'https://www.coca-cola.com/content/dam/onexp/global/central/offerings/fifa-world-cup-2026/panini-players/content-card_'
q = lambda u: urllib.parse.quote(u, safe=':/')
P14, P22 = S3 + '2014/05/2014-Panini-Prizm-World-Cup-', S3 + '2022/'
# [nombre, edición, imagen chica, imagen grande (None = la misma), rareza]
nuevas = [
    # leyendas en Panini Prizm (Brasil 2014)
    ['Pelé', 'Leyendas · Prizm 2014', P14 + 'Autographs-Pele.jpg', 3],
    ['Roberto Baggio', 'Leyendas · Prizm 2014', P14 + 'Autographs-Roberto-Baggio.jpg', 3],
    ['Marco van Basten', 'Leyendas · Prizm 2014', P14 + 'Autographs-Marco-Van-Basten.jpg', 3],
    ['Ruud Gullit', 'Leyendas · Prizm 2014', P14 + 'Autographs-Auud-Gullit.jpg', 3],
    ['Jürgen Klinsmann', 'Leyendas · Prizm 2014', P14 + 'Autographs-Jurgen-Klinsmann.jpg', 2],
    # Mundial Brasil 2014
    ['Lionel Messi', 'Mundial Brasil 2014 · Firma', P14 + 'Autographs-Lionel-Messi.jpg', 4],
    ['Cristiano Ronaldo', 'Mundial Brasil 2014 · Firma', P14 + 'Autographs-Cristiano-Ronaldo.jpg', 4],
    ['Cristiano Ronaldo vs. Messi', 'Mundial Brasil 2014 · Matchups', None, 3],
    ['Lionel Messi', 'Mundial Brasil 2014 · Gold Prizm', None, 3],
    ['Neymar Jr', 'Mundial Brasil 2014 · Firma', P14 + 'Autographs-Neymar-Jr.jpg', 3],
    ['Cristiano Ronaldo', 'Mundial Brasil 2014 · Gold Power', P14 + 'Gold-Power-5-Ronaldo.jpg', 3],
    ['Neymar Jr', 'Mundial Brasil 2014 · Figurita 48', None, 2],
    ['Neymar Jr', 'Mundial Brasil 2014 · Gold Power', None, 2],
    ['James Rodríguez', 'Mundial Brasil 2014', P14 + 'Autographs-James-Rodriguez.jpg', 2],
    ['Luis Suárez', 'Mundial Brasil 2014', P14 + 'Autographs-Luis-Suarez.jpg', 2],
    ['Arjen Robben', 'Mundial Brasil 2014', P14 + 'Autographs-Arjen-Robben.jpg', 2],
    ['Andrea Pirlo', 'Mundial Brasil 2014', P14 + 'Autographs-Andrea-Pirlo.jpg', 2],
    ['Gianluigi Buffon', 'Mundial Brasil 2014', P14 + 'Autographs-Gianluigi-Buffon.jpg', 2],
    ['Steven Gerrard', 'Mundial Brasil 2014', P14 + 'Autographs-Steven-Gerrard.jpg', 2],
    ['Robin van Persie', 'Mundial Brasil 2014', P14 + 'Autographs-Robin-van-Persie.jpg', 2],
    # Mundial Qatar 2022
    ['Lionel Messi', 'Mundial Qatar 2022 · Firma', None, 4],
    ['Kylian Mbappé', 'Mundial Qatar 2022 · Figurita', None, 3],
    ['Vinícius Jr', 'Mundial Qatar 2022 · Firma', None, 3],
    ['Kylian Mbappé', 'Mundial Qatar 2022 · Green Ice', None, 2],
    ['Luka Modrić', 'Mundial Qatar 2022 · Color Wheel', None, 2],
    ['Pedri', 'Mundial Qatar 2022 · Silver Prizm', None, 2],
    ['Heung-Min Son', 'Mundial Qatar 2022', None, 1],
    ['Cody Gakpo', 'Mundial Qatar 2022 · Novato', None, 1],
    ['Jurriën Timber', 'Mundial Qatar 2022 · Novato', None, 1],
    ['Matt Turner', 'Mundial Qatar 2022 · Figurita', None, 1],
    # Mundial 2026
    ['Pelé', 'Mundial 2026 · Signature Moments', CC26 + '9_signaturemoments_pele_copy', 4],
    ['Lamine Yamal', 'Mundial 2026 · Figurita', COKE + 'lamine-yamal.png', 3],
    ['Harry Kane', 'Mundial 2026 · Figurita', COKE + 'harry-kane.png', 3],
    ['Erling Haaland', 'Mundial 2026 · Prizm', CC26 + '2_base_e.haaland_copy', 3],
    ['Federico Valverde', 'Mundial 2026 · Figurita', COKE + 'federico-valverde.png', 2],
    ['Joshua Kimmich', 'Mundial 2026 · Figurita', COKE + 'joshua-kimmich.png', 2],
    ['Virgil van Dijk', 'Mundial 2026 · Figurita', COKE + 'virgil-van-dijk.png', 2],
    ['Lautaro Martínez', 'Mundial 2026 · Figurita', COKE + 'lautaro-martinez.png', 2],
    ['Thibaut Courtois', 'Mundial 2026 · Phenomenon', CC26 + '4_phenomenon_t.courtois_copy', 2],
    ['Christian Pulisic', 'Mundial 2026 · Firma', CC26 + '7_2012prizmthrowbacksigs_c.pulisic_copy', 2],
    ['Eduardo Camavinga', 'Mundial 2026 · Figurita', COKE + 'eduardo-camavinga.png', 1],
    ['Joško Gvardiol', 'Mundial 2026 · Figurita', COKE + 'josko-gvardiol.png', 1],
    ['Alphonso Davies', 'Mundial 2026 · Figurita', COKE + 'alphonso-davies.png', 1],
    ['Edson Álvarez', 'Mundial 2026 · Figurita', COKE + 'edson-alvarez.png', 1],
    ['Jefferson Lerma', 'Mundial 2026 · Figurita', COKE + 'efferson-lerma.png', 1],
    ['Enner Valencia', 'Mundial 2026 · Figurita', COKE + 'enner-valencia.png', 1],
    ['Jordan Ayew', 'Mundial 2026 · Figurita', COKE + 'jordan-ayew.png', 1],
    ['Weston McKennie', 'Mundial 2026 · Figurita', COKE + 'weston-mckennie.png', 1],
    ['Raúl Jiménez', 'Mundial 2026 · Prizm', CC26 + '1_base_r.jimenez_copy_1', 1],
    ['Heung-Min Son', 'Mundial 2026 · Prizm', CC26 + '3_base_s.heung-min_copy', 1],
]
# imágenes que no siguen un patrón simple
EXTRA = {
    ('Pelé y Cristiano Ronaldo', 'Leyendas · Prizm 2014'): S3 + '2014/06/2014-Panini-Prizm-World-Cup-Dual-Autographs-Pelé-Cristiano-Ronaldo-CS-PC-.jpg',
    ('Cristiano Ronaldo vs. Messi', 'Mundial Brasil 2014 · Matchups'): S3 + '2014/07/2014-Panini-Prizm-World-Cup-Matchups-Cristiano-Ronaldo-Lionel-Messi-Green-Crystal-Prizm.jpg',
    ('Lionel Messi', 'Mundial Brasil 2014 · Gold Prizm'): S3 + '2014/07/2014-Panini-Prizm-World-Cup-Base-Lionel-Messi-Gold-Prizm.jpg',
    ('Neymar Jr', 'Mundial Brasil 2014 · El Samba'): S3 + '2014/07/2014-Panini-Prizm-World-Cup-El-Samba-Neymar.jpg',
    ('Lionel Messi', 'Mundial Brasil 2014 · Net Finders'): S3 + '2014/07/2014-Panini-Prizm-World-Cup-Net-Finders-Lionel-Messi-Gold-Prizm.jpg',
    ('Neymar Jr', 'Mundial Brasil 2014 · Figurita 48'): S3 + '2014/07/2014-Panini-World-Cup-Stickers-Neymar-48-.jpg',
    ('Neymar Jr', 'Mundial Brasil 2014 · Gold Power'): S3 + '2014/07/2014-Panini-Prizm-World-Cup-Neymar-Gold-Power.jpg',
    ('Lionel Messi', 'Mundial Qatar 2022 · Firma'): P22 + '12/2022-Panini-Prizm-World-Cup-Signatures-Lionel-Messi-S-LEO-Autograph.jpg',
    ('Kylian Mbappé', 'Mundial Qatar 2022 · Figurita'): P22 + '08/2022-Panini-World-Cup-Sticker-Cards-Qatar-Base-Kylian-Mbappe.jpg',
    ('Vinícius Jr', 'Mundial Qatar 2022 · Firma'): P22 + '09/2022-Panini-Prizm-World-Cup-Qatar-Cards-Signatures-Vinicius-Jr-Vini-Jr-autograph-new.jpg',
    ('Kylian Mbappé', 'Mundial Qatar 2022 · Green Ice'): P22 + '12/2022-Panini-Prizm-FIFA-World-Cup-Green-Ice-Packs-Base-Kylian-Mbappe.jpg',
    ('Luka Modrić', 'Mundial Qatar 2022 · Color Wheel'): P22 + '09/2022-Panini-Prizm-World-Cup-Qatar-Cards-Color-Wheel-Luka-Modric-new.jpg',
    ('Lautaro Martínez', 'Mundial Qatar 2022 · Landmarks'): P22 + '09/2022-Panini-Prizm-World-Cup-Qatar-Cards-National-Landmarks-Lautaro-Martínez-new.jpg',
    ('Pedri', 'Mundial Qatar 2022 · Silver Prizm'): P22 + '09/2022-Panini-Prizm-World-Cup-Qatar-Cards-Base-Silver-Prizms-Pedri-new.jpg',
    ('Pulisic y Pepi', 'Mundial Qatar 2022 · Firmas'): P22 + '09/2022-Panini-Prizm-World-Cup-Qatar-Cards-Dual-Signatures-Ricardo-Pepi-Christian-Pulisic-auto-new.jpg',
    ('Heung-Min Son', 'Mundial Qatar 2022'): P22 + '09/2022-Panini-Prizm-World-Cup-Qatar-Cards-Base-Maroon-Prizms-Heung-Min-Son-new.jpg',
    ('Cody Gakpo', 'Mundial Qatar 2022 · Novato'): P22 + '09/2022-Panini-Prizm-World-Cup-Qatar-Cards-Base-Rookie-Cody-Gakpo-RC-new.jpg',
    ('Charles De Ketelaere', 'Mundial Qatar 2022 · New Era'): P22 + '09/2022-Panini-Prizm-World-Cup-Qatar-Cards-New-Era-Charles-De-Ketelaere-new.jpg',
    ('Jurriën Timber', 'Mundial Qatar 2022 · Novato'): P22 + '12/2022-Panini-Prizm-FIFA-World-Cup-White-Sparkle-Packs-Base-Jurrien-Timber-RC.jpg',
    ('Matt Turner', 'Mundial Qatar 2022 · Figurita'): P22 + '08/2022-Panini-World-Cup-Sticker-Cards-Qatar-Base-Blue-Matt-Turner.jpg',
}
# la ruta real de cada imagen de cardboardconnection sale de la lista que se bajó (urls.json, junto a este archivo)
REALES = json.loads((AQUI / 'urls.json').read_text(encoding='utf-8')) if (AQUI / 'urls.json').exists() else []
def real(u):
    nom = u.rsplit('/', 1)[1]
    return next((r for r in REALES if r.rsplit('/', 1)[1] == nom), u)
cartas = []
for x in leyendas:
    cartas.append(['wc' + str(len(cartas) + 1), x[1].replace('· Mundial', '· Leyenda · Mundial'), x[2], x[3], x[4]])
for nom, ed, img, r in nuevas:
    img = EXTRA.get((nom, ed)) or img
    if img.startswith(CC26): chica, grande = img + '-214x300.jpg', img + '.jpg'
    else: img = real(img); chica = grande = img
    cartas.append(['wc' + str(len(cartas) + 1), nom + ' · ' + ed, q(chica), q(grande), r])
fc = {'id': 'fc', 'n': 'Fútbol Mundiales', 's': 'Leyendas, 2014, 2022 y 2026', 'c': cartas}
cols = [fc if c['id'] == 'fc' else c for c in cols]
OUT.write_text(cab.replace('figuritas Panini vía Wikimedia Commons', 'Panini: leyendas vía Wikimedia Commons; 2014/2022 vía cardboardconnection.com; 2026 vía coca-cola.com y cardboardconnection.com')
               + 'const CARTAS = ' + json.dumps(cols, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
print(len(cartas), {r: sum(1 for x in cartas if x[4] == r) for r in (1, 2, 3, 4)})
