// El criterio, en el navegador: los mismos pasos que jsp/joule_shadow_price.py y jsp/analysis.py.
// C = E_train + N·e_inf; solo los vértices de la envolvente convexa inferior pueden ganar.

export const costo = (c, n, regimen) => c.e + n * c.inf[regimen];

/** Vértices de la envolvente inferior de (costo, riesgo), de barato a caro y con riesgo decreciente. */
export function envolvente(puntos) {
  const orden = [...puntos].sort((a, b) => a.c - b.c || a.r - b.r);
  const h = [];
  for (const p of orden) {
    if (h.length && p.r >= h[h.length - 1].r) continue;
    while (h.length > 1) {
      const [a, b] = h.slice(-2);
      if ((b.c - a.c) * (p.r - a.r) - (b.r - a.r) * (p.c - a.c) > 0) break;
      h.pop();
    }
    h.push(p);
  }
  return h;
}

/** Pendientes entre vecinos: los valores de μ en que cambia la elección (decrecientes). */
export const pendientes = (h) => h.slice(1).map((p, i) => (h[i].r - p.r) / (p.c - h[i].c));

export function ganador(puntos, mu) {
  return puntos.reduce((a, b) => (b.r + mu * b.c < a.r + mu * a.c ? b : a));
}

/** Posición del control (0 a 1) a μ: 0 es exactamente 0 y 1 queda arriba del último cambio de elección. */
export function precio(t, s) {
  const base = s[s.length - 1] * 0.4;
  return base * (Math.exp(t * Math.log((1.6 * s[0]) / base + 1)) - 1);
}
