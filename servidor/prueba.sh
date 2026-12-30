#!/usr/bin/env bash
# TEMPORAL: actualizaciones de "Acuérdate prueba" sin GitHub Actions. Copia la pantalla (www/) de la rama dev a ~/acuerdate/prueba,
# que la API sirve en /prueba/. La app de verdad no pasa por aquí: sigue con nube/ de main.
# Cron: * * * * * bash $HOME/acuerdate/prueba.sh >> $HOME/acuerdate/prueba.log 2>&1
# Cambios de android/: armar la APK de prueba en un PC, dejarla en ~/acuerdate/prueba-apk/Acuerdate.apk con su número en ~/acuerdate/prueba-apk/version
main() {
  set -euo pipefail
  local base=~/acuerdate; local repo=$base/repo-dev sal=$base/prueba apk=$base/prueba-apk
  exec 8>"$base/.prueba.lock"; flock -n 8 || exit 0
  [ -d "$repo" ] || { git clone -q --filter=blob:none --sparse -b dev https://github.com/Anuarsin/acuerdate.git "$repo"; git -C "$repo" sparse-checkout set www; }
  mkdir -p "$sal" "$apk"
  git -C "$repo" fetch -q origin +dev:refs/remotes/origin/dev; git -C "$repo" reset -q --hard origin/dev
  local huella; huella="$(git -C "$repo" rev-parse HEAD:www) $(cat "$apk/version" 2>/dev/null || echo 10000)"
  [ "$huella" = "$(cat "$base/.prueba-huella" 2>/dev/null)" ] && exit 0
  rm -rf "$sal/nueva"; mkdir "$sal/nueva"
  python3 - "$repo/www" "$sal" "$apk" <<'P'
import json, pathlib, shutil, sys
www, sal, apk = map(pathlib.Path, sys.argv[1:])
nueva, ant = sal / 'nueva', sal / 'actual' / 'version.json'
web = json.loads(ant.read_text())['web'] + 1 if ant.exists() else 10000
arch = []
for f in sorted(www.rglob('*')):
    r = f.relative_to(www).as_posix()
    if f.is_dir() or f.is_symlink() or r.startswith(('gym/img/', 'gym/cartas/', 'fonts/')) or r == 'web-version.txt': continue   # fotos y letras vienen en la APK
    (nueva / r).parent.mkdir(parents=True, exist_ok=True); shutil.copy2(f, nueva / r); arch.append(r)
n = int((apk / 'version').read_text()) if (apk / 'version').exists() else 10000
if (apk / 'Acuerdate.apk').exists(): shutil.copy2(apk / 'Acuerdate.apk', nueva / 'Acuerdate.apk')
(nueva / 'version.json').write_text(json.dumps({'web': web, 'apk': n, 'nota': 'Versión de prueba', 'archivos': arch, 'necesitaApk': 0}, ensure_ascii=False))
print('pantalla de prueba', web, 'apk', n, len(arch), 'archivos')
P
  chmod -R a+rX "$sal/nueva"
  rm -rf "$sal/vieja"; [ ! -d "$sal/actual" ] || mv "$sal/actual" "$sal/vieja"; mv "$sal/nueva" "$sal/actual"
  echo "$huella" > "$base/.prueba-huella"
}
main "$@"
