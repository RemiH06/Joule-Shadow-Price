"""
Tabla 5.1 del artículo: JSP contra otras reglas de selección, con los mismos candidatos (búsquedas de EO).

    python articulo/tabla.py            # la imprime y la escribe en docs/articulo.md y docs/article.md, entre sus marcas

Todo va en nats de entropía cruzada por ejemplo: los CSV de EO guardan deviance, que es el doble.
N_inf = 0. Cada regla elige con los datos de validación; las columnas de prueba salen de los modelos que EO
reentrenó y evaluó una vez, y quedan en "sin medir" si la regla eligió otro.

Qué se decidió al implementar cada rival:
- AIC y BIC solo se aplican a las logísticas. Piden la deviance de entrenamiento y los grados de libertad; en la
  logística con penalización L1 son los coeficientes distintos de cero, y en una red no hay un valor aceptado.
- Ignatov (2026, arXiv:2611.23324): minimiza ln ε + λ ln C con ε = 1 − accuracy y λ = α/2, donde α sale de ajustar
  ε = ε∞ + c·C^−α a la frontera. No usa presupuesto. Es la regla de su ecuación, no su paquete nn-rank, que además
  cambia de receta cuando el ajuste no pasa una prueba F.
- JSP con empate: regla de un error estándar de I4 con el μ del LP, restringida a lo que cabe en B.
"""

from __future__ import annotations

import contextlib
import io
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import least_squares

RAIZ = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(RAIZ), str(RAIZ / "pixilate")]
from i4_resumen import PRESUPUESTO, cv_energia, matriz  # noqa: E402
from jsp import Candidate, cheapest_tied, jsp_ties, shadow_price  # noqa: E402
from tutorial import datos  # noqa: E402

N_TRAIN = {"smoking": 38_984, "imdb": 20_000}      # 70 % de 55,692 y 80 % de los 25,000 de IMDb
MARCAS = ("<!-- tabla-reglas: la escribe articulo/tabla.py -->", "<!-- fin tabla-reglas -->")


