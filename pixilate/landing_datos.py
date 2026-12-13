"""
Datos de la landing (docs/index.html) desde los CSV de I6:

    python pixilate/landing_datos.py

Escribe `docs/landing/corridas.json`: las 25 corridas con su r̂, su E_train (GPU + paquete del CPU) y su
e_inf por token en tres regímenes, de la sesión que midió las 13 arquitecturas. Nada se calcula a mano en la
página: si cambian los CSV, se vuelve a correr esto.
"""

from __future__ import annotations

import json
from pathlib import Path

from i6_resumen import I6, corridas, inferencia

REGIMENES = ("gen32x64", "gen960x64", "gen32x1")
SALIDA = Path(__file__).resolve().parent.parent / "docs" / "landing" / "corridas.json"


def main() -> None:
    inf = inferencia(I6, -1)
    inf = inf[inf.regimen.isin(REGIMENES)].assign(
        j=lambda t: t.total / t.tokens, gpu_j=lambda t: t.gpu / t.tokens
    ).set_index(["capas", "d", "kv", "regimen"])
    filas = []
    for c in corridas(I6).itertuples():
        usos = {g: inf.loc[(c.capas, c.d, c.kv, g)] for g in REGIMENES}
        filas.append({
            "id": c.corrida, "capas": c.capas, "d": c.d, "cabezas": c.cabezas, "kv": c.kv, "mlp": c.intermedio,
            "tokens": c.tokens, "n": c.n_total, "r": round(c.r_val, 5), "e": round(c.e_total, 1),
            "e_gpu": round(c.e_gpu, 1),
            "inf": {g: float(f"{u.j:.5g}") for g, u in usos.items()},
            "inf_gpu": {g: float(f"{u.gpu_j:.5g}") for g, u in usos.items()},
        })
    SALIDA.write_text(json.dumps(filas, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(filas)} corridas en {SALIDA}")


if __name__ == "__main__":
    main()
