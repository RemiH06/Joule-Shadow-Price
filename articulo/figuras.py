"""
Las seis figuras del artículo, desde los CSV del repo y con los mismos ajustes que usan los docs:

    python articulo/figuras.py [1 2 ...]     # escribe docs/figuras/figN.svg y docs/figuras/en/figN.svg

Pide plotly, playwright y Chrome.

Van sin título: el título y la explicación viven en el pie, dentro de docs/articulo.md. Los r̂ de EO se dividen
entre 2 para quedar en nats de entropía cruzada, como el resto del artículo.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote

import numpy as np
import pandas as pd
import plotly.graph_objects as go
from playwright.sync_api import sync_playwright
from plotly.offline import get_plotlyjs
from plotly.subplots import make_subplots

RAIZ = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(RAIZ), str(RAIZ / "pixilate")]
import i2_resumen as i2  # noqa: E402
import i5_resumen as i5  # noqa: E402
import i5b_resumen as i5b  # noqa: E402
import i6_eleccion as i6e  # noqa: E402
import i6_resumen as i6  # noqa: E402
from jsp import Candidate, lower_convex_hull, shadow_price  # noqa: E402
from tutorial import datos  # noqa: E402

i2.R = RAIZ / "pixilate" / "resultados"
SALIDA = RAIZ / "docs" / "figuras"
AZUL, NARANJA, VINO, OLIVA = "#1f6f9f", "#c97415", "#a81553", "#6b7c2f"
GRIS, TINTA, TINTA2, REJA = "#b5b0ad", "#2a2426", "#5f5659", "#e9e5e2"


def base(fig: go.Figure, alto: int, ancho: int = 760, **kw) -> go.Figure:
    fig.update_layout(width=ancho, height=alto, paper_bgcolor="white", plot_bgcolor="white",
                      font=dict(family="Arial, Helvetica, sans-serif", size=13, color=TINTA),
                      margin=dict(l=70, r=20, t=36, b=56), separators=".,",
                      legend=dict(orientation="h", x=0, y=1.02, yanchor="bottom", font_size=13), **kw)
    fig.update_xaxes(gridcolor=REJA, zeroline=False, linecolor=TINTA2, ticks="outside", tickcolor=TINTA2, title_standoff=8)
    fig.update_yaxes(gridcolor=REJA, zeroline=False, linecolor=TINTA2, title_standoff=8)
    return fig


def nota(fig: go.Figure, x, y, texto: str, **kw) -> None:
    fig.add_annotation(x=x, y=y, text=texto, **(dict(showarrow=False, font=dict(size=12, color=TINTA)) | kw))


def fig1() -> go.Figure:
    """Smoking: envolvente, presupuesto, precio sombra y brecha. Costo lineal, para que mezclar sea una recta."""
    d = datos.cargar_eo("smoking")
    c = [Candidate(t.nombre, t.riesgo / 2, t.e_train) for t in d.itertuples()]
    B, sp, env = 20.0, shadow_price(c, 20.0), lower_convex_hull(c)
    en_env = {h.name for h in env}
    otros = [x for x in c if x.name not in en_env]
    fig = go.Figure()
    fig.add_scatter(x=[x.cost_joules for x in otros], y=[x.risk for x in otros], mode="markers", name="Otros candidatos",
                    marker=dict(color=GRIS, size=7))
    fig.add_scatter(x=[h.cost_joules for h in env], y=[h.risk for h in env], mode="lines+markers", name="Envolvente convexa",
                    line=dict(color=AZUL, width=2), marker=dict(size=9, color=AZUL))
    k = np.array([2.0, 46.0])
    fig.add_scatter(x=k, y=sp.lp_value - sp.mu * (k - B), mode="lines", name="Recta de pendiente −μ",
                    line=dict(color=VINO, width=2, dash="dash"))
    fig.add_vline(x=B, line=dict(color=TINTA, width=1.5, dash="dot"))
    u = sp.best_single
    fig.add_scatter(x=[u.cost_joules], y=[u.risk], mode="markers", showlegend=False,
                    marker=dict(size=11, color="white", line=dict(color=TINTA, width=2)))
    fig.add_shape(type="line", x0=B, x1=B, y0=sp.lp_value, y1=u.risk, line=dict(color=NARANJA, width=5))
    base(fig, 420)
    fig.update_xaxes(range=[0, 100], title="Energía de entrenamiento, C (J)")
    fig.update_yaxes(range=[0.4495, 0.478], title="r̂ en validación (nats por ejemplo)", tickformat=".3f")
    nota(fig, B, 0.4772, f"B = {B:.0f} J", xanchor="left", xshift=5)
    guia = dict(showarrow=True, arrowhead=0, arrowcolor=TINTA2, arrowwidth=1, xanchor="left", axref="x", ayref="y", ax=34)
    nota(fig, u.cost_joules, u.risk, f"{u.name}, el mejor que cabe en B", ay=0.4748, standoff=7, **guia)
    nota(fig, B, (sp.lp_value + u.risk) / 2, f"brecha de dualidad: {sp.duality_gap:.4f} nats", ay=0.4722, standoff=3, **guia)
    lado = {"mlp52": ("right", -7, -9), "mlp26": ("right", -9, -12), "mlp34": ("left", 5, -12)}   # los que no caben debajo
    for h in env:
        if 5 < h.cost_joules < 100:
            ancla, dx, dy = lado.get(h.name, ("center", 0, -15))
            nota(fig, h.cost_joules, h.risk, h.name, xanchor=ancla, xshift=dx, yshift=dy, font=dict(size=12, color=TINTA2))
    return fig


def e3() -> pd.DataFrame:
    """Media por secuencia (los lotes cambian con L) de energía dinámica y FLOPs de cada kernel de atención."""
    t = pd.concat([pd.read_csv(i2.R / f) for f in ("e3_20261207_1934_b4.csv", "e3_20261207_1936_b2.csv")])
    t["j"], t["gflop"] = t.dynamic_joules / t.batch, t.flops / t.batch / 1e9
    return t.groupby(["mode", "backend", "seq"], as_index=False)[["j", "gflop"]].mean()


def fig2() -> go.Figure:
    """Energía contra FLOPs. Si los FLOPs bastaran, los cuatro kernels caerían en la misma recta."""
    t = e3()
    modos = [m for m in ("forward", "train") if m in set(t["mode"])]
    fig = make_subplots(1, 2, shared_yaxes=True, horizontal_spacing=0.04, subplot_titles=["Inferencia", "Entrenamiento"])
    estilo = {"math": ("PyTorch math", OLIVA, "diamond"), "manual": ("Sin fusionar", AZUL, "circle"),
              "efficient": ("Eficiente en memoria", NARANJA, "square"), "flash": ("FlashAttention", VINO, "triangle-up")}
    for i, m in enumerate(modos, 1):
        for b, (n, color, forma) in estilo.items():
            g = t[(t["mode"] == m) & (t.backend == b)].sort_values("gflop")
            fig.add_scatter(row=1, col=i, x=g.gflop, y=g.j, mode="lines+markers", name=n, legendgroup=b, showlegend=i == 1,
                            line=dict(color=color, width=2), marker=dict(size=9, symbol=forma, color=color))
    base(fig, 420)
    fig.update_layout(margin_t=74, legend_y=1.1)
    fig.update_xaxes(type="log", title="GFLOP por secuencia", dtick=1)
    fig.update_yaxes(type="log", dtick=1)
    fig.update_yaxes(title="Energía dinámica por secuencia (J)", col=1)
    return fig


def errores_modelo_fisico() -> pd.DataFrame:
    """Error relativo medio fuera de muestra con FLOPs, FLOPs + bytes y FLOPs + bytes + operaciones."""
    variantes = {"Solo FLOPs": [], "FLOPs + bytes": ["bytes"], "FLOPs + bytes + operaciones": ["bytes", "ops"]}
    mape = lambda p, y: float(np.mean(np.abs(p / y - 1))) * 100  # noqa: E731
    filas = i2.datos_modelo(i2.energia_bert())
    y2 = np.array([f["din"] for f in filas])

    inf = i6.inferencia(i6.I6)
    pt = inf[~inf.regimen.str.startswith("dec")].reset_index(drop=True)
    tok = pt.tokens.to_numpy(float)
    y6 = pt.gpu.to_numpy(float) / tok

    E = i5.energias()
    b5 = E[(E.sesion == E.sesion.max()) & (E.cuant == "bf16") & E["bytes"].notna()]

    out = []
    for nombre, extra in variantes.items():
        cols2 = ["f16", "f32"] + [{"bytes": "dram", "ops": "ops"}[e] for e in extra]
        loo = np.array([np.dot(i2.ajuste(filas[:k] + filas[k + 1:], cols2, "din")[0], [filas[k][c] for c in cols2])
                        for k in range(len(filas))])
        coef = dict(zip(cols2, i2.ajuste(filas, cols2, "din")[0]))
        p5 = coef["f16"] * b5.flops + coef.get("dram", 0) * b5.bytes + coef.get("ops", 0) * b5.ops
        X = pt[["flops", *extra]].to_numpy(float) / tok[:, None]
        p6 = np.empty_like(y6)
        for cor in pt.corrida.unique():
            f = (pt.corrida == cor).to_numpy()
            p6[f] = X[f] @ i6.ajustar_energia(X[~f], y6[~f])
        out.append({"variante": nombre, "Atención y bert-mini": mape(loo, y2),
                    "Un LLM, sin reajustar": mape(p5.to_numpy(), b5.din.to_numpy()), "Arquitecturas propias": mape(p6, y6)})
    return pd.DataFrame(out).set_index("variante")


def fig3() -> go.Figure:
    t = errores_modelo_fisico()
    print(t.round(1).to_string())
    fig = go.Figure()
    for (v, f), color in zip(t.iterrows(), (GRIS, NARANJA, VINO)):
        fig.add_bar(x=list(t.columns), y=f, name=v, marker=dict(color=color, cornerradius=4), text=[f"{x:.0f} %" for x in f],
                    textposition="outside", textfont=dict(color=TINTA), cliponaxis=False)
    base(fig, 380, barmode="group", bargap=0.32, bargroupgap=0.08)
    fig.update_yaxes(title="Error relativo medio fuera de muestra (%)", range=[0, 1.12 * t.to_numpy().max()])
    fig.update_xaxes(showgrid=False, ticks="")
    return fig


def fig4() -> go.Figure:
    """J por token de un LLM, GPU y CPU apilados. Cada régimen en su escala: entre extremos hay 500 veces."""
    bruto = i5b.leer_energia(i5b.I5B)
    bruto = bruto[bruto.sesion == bruto.sesion.max()]
    primera = tuple(bruto.iloc[0][["dispositivo", "modelo", "cuant"]])     # arranque en frío, como en i5b_resumen
    E = i5b.energias(bruto[~((bruto[["dispositivo", "modelo", "cuant"]].apply(tuple, axis=1) == primera) & (bruto.rep == 0))])
    E = E.set_index(["dispositivo", "modelo", "cuant", "regimen"])
    filas = [("gpu", "1.5b", "int8", "1.5B int8, en GPU"), ("gpu", "0.5b", "int8", "0.5B int8, en GPU"),
             ("gpu", "1.5b", "bf16", "1.5B bf16, en GPU"), ("gpu", "0.5b", "bf16", "0.5B bf16, en GPU"),
             ("cpu", "0.5b", "bf16", "0.5B bf16, en CPU")]
    paneles = [("prefill", "Leer el texto"), ("decod16", "Escribir, 16 a la vez"), ("decod1", "Escribir, uno a la vez")]
    fig = make_subplots(1, 3, shared_yaxes=True, horizontal_spacing=0.05, subplot_titles=[p[1] for p in paneles])
    for i, (reg, _) in enumerate(paneles, 1):
        v = E.loc[[(d, m, q, reg) for d, m, q, _ in filas]]
        for col, n, color in (("gpu_tok", "Gasto de la GPU", AZUL), ("cpu_tok", "Gasto del CPU", NARANJA)):
            fig.add_bar(row=1, col=i, y=[f[3] for f in filas], x=v[col], orientation="h", name=n, legendgroup=n, showlegend=i == 1,
                        marker=dict(color=color, line=dict(color="white", width=1.5)))
        for (*_, rot), x in zip(filas, v.j_tok):
            nota(fig, x, rot, f"{x:.2g}" if x < 1 else f"{x:.1f}", xref=f"x{i}", yref="y", xanchor="left", xshift=4)
        fig.update_xaxes(range=[0, v.j_tok.max() * 1.22], row=1, col=i, nticks=5)
    base(fig, 370, ancho=820, barmode="stack", bargap=0.4)
    fig.update_layout(margin=dict(l=130, t=74), legend_y=1.1)
    fig.update_xaxes(title="J por token")
    fig.update_yaxes(showgrid=False)
    return fig


def fig5() -> go.Figure:
    """Las seis corridas de la fase (d): lo predicho antes de entrenarlas contra lo medido."""
    todas = i6.corridas(i6.I6)
    runs = todas[~todas.corrida.isin(i6.FASE_D)].reset_index(drop=True)
    inf = i6.inferencia(i6.I6)
    m = i6e.Modelo(runs, inf[~inf.regimen.str.startswith(("dec", "pre9"))], ["gen32x64"])
    n = todas[todas.corrida.isin(i6.FASE_D)].reset_index(drop=True)
    A = pd.DataFrame([i6e.arquitectura(a.capas, a.d, a.kv) for a in n.itertuples()])
    r, e = m.r(A, n.D), m.e_train(A, n.D) / 1e3
    solo = n.flops.to_numpy(float) * i6.ajustar_energia(runs[["flops"]].to_numpy(float), runs.e_total.to_numpy(float))[0] / 1e3
    med = n.e_total.to_numpy() / 1e3
    print(f"r̂: {np.abs(r - n.r_val).mean():.4f} nats; E_train: {np.mean(np.abs(e / med - 1)):.1%}; solo FLOPs: {np.mean(np.abs(solo / med - 1)):.1%}")
    fig = make_subplots(1, 2, horizontal_spacing=0.13, subplot_titles=["Error del modelo, r̂ (nats por token)", "Energía de entrenamiento (kJ)"])
    punto = lambda c, f, hueco=False: dict(color="white" if hueco else c, size=10, symbol=f, line=dict(color=c, width=2))  # noqa: E731
    for i, lim in ((1, [1.4, 1.92]), (2, [70, 3600])):
        fig.add_scatter(row=1, col=i, x=lim, y=lim, mode="lines", name="Predicción perfecta", showlegend=i == 1, line=dict(color=GRIS, width=1.5))
    fig.add_scatter(row=1, col=1, x=n.r_val, y=r, mode="markers", name="Modelo completo", marker=punto(VINO, "circle"), legendgroup="c")
    fig.add_scatter(row=1, col=2, x=med, y=solo, mode="markers", name="Solo FLOPs", marker=punto(AZUL, "square", True))
    fig.add_scatter(row=1, col=2, x=med, y=e, mode="markers", showlegend=False, marker=punto(VINO, "circle"), legendgroup="c")
    k = int(np.argmax(med))
    nota(fig, np.log10(med[k]), np.log10(solo[k]), "85M de parámetros", xref="x2", yref="y2", xanchor="right", xshift=-10)
    base(fig, 410)
    fig.update_layout(margin_t=74, legend_y=1.1)
    fig.update_xaxes(title="Medido")
    fig.update_yaxes(title="Predicho")
    fig.update_xaxes(range=[1.4, 1.92], dtick=0.1, row=1, col=1)
    fig.update_yaxes(range=[1.4, 1.92], dtick=0.1, row=1, col=1)
    ejes = dict(type="log", range=[np.log10(70), np.log10(3600)], tickvals=[100, 300, 1000, 3000], row=1, col=2)
    fig.update_xaxes(**ejes)
    fig.update_yaxes(**ejes)
    return fig


def fig6() -> go.Figure:
    """Con qué frecuencia es cada modelo el mejor que cabe en B, en 1,000 remuestras."""
    fig = make_subplots(1, 2, horizontal_spacing=0.17, subplot_titles=["smoking, B = 20 J", "IMDb, B = 30 J"])
    for i, (ds, unico) in enumerate((("smoking", "mlp51"), ("imdb", "mlp13")), 1):
        t = pd.read_csv(i2.R / "i4" / f"bootstrap-{ds}.csv").query("p_best >= 0.02").sort_values("p_best")
        rot = [f"{a.nombre} ({a.costo:.0f} J)" for a in t.itertuples()]
        fig.add_bar(row=1, col=i, y=rot, x=t.p_best * 100, orientation="h", showlegend=False,
                    marker=dict(color=[VINO if a == unico else GRIS for a in t.nombre], cornerradius=4),
                    text=[f"{x * 100:.0f} %" for x in t.p_best], textposition="outside", cliponaxis=False, textfont=dict(color=TINTA))
    for n, c in (("Lo elige la muestra original", VINO), ("Otros", GRIS)):
        fig.add_bar(x=[None], y=[None], name=n, marker_color=c, orientation="h")
    base(fig, 380, bargap=0.35)
    fig.update_layout(margin=dict(l=100, t=74), legend_y=1.1)
    fig.update_xaxes(title="Remuestras en que gana (%)", range=[0, 72])
    fig.update_yaxes(showgrid=False)
    return fig


# Textos de las figuras en inglés. Se comparan completos, para no tocar datos; (patrón, reemplazo).
INGLES = [(re.compile(a), b) for a, b in (
    (r"Otros candidatos", "Other candidates"), (r"Envolvente convexa", "Convex hull"), (r"Recta de pendiente −μ", "Line of slope −μ"),
    (r"Energía de entrenamiento, C \(J\)", "Training energy, C (J)"), (r"r̂ en validación \(nats por ejemplo\)", "Validation r̂ (nats per example)"),
    (r"(\w+), el mejor que cabe en B", r"\1, the best that fits in B"), (r"brecha de dualidad: (.+) nats", r"duality gap: \1 nats"),
    (r"Inferencia", "Inference"), (r"Entrenamiento", "Training"), (r"Sin fusionar", "Unfused"), (r"Eficiente en memoria", "Memory-efficient"),
    (r"GFLOP por secuencia", "GFLOP per sequence"), (r"Energía dinámica por secuencia \(J\)", "Dynamic energy per sequence (J)"),
    (r"Solo FLOPs", "FLOPs only"), (r"FLOPs \+ bytes \+ operaciones", "FLOPs + bytes + operations"),
    (r"Atención y bert-mini", "Attention and bert-mini"), (r"Un LLM, sin reajustar", "An LLM, not refitted"), (r"Arquitecturas propias", "My own architectures"),
    (r"Error relativo medio fuera de muestra \(%\)", "Mean relative error, out of sample (%)"), (r"(\d+) %", r"\1%"),
    (r"Leer el texto", "Reading the text"), (r"Escribir, 16 a la vez", "Writing, 16 at a time"), (r"Escribir, uno a la vez", "Writing, one at a time"),
    (r"Gasto de la GPU", "GPU energy"), (r"Gasto del CPU", "CPU energy"), (r"([\d.]+B \w+), en ([CG]PU)", r"\1, on \2"), (r"J por token", "J per token"),
    (r"Error del modelo, r̂ \(nats por token\)", "Model error, r̂ (nats per token)"), (r"Energía de entrenamiento \(kJ\)", "Training energy (kJ)"),
    (r"Predicción perfecta", "Perfect prediction"), (r"Modelo completo", "Full model"), (r"85M de parámetros", "85M parameters"),
    (r"Medido", "Measured"), (r"Predicho", "Predicted"), (r"Lo elige la muestra original", "Chosen by the original sample"), (r"Otros", "Others"),
    (r"Remuestras en que gana \(%\)", "Resamples won (%)"),
)]


def en_ingles(x):
    """Copia de la figura (como diccionario) con sus textos en inglés."""
    if isinstance(x, dict):
        return {k: en_ingles(v) for k, v in x.items()}
    if isinstance(x, list):
        return [en_ingles(v) for v in x]
    if isinstance(x, str):
        for patron, nuevo in INGLES:
            if patron.fullmatch(x):
                return patron.sub(nuevo, x)
    return x


def exportar(figs: list[go.Figure], rutas: list[Path]) -> None:
    """SVG con Plotly.js en un Chrome de Playwright. Kaleido 1.4 se queda colgado en Windows al cerrar su navegador."""
    with sync_playwright() as p:
        nav = p.chromium.launch(channel="chrome")
        pag = nav.new_page()
        pag.add_script_tag(content=get_plotlyjs())
        for fig, ruta in zip(figs, rutas):
            js = "([f, o]) => Plotly.toImage(JSON.parse(f), o)"
            es = fig.to_json()
            for texto, destino in ((es, ruta), (json.dumps(en_ingles(json.loads(es))), ruta.parent / "en" / ruta.name)):
                uri = pag.evaluate(js, [texto, dict(format="svg", width=fig.layout.width, height=fig.layout.height)])
                destino.write_text(unquote(uri.split(",", 1)[1]), encoding="utf-8", newline="\n")
        nav.close()


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    (SALIDA / "en").mkdir(parents=True, exist_ok=True)
    ks = [int(a) for a in sys.argv[1:]] or list(range(1, 7))
    figs = [globals()[f"fig{k}"]() for k in ks]
    exportar(figs, [SALIDA / f"fig{k}.svg" for k in ks])
    print(*(f"docs/figuras/fig{k}.svg" for k in ks), sep="\n")


if __name__ == "__main__":
    main()
