#!/usr/bin/env bash
# Despliegue automático en el VPS: baja main de GitHub y, si cambió servidor/, reconstruye la API.
# Lo corre cron cada 2 min (una copia en ~/acuerdate, que se pone al día sola):
#   */2 * * * * bash $HOME/acuerdate/desplegar.sh >> $HOME/acuerdate/despliegue.log 2>&1
# Carpeta en el servidor:
#   ~/acuerdate/repo   copia de GitHub (solo servidor/)
#   ~/acuerdate/.env   claves (DB_CLAVE, ACU_SECRETO, DATOS=~/acuerdate/datos), nunca a git
#   ~/acuerdate/datos  base de datos
# Instalar la primera vez:
#   git clone --filter=blob:none --sparse https://github.com/Anuarsin/acuerdate.git ~/acuerdate/repo
#   git -C ~/acuerdate/repo sparse-checkout set servidor
#   cp ~/acuerdate/repo/servidor/desplegar.sh ~/acuerdate/ && bash ~/acuerdate/desplegar.sh --forzar
main() {
  set -euo pipefail
  local base=~/acuerdate repo=~/acuerdate/repo
  exec 9>"$base/.despliegue.lock"; flock -n 9 || exit 0
  git -C "$repo" fetch -q origin main
  local antes ahora; antes=$(git -C "$repo" rev-parse HEAD); ahora=$(git -C "$repo" rev-parse origin/main)
  [ "$antes" = "$ahora" ] && [ "${1:-}" != "--forzar" ] && exit 0
  git -C "$repo" reset -q --hard origin/main
  if [ "${1:-}" != "--forzar" ] && git -C "$repo" diff --quiet "$antes" "$ahora" -- servidor; then exit 0; fi
  echo "$(date -Is) desplegando ${ahora:0:7}"
  docker compose -p acuerdate -f "$repo/servidor/docker-compose.yml" --env-file "$base/.env" up -d --build --remove-orphans
  docker image prune -f >/dev/null
  cp "$repo/servidor/desplegar.sh" "$base/desplegar.sh"
  echo "$(date -Is) listo"
}
main "$@"
