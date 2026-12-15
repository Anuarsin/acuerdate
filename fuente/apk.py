"""Arma Acuerdate.apk sin Android Studio: aapt2 + javac + d8 + apksigner.
Herramientas en C:/Users/ANUAR/android-mini (las mismas de la app de Kitty Velvet).
En GitHub Actions (.github/workflows/apk.yml) las rutas, la llave y su clave llegan por variables ACU_*.
uso: python fuente/apk.py [versión]   → Acuerdate.apk   (cada versión nueva debe tener un número mayor)
IMPORTANTE: la firma está en fuente/acuerdate.keystore. Sin ese archivo no se puede actualizar la app instalada."""
import json, os, shutil, subprocess, sys, zipfile
from pathlib import Path
from PIL import Image

AQUI = Path(__file__).resolve().parent
APP = AQUI.parent
SDK = Path('C:/Users/ANUAR/android-mini')
BT = Path(os.environ.get('ACU_BUILD_TOOLS', SDK / 'android-15'))
JAR = Path(os.environ.get('ACU_ANDROID_JAR', SDK / 'android-35' / 'android.jar'))
JDK = Path(os.environ.get('ACU_JDK_BIN', 'C:/Program Files/Java/jdk-23/bin'))
EXE = '.exe' if os.name == 'nt' else ''
OBRA = AQUI / '_obra'
VERSION = int(sys.argv[1]) if len(sys.argv) > 1 else 1
CLAVE = os.environ.get('ACU_CLAVE') or (Path(__file__).parent / 'clave.txt').read_text().strip()   # contraseña de la llave: solo en tu PC (o secreto de GitHub), no va al repo
env = dict(os.environ, PATH=str(JDK) + os.pathsep + os.environ['PATH'], JAVA_HOME=str(JDK.parent))

def corre(*a):
    r = subprocess.run([str(x) for x in a], capture_output=True, text=True, env=env, shell=str(a[0]).endswith('.bat'), stdin=subprocess.DEVNULL)
    if r.returncode: print(r.stdout[-3000:], r.stderr[-3000:], 'código', r.returncode); sys.exit('falló: ' + str(a[0]))
    return r.stdout

shutil.rmtree(OBRA, ignore_errors=True)
shutil.copytree(APP / 'www', OBRA / 'assets' / 'www')
_vj = APP / 'nube' / 'version.json'
(OBRA / 'assets' / 'www' / 'web-version.txt').write_text(str(json.loads(_vj.read_text(encoding='utf-8'))['web'] if _vj.exists() else 0))
shutil.copytree(APP / 'android' / 'res', OBRA / 'res')

# íconos: el de la app y el blanco de las notificaciones
ico, avi = Image.open(AQUI / 'icono.png').convert('RGBA'), Image.open(AQUI / 'aviso.png').convert('RGBA')
for carpeta, n, m in [('mdpi', 48, 24), ('hdpi', 72, 36), ('xhdpi', 96, 48), ('xxhdpi', 144, 72), ('xxxhdpi', 192, 96)]:
    d = OBRA / 'res' / f'mipmap-{carpeta}'; d.mkdir(parents=True)
    ico.resize((n, n), Image.LANCZOS).save(d / 'ic_launcher.png')
    d = OBRA / 'res' / f'drawable-{carpeta}'; d.mkdir(parents=True)
    avi.resize((m, m), Image.LANCZOS).save(d / 'ic_aviso.png')

man = (APP / 'android' / 'AndroidManifest.xml').read_text(encoding='utf-8')
man = man.replace('package="com.acuerdate.app"', f'package="com.acuerdate.app" android:versionCode="{VERSION}" android:versionName="1.{VERSION - 1}"')
(OBRA / 'AndroidManifest.xml').write_text(man, encoding='utf-8')

corre(BT / f'aapt2{EXE}', 'compile', '--dir', OBRA / 'res', '-o', OBRA / 'res.zip')
gen = OBRA / 'gen'; gen.mkdir()
corre(BT / f'aapt2{EXE}', 'link', '-o', OBRA / 'base.apk', '-I', JAR, '--manifest', OBRA / 'AndroidManifest.xml', '-A', OBRA / 'assets',
      OBRA / 'res.zip', '--auto-add-overlay', '--java', gen)
clases = OBRA / 'clases'; clases.mkdir()
java = list((APP / 'android' / 'src').rglob('*.java')) + list(gen.rglob('*.java'))
corre(JDK / f'javac{EXE}', '--release', '8', '-nowarn', '-encoding', 'UTF-8', '-cp', JAR, '-d', clases, *java)
dex = OBRA / 'dex'; dex.mkdir()
corre(JDK / f'java{EXE}', '-Xmx1g', '-cp', BT / 'lib' / 'd8.jar', 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', JAR, '--output', dex, *clases.rglob('*.class'))
with zipfile.ZipFile(OBRA / 'base.apk', 'a') as z: z.write(dex / 'classes.dex', 'classes.dex')
corre(BT / f'zipalign{EXE}', '-p', '-f', '4', OBRA / 'base.apk', OBRA / 'alineado.apk')

ks = Path(os.environ.get('ACU_KEYSTORE', AQUI / 'acuerdate.keystore'))
if not ks.exists():
    corre(JDK / f'keytool{EXE}', '-genkeypair', '-keystore', ks, '-alias', 'acuerdate', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
          '-dname', 'CN=Acuerdate, O=Acuerdate, C=PA', '-storepass', CLAVE, '-keypass', CLAVE)
salida = Path(os.environ.get('ACU_SALIDA', APP / 'Acuerdate.apk'))
corre(JDK / f'java{EXE}', '-jar', BT / 'lib' / 'apksigner.jar', 'sign', '--ks', ks, '--ks-pass', 'pass:' + CLAVE, '--key-pass', 'pass:' + CLAVE, '--out', salida, OBRA / 'alineado.apk')
corre(JDK / f'java{EXE}', '-jar', BT / 'lib' / 'apksigner.jar', 'verify', salida)
shutil.rmtree(OBRA, ignore_errors=True)
print(f'listo: {salida} (versión {VERSION}, {salida.stat().st_size // 1024} KB)')
