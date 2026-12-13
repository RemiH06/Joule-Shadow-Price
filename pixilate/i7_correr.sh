#!/usr/bin/env bash
# I7 (a) en WSL de Pixilate, con el muestreador del CPU corriendo en Windows (trabajo `cpu`).
# Uso: bash pixilate/i7_correr.sh [probar|ensayo|esperar|medir]...   (sin argumentos: esperar medir)
# `probar`: decodificar = pasada completa. `ensayo`: la medición con ventanas cortas (no sirve como dato).
# `esperar` es el de I5b: paquete < 45 W y sin pg_dump.
set -euo pipefail
cd /mnt/c/Users/Pixilate2/Desktop/Personal/iroFactory/31.FLOPs-Information-Criterion
PY="$HOME/venvs/jsp-i7/bin/python -W ignore pixilate/i7_piloto.py"
export USE_HUB_KERNELS=NO
for paso in ${@:-esperar medir}; do
  case $paso in
    probar) $PY probar ;;
    ensayo) $PY medir --rapido ;;
    esperar) bash pixilate/i5b_correr.sh esperar ;;
    medir) $PY medir ;;
    *) echo "paso desconocido: $paso"; exit 1 ;;
  esac
done
