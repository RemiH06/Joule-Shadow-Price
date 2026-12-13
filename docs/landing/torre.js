// Una arquitectura por dentro, en axonométrica y a escala: 64 dimensiones son una unidad.
// Por capa: los bloques de K/V, las cabezas de consulta encima y la losa del MLP, que de verdad es 8/3 más ancha.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false;

const FONDO = 4.4;
const PIEZAS = { kv: 0.7, q: 1.5, mlp: 0.45 };   // alturas

function cajas(lista) {
  const pos = [], nor = [], ind = [], lin = [];
  for (const [x, w, h, d] of lista) {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, h / 2, 0);
    const base = pos.length / 3;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    for (const i of g.index.array) ind.push(base + i);
    const e = new THREE.EdgesGeometry(g);
    lin.push(...e.attributes.position.array);
    g.dispose(); e.dispose();
  }
  const s = new THREE.BufferGeometry();
  s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  s.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  s.setIndex(ind);
  const l = new THREE.BufferGeometry();
  l.setAttribute('position', new THREE.Float32BufferAttribute(lin, 3));
  return [s, l];
}

export function montarTorre({ canvas, colores, quieto }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const escena = new THREE.Scene();
  const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, -300, 300);
  const giro = new THREE.Group();
  escena.add(giro);
  escena.add(new THREE.AmbientLight(0xffffff, 2.0));
  const sol = new THREE.DirectionalLight(0xffffff, 1.75);
  sol.position.set(-3, 6, 4);
  escena.add(sol);

  let partes = [], tam = { ancho: 10, alto: 10 }, abierto = 0, abiertoFin = 0, actual = null, paso = 0;
  let angulo = -0.62, inercia = 0, visible = false, pedido = 0, reloj = 0, arrastre = null, escala = 0;

  function limpiar() {
    giro.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    giro.clear(); partes = [];
  }

  function construir(c) {
    limpiar(); actual = c;
    const p = colores();
    const d = c.d / 64, sep = 0.12, mlp = c.mlp / 64;
    const x = (i) => (i + 0.5) - d / 2;
    const q = Array.from({ length: c.cabezas }, (_, i) => [x(i), 1 - sep, PIEZAS.q, FONDO]);
    const g = c.cabezas / c.kv;
    const kv = Array.from({ length: c.kv }, (_, i) => [(i + 0.5) * g - d / 2, 1 - sep, PIEZAS.kv, FONDO]);
    const losa = [[0, mlp, PIEZAS.mlp, FONDO * 1.15]];
    for (let capa = 0; capa < c.capas; capa++) {
      for (const [tipo, lista, color] of [['kv', kv, p.kv], ['q', q, p.q], ['mlp', losa, p.mlp]]) {
        const [s, l] = cajas(lista);
        const m = new THREE.Mesh(s, new THREE.MeshLambertMaterial({ color, emissive: p.luz, emissiveIntensity: 0 }));
        m.add(new THREE.LineSegments(l, new THREE.LineBasicMaterial({ color: p.linea })));
        giro.add(m); partes.push({ m, tipo, capa });
      }
    }
    const [s, l] = cajas([[0, d * 1.15, 0.35, FONDO * 1.6]]);
    const base = new THREE.Mesh(s, new THREE.MeshLambertMaterial({ color: p.base }));
    base.add(new THREE.LineSegments(l, new THREE.LineBasicMaterial({ color: p.linea })));
    giro.add(base); partes.push({ m: base, tipo: 'base', capa: -1 });
    tam.ancho = mlp;
    encuadrar(); pedir();
  }

  function alturas() {
    const a = abierto, hueco = a * 1.15, entre = a * 0.4;
    let y = 0.35 + hueco * 0.6;
    for (const p of partes) {
      if (p.tipo === 'base') { p.m.position.y = 0; continue; }
      p.m.position.y = y;
      y += PIEZAS[p.tipo] + (p.tipo === 'mlp' ? hueco : entre);
    }
    tam.alto = y;
  }

  function encuadrar() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
  }

  function pedir() { if (!pedido && visible) { reloj = performance.now(); pedido = requestAnimationFrame(cuadro); } }
  function cuadro(ahora) {
    pedido = 0;
    const dt = Math.min(0.05, Math.max(0, (ahora - reloj) / 1000)); reloj = ahora;
    const k = quieto() ? 1 : 1 - Math.exp(-dt * 5);
    abierto += (abiertoFin - abierto) * k;
    alturas();
    if (!arrastre) { angulo += (quieto() ? 0 : 0.10 * dt) + inercia * dt; inercia *= Math.exp(-dt * 3); }
    giro.rotation.y = angulo;
    // Un token sube piso por piso.
    paso += dt * 5;
    const tope = partes.length + 8, ola = paso % tope;
    partes.forEach((p, i) => {
      if (p.tipo !== 'base') p.m.material.emissiveIntensity = quieto() ? 0 : 0.55 * Math.exp(-((i - ola) ** 2) / 2.2);
    });
    const w = canvas.clientWidth, h = canvas.clientHeight, incl = 0.4;
    const anchoV = Math.hypot(tam.ancho, FONDO * 1.15) * 1.06, altoV = tam.alto * Math.cos(incl) + anchoV * Math.sin(incl);
    const fin = Math.max(altoV / h, anchoV / w) * 1.06;
    escala = escala ? escala + (fin - escala) * k : fin;
    camara.left = -w / 2 * escala; camara.right = w / 2 * escala; camara.top = h / 2 * escala; camara.bottom = -h / 2 * escala;
    camara.position.set(0, tam.alto / 2 + Math.sin(incl) * 40, Math.cos(incl) * 40);
    camara.lookAt(0, tam.alto / 2, 0);
    camara.updateProjectionMatrix();
    renderer.render(escena, camara);
    if (!quieto() || Math.abs(abiertoFin - abierto) > 0.001) pedir();
  }

  canvas.addEventListener('pointerdown', (e) => { arrastre = { x: e.clientX, t: e.timeStamp }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!arrastre) return;
    const dx = (e.clientX - arrastre.x) * 0.008;
    angulo += dx; inercia = dx / Math.max(0.008, (e.timeStamp - arrastre.t) / 1000) * 0.5;
    arrastre = { x: e.clientX, t: e.timeStamp }; pedir();
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { arrastre = null; });

  new ResizeObserver(() => { encuadrar(); pedir(); }).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) pedir(); }).observe(canvas);

  return { construir, pintar: () => actual && construir(actual), abrir: (v) => { abiertoFin = v; pedir(); } };
}