def frontera_error(d: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
    """Candidatos que mejoran el error de todo lo más barato: (C, 1 − accuracy)."""
    o = d.sort_values(["e_train", "accuracy"], ascending=[True, False])
    eps = 1 - o.accuracy.to_numpy()
    deja = eps < np.r_[np.inf, np.minimum.accumulate(eps)[:-1]]
    return o.e_train.to_numpy()[deja], eps[deja]


def precio_ignatov(d: pd.DataFrame) -> float:
    """λ = α/2, con ε = ε∞ + c·C^−α ajustada en ln ε sobre la frontera."""
    t, eps = frontera_error(d)
    piso = eps.min() * (1 - 1e-9)
    mejor = min(
        (least_squares(lambda p: np.log(np.maximum(p[0] + p[1] * t ** -p[2], 1e-300)) - np.log(eps),
                       [piso * f, eps.max() * t[0] ** a, a], bounds=([1e-12, 1e-12, 1e-6], [piso, 1e12, 8.0]))
         for a in (0.3, 0.7, 1.5, 3.0) for f in (0.1, 0.5, 0.9)),
        key=lambda r: r.cost,
    )
    return float(mejor.x[2]) / 2


def reglas(dataset: str) -> tuple[pd.DataFrame, dict]:
    """Una fila por regla con lo que eligió, y el resumen del LP."""
    B, n = PRESUPUESTO[dataset], N_TRAIN[dataset]
    with contextlib.redirect_stdout(io.StringIO()):
        dev, _ = matriz(dataset)
    d = datos.cargar_eo(dataset).assign(r=lambda t: t.riesgo / 2).set_index("nombre", drop=False)
    assert dev.shape[1] == len(d)

    log = d[d.familia == "logistica"]
    caben = d[d.e_train <= B]
    lam = precio_ignatov(d)
    sp = shadow_price([Candidate(t.nombre, t.r, t.e_train) for t in d.itertuples()], B)

    # Empates con el error pareado de I4 (deviances del reentreno, a la mitad) entre los que caben en B.
    cv = cv_energia(dataset)
    cv = cv.reindex(d.index).fillna(cv.median()).to_numpy()
    cabe = (d.e_train <= B).to_numpy()
    empates = jsp_ties(dev[:, cabe] / 2, d.e_train[cabe], sp.mu, list(d.index[cabe]), cost_se=(d.e_train * cv)[cabe])

    elige = {
        "Menor riesgo": d.r.idxmin(),
        "Mejor accuracy": d.accuracy.idxmax(),
        "AIC (solo logísticas)": log.riesgo_aic.idxmin(),
        "BIC (solo logísticas)": (log.riesgo_aic + log.df * (math.log(n) - 2) / n).idxmin(),
        "Accuracy / log₁₀ C, en J": (d.accuracy / np.log10(d.e_train)).idxmax(),
        "Accuracy / log₁₀ C, en mJ": (d.accuracy / np.log10(1e3 * d.e_train)).idxmax(),
        "Precio minimax de Ignatov": (np.log(1 - d.accuracy) + lam * np.log(d.e_train)).idxmin(),
        "Menor riesgo que cabe en B": caben.r.idxmin(),
        "JSP, con regla de empate": cheapest_tied(empates).name,
    }
    prueba = datos.cargar_prueba(dataset).set_index("nombre")
    t = d.loc[list(elige.values()), ["nombre", "r", "e_train", "accuracy"]].reset_index(drop=True)
    t.insert(0, "regla", list(elige))
    t["acc_prueba"] = [prueba.accuracy.get(x, np.nan) for x in t.nombre]
    t["r_prueba"] = [prueba.riesgo.get(x, np.nan) / 2 for x in t.nombre]
    t["cabe"] = t.e_train <= B
    lp = {"B": B, "mu": sp.mu, "r": sp.lp_value, "brecha": sp.duality_gap, "lambda": lam,
          "mezcla": [(x, w) for x, w in zip(sp.names, sp.weights) if w > 1e-6],
          "empatan": [x.name for x in empates if x.tied]}
    return t, lp


def en_markdown(dataset: str, t: pd.DataFrame, lp: dict) -> str:
    nombre = {"smoking": "smoking", "imdb": "IMDb"}[dataset]
    num = lambda x, f: "sin medir" if math.isnan(x) else format(x, f)  # noqa: E731
    filas = [f"**{nombre}, B = {lp['B']:.0f} J** (μ = {lp['mu']:.2g} nats por J)", "",
             "| Regla | Elige | r̂ | E_train (J) | ¿Cabe? | Accuracy | Accuracy en prueba |", "|---|---|---|---|---|---|---|"]
    for f in t.itertuples():
        filas.append(f"| {f.regla} | {f.nombre} | {f.r:.3f} | {f.e_train:,.1f} | {'sí' if f.cabe else 'no'} | "
                     f"{f.accuracy:.3f} | {num(f.acc_prueba, '.3f')} |")
    mezcla = " + ".join(f"{w:.2f} {x}" for x, w in lp["mezcla"])
    filas.append(f"| JSP, mezcla del LP | {mezcla} | {lp['r']:.3f} | {lp['B']:.1f} | sí | no aplica | no aplica |")
    return "\n".join(filas)


INGLES = {
    "| Regla | Elige | r̂ | E_train (J) | ¿Cabe? | Accuracy | Accuracy en prueba |": "| Rule | Picks | r̂ | E_train (J) | Fits? | Accuracy | Test accuracy |",
    "nats por J": "nats per J", "Menor riesgo que cabe en B": "Lowest risk that fits in B", "Menor riesgo": "Lowest risk",
    "Mejor accuracy": "Best accuracy", "(solo logísticas)": "(logistic only)", "C, en J": "C, in J", "C, en mJ": "C, in mJ",
    "Precio minimax de Ignatov": "Ignatov's minimax price", "JSP, con regla de empate": "JSP, with the tie rule",
    "JSP, mezcla del LP": "JSP, LP mixture", "| sí |": "| yes |", "sin medir": "not measured", "no aplica": "n/a",
}


def en_ingles(md: str) -> str:
    for a, b in INGLES.items():
        md = md.replace(a, b)
    return md


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    partes = []
    for dataset in ("smoking", "imdb"):
        t, lp = reglas(dataset)
        partes.append(en_markdown(dataset, t, lp))
        print(partes[-1])
        print(f"\nbrecha {lp['brecha']:.4f}; empatan {lp['empatan']}; λ de Ignatov {lp['lambda']:.4f}; "
              f"r̂ en prueba: {dict(zip(t.nombre, t.r_prueba.round(3)))}\n")
    tabla = "\n\n".join(partes)
    for archivo, md in (("articulo.md", tabla), ("article.md", en_ingles(tabla))):
        ruta = RAIZ / "docs" / archivo
        antes, resto = ruta.read_text(encoding="utf-8").split(MARCAS[0])
        despues = resto.split(MARCAS[1])[1]
        ruta.write_text(antes + MARCAS[0] + "\n\n" + md + "\n\n" + MARCAS[1] + despues, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
