"""Manda una actualización a la app instalada, sin reinstalar.
uso: python fuente/publicar.py "nota de lo que cambió"
  - Copia la pantalla (html, js, css, lista de ejercicios) a nube/, sube la versión y hace git push.
    GitHub lo guarda y la app la baja al abrirse con internet.
  - Si armaste un .apk nuevo (cambios de Android) con apk.py, también lo sube y la app ofrece instalarlo con un toque.
Las fotos de ejercicios, las imágenes de las cartas y las letras vienen dentro del .apk: no se suben.
GitHub Actions (.github/workflows/apk.yml) lo corre solo en cada cambio de main, con ACU_APK_VERSION y ACU_SIN_GIT."""
import os
import json, re, shutil, subprocess, sys, zipfile
from pathlib import Path
APP = Path(__file__).resolve().parent.parent
WWW, NUBE = APP / 'www', APP / 'nube'
NUBE.mkdir(exist_ok=True)
info = NUBE / 'version.json'
v = json.loads(info.read_text(encoding='utf-8')) if info.exists() else {'web': 0, 'apk': 0}
nota = sys.argv[1] if len(sys.argv) > 1 else ''

# versión del .apk armado (la lee de su AndroidManifest)
apk_local = Path(os.environ.get('ACU_SALIDA', APP / 'Acuerdate.apk'))
if os.environ.get('ACU_APK_VERSION'):
    apk_v = int(os.environ['ACU_APK_VERSION'])
else:
    r = subprocess.run([r'C:\Users\ANUAR\android-mini\android-15\aapt2.exe', 'dump', 'badging', str(apk_local)], capture_output=True, text=True, encoding='utf-8', errors='replace')
    apk_v = int(re.search(r"versionCode='(\d+)'", r.stdout).group(1))

# pantalla: todo www menos fotos y letras (ya vienen en el apk)
for d in NUBE.iterdir():
    if d.name not in ('version.json', 'Acuerdate.apk'):
        shutil.rmtree(d) if d.is_dir() else d.unlink()
archivos = []
for f in sorted(WWW.rglob('*')):
    rel = f.relative_to(WWW).as_posix()
    if f.is_dir() or rel.startswith(('gym/img/', 'gym/cartas/', 'fonts/')) or rel == 'web-version.txt': continue
    (NUBE / rel).parent.mkdir(parents=True, exist_ok=True); shutil.copy2(f, NUBE / rel); archivos.append(rel)

web = v['web'] + 1
if apk_v > v.get('apk', 0):
    shutil.copy2(apk_local, NUBE / 'Acuerdate.apk')
    v['apk'] = apk_v
v.update({'web': web, 'nota': nota, 'archivos': archivos, 'necesitaApk': v.get('necesitaApk', 0)})
info.write_text(json.dumps(v, ensure_ascii=False, indent=1), encoding='utf-8')
print(f'pantalla versión {web}, apk {v["apk"]}, {len(archivos)} archivos')

if os.environ.get('ACU_SIN_GIT'): sys.exit(0)
g = lambda *a: subprocess.run(['git', *a], cwd=APP, capture_output=True, text=True, encoding='utf-8', errors='replace')
g('add', '-A')
FIRMA = chr(10) * 2 + 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>'
c = g('commit', '-m', (f'Versión {web}: {nota}' if nota else f'Versión {web}') + FIRMA)
p = g('push', '-q', 'origin', 'HEAD:main')
print(c.stdout.strip()[:200], p.stderr.strip()[-300:] or 'subido a GitHub: la app lo baja la próxima vez que se abra con internet')
