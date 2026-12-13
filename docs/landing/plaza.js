// La plaza: un reloj de sol con las 25 corridas de I6.
// Cada torre tiene su cara delantera en x = r̂ y su altura es C. El sol llega desde -x con cot(elevación) = μ
// (en unidades de la escena), así que la sombra mide μ·C y su punta cae en r̂ + μ·C: JSP. No es una analogía
// dibujada a ojo: la geometría es la fórmula.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false; // los colores de la paleta se escriben tal cual

const SX = 38;        // unidades de la escena por nat
const ALTO = 27;      // altura de la torre más cara
const ANCHO = 220;    // dimensiones del modelo por unidad
const CALLE = 0.95;   // separación entre carriles: ninguna sombra cae sobre otra torre

const CIELO = /* glsl */ `
  uniform vec3 uSol, uCenit, uHorizonte, uDisco;
  uniform float uBrillo, uLejos;
  vec3 cielo(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(uHorizonte, uCenit, pow(smoothstep(0.0, 0.62, h), 0.65));
    float s = max(dot(d, uSol), 0.0);
    c = mix(c, uDisco, clamp(pow(s, 10.0) * 0.5 * uBrillo, 0.0, 1.0));
    return mix(c, uDisco, smoothstep(0.9982, 0.9986, s));
  }
  vec3 neblina(vec3 c, vec3 mundo) {
    vec3 v = mundo - cameraPosition;
    float f = 1.0 - exp(-pow(length(v) / uLejos, 2.4));
    return mix(c, cielo(normalize(vec3(v.x, 0.0, v.z))), f);
  }`;

const TORRE_VERT = /* glsl */ `
  uniform vec3 uTam;
  varying vec3 vP, vN, vM;
  void main() {
    vP = (position + vec3(0.5, 0.0, 0.5)) * uTam;
    vN = normal;
    vec4 m = modelMatrix * vec4(position * uTam, 1.0);
    vM = m.xyz;
    gl_Position = projectionMatrix * viewMatrix * m;
  }`;

// Un piso por capa y un arco por cabeza de atención. Se enciende el arco que guarda su propio K/V.
const TORRE_FRAG = /* glsl */ `
  uniform vec3 uTam, uMuro, uLuz, uHueco, uFocoColor;
  uniform float uCapas, uCabezas, uKv, uSolAlto, uNoche, uFoco;
  varying vec3 vP, vN, vM;
  ${CIELO}
  void main() {
    vec3 n = normalize(vN);
    vec3 muro = mix(uMuro, uFocoColor, uFoco);
    vec3 col;
    if (n.y > 0.5) {
      col = mix(muro * 0.72, muro * 1.12 + uDisco * 0.08, uSolAlto);
    } else {
      bool frente = abs(n.x) > 0.5;
      float u = frente ? uTam.z - vP.z : vP.x;
      vec2 celda = vec2(uTam.x / uCabezas, uTam.y / uCapas);
      vec2 p = vec2(u, vP.y);
      vec2 id = floor(p / celda);
      vec2 q = p - (id + vec2(0.5, 0.0)) * celda;      // x centrado en el arco, y desde el piso
      float a = celda.x * 0.35;
      float tope = celda.y * 0.84;
      float ry = min(a, tope * 0.6);                   // medio punto, o rebajado si el piso es bajo
      float piso = celda.y * 0.05;
      vec3 rayo = normalize(vM - cameraPosition);
      vec2 r2 = frente ? vec2(-rayo.z, rayo.y) : vec2(rayo.x, rayo.y);
      float rn = max(abs(dot(rayo, n)), 0.12);
      #define ARCO(v) ((v).y > tope - ry ? length(vec2((v).x / a, ((v).y - tope + ry) / ry)) - 1.0 : max(abs((v).x) / a - 1.0, (piso - (v).y) / celda.y))
      float d = ARCO(q);
      float aa = max(fwidth(p.x) / a, fwidth(p.y) / ry) * 0.75;
      float dentro = 1.0 - smoothstep(-aa, aa, d);
      vec2 fondo = q + r2 / rn * celda.x * 0.42;       // lo que se ve al fondo del nicho
      float df = ARCO(fondo);
      float pared = smoothstep(-0.02, 0.05, df);
      float grupo = floor(id.x * uKv / uCabezas);
      float antes = floor((id.x - 1.0) * uKv / uCabezas);
      float propia = id.x < 0.5 || grupo > antes ? 1.0 : 0.0;
      vec3 nicho = mix(uHueco, uLuz, propia * mix(0.78, 1.0, uNoche));
      nicho = mix(nicho, mix(muro * 0.55, uLuz * 0.75, propia * 0.5), pared);
      float cara = frente ? mix(0.60, 0.70, uSolAlto) : mix(0.90, 0.98, uSolAlto);
      vec3 liso = muro * cara;
      liso *= 1.0 - 0.16 * smoothstep(0.90, 0.905, q.y / celda.y) * (1.0 - smoothstep(0.0, 0.5, fwidth(p.y) / celda.y * 4.0));
      float lejos = smoothstep(0.35, 0.9, max(fwidth(p.x) / celda.x, fwidth(p.y) / celda.y));
      vec3 cerca = mix(liso, nicho, dentro);
      vec3 media = mix(liso, mix(uHueco, uLuz, uKv / uCabezas * 0.8), 0.46);
      col = mix(cerca, media, lejos);
      col *= mix(0.86, 1.0, smoothstep(0.0, 2.0, vP.y));
    }
    gl_FragColor = vec4(neblina(col, vM), 1.0);
  }`;

const SUELO_VERT = /* glsl */ `
  varying vec3 vM; varying vec2 vUv;
  void main() { vUv = uv; vec4 m = modelMatrix * vec4(position, 1.0); vM = m.xyz; gl_Position = projectionMatrix * viewMatrix * m; }`;

const SUELO_FRAG = /* glsl */ `
  uniform vec3 uSuelo, uSombra, uFocoColor;
  uniform float uEsSombra, uFoco, uX0;
  varying vec3 vM; varying vec2 vUv;
  ${CIELO}
  void main() {
    vec3 c = uSuelo;
    float w = fwidth(vM.x);
    float k = (vM.x - uX0) / ${(SX * 0.25).toFixed(2)};
    float linea = 1.0 - smoothstep(0.0, 1.0, (abs(fract(k + 0.5) - 0.5) * ${(SX * 0.25).toFixed(2)} - 0.03) / max(w, 1e-4));
    c = mix(c, uSombra, linea * 0.28 * (1.0 - smoothstep(0.4, 1.6, w)));
    if (uEsSombra > 0.5) {
      vec3 s = mix(uSombra, mix(uSombra, uSuelo, 0.22), vUv.x);
      c = mix(s, uFocoColor, uFoco * 0.82);
    }
    gl_FragColor = vec4(neblina(c, vM), 1.0);
  }`;

const mezcla = (a, b, t) => a + (b - a) * t;
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* Encuadre exacto: con la orientación fija, que un punto caiga dentro de un rectángulo de la pantalla es una
   desigualdad lineal en la posición de la cámara. Regresa la posición más cercana a la que cabe todo. */
function encuadre(eje, puntos, z, ancho, alto, tan) {
  const X = (px) => (px / ancho * 2 - 1) * tan * ancho / alto, Y = (py) => (1 - py / alto * 2) * tan;
  const p = puntos.map((q) => ({ a: q.v.dot(eje.x), u: q.v.dot(eje.y), f: -q.v.dot(eje.z), alta: q.alta }));
  const der = X(z.der), izq = X(z.izq), sup = Y(z.arriba), inf = Y(z.abajo);
  const A = Math.max(...p.map((q) => q.a - der * q.f)), B = Math.min(...p.map((q) => q.a - izq * q.f));
  const S = Math.max(...p.map((q) => q.u - sup * q.f)), I = Math.min(...p.map((q) => q.u - inf * q.f));
  let f = Math.min((B - A) / (der - izq), (I - S) / (sup - inf)), tope = (g) => izq * g + B;
  if (z.titulo) {                                  // la torre más alta va a la derecha del título
    const t = X(z.titulo), T = Math.min(...p.filter((q) => q.alta).map((q) => q.a - t * q.f));
    f = Math.min(f, (T - A) / (der - t));
    tope = (g) => Math.min(izq * g + B, t * g + T);
  }
  return new THREE.Vector3().addScaledVector(eje.x, (der * f + A + tope(f)) / 2)
    .addScaledVector(eje.y, inf * f + I).addScaledVector(eje.z, -f);
}

export function montarPlaza({ canvas, corridas, usos, zona, colores, alElegir, alPasar, alDibujar, quieto }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(34, 1, 0.5, 900);
  const c3 = (hex) => new THREE.Color(hex);

  const comunes = {
    uSol: { value: new THREE.Vector3(-1, 1, 0).normalize() },
    uCenit: { value: c3('#888888') }, uHorizonte: { value: c3('#888888') }, uDisco: { value: c3('#888888') },
    uBrillo: { value: 1 }, uLejos: { value: 150 }, uFocoColor: { value: c3('#888888') },
  };
  const suelo = { uSuelo: { value: c3('#888888') }, uSombra: { value: c3('#888888') }, uX0: { value: 0 } };
  const fachada = { uLuz: { value: c3('#888888') }, uHueco: { value: c3('#888888') }, uSolAlto: { value: 1 }, uNoche: { value: 0 } };

  const cupula = new THREE.Mesh(
    new THREE.SphereGeometry(600, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: comunes,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + cameraPosition, 1.0); }',
      fragmentShader: `varying vec3 vD; ${CIELO} void main(){ gl_FragColor = vec4(cielo(normalize(vD)), 1.0); }`,
    }),
  );
  cupula.frustumCulled = false;
  cupula.renderOrder = -1;
  escena.add(cupula);

  const matSuelo = (esSombra, foco) => new THREE.ShaderMaterial({
    vertexShader: SUELO_VERT, fragmentShader: SUELO_FRAG,
    uniforms: { ...comunes, ...suelo, uEsSombra: { value: esSombra }, uFoco: { value: foco } },
  });
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), matSuelo(0, 0));
  escena.add(piso);

  const rMin = Math.min(...corridas.map((c) => c.r));
  const xDe = (r) => (r - rMin) * SX;
  suelo.uX0.value = xDe(1.5);

  // Carriles: de la más barata (cerca) a la más cara (al fondo).
  const orden = [...corridas].sort((a, b) => a.e - b.e);
  const largo = orden.reduce((s, c) => s + c.d / ANCHO + CALLE, -CALLE);
  let z = largo / 2;
  const caja = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const plano = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0);
  const torres = orden.map((c) => {
    const w = c.d / ANCHO;
    const uniforms = {
      ...comunes, ...fachada, uTam: { value: new THREE.Vector3(w, 1, w) }, uMuro: { value: c3('#888888') },
      uCapas: { value: c.capas }, uCabezas: { value: c.cabezas }, uKv: { value: c.kv }, uFoco: { value: 0 },
    };
    const cuerpo = new THREE.Mesh(caja, new THREE.ShaderMaterial({ vertexShader: TORRE_VERT, fragmentShader: TORRE_FRAG, uniforms }));
    cuerpo.frustumCulled = false;
    cuerpo.position.set(xDe(c.r) - w / 2, 0, z - w / 2);
    // Para el puntero: misma caja con su tamaño real, sin dibujarse.
    const blanco = new THREE.Mesh(caja, new THREE.MeshBasicMaterial({ visible: false }));
    blanco.position.copy(cuerpo.position);
    const sombra = new THREE.Mesh(plano, matSuelo(1, 0));
    sombra.position.set(xDe(c.r) - w, 0.02, z - w / 2);
    for (const m of [blanco, sombra]) m.userData.id = c.id;
    escena.add(cuerpo, sombra, blanco);
    z -= w + CALLE;
    return { c, w, cuerpo, blanco, sombra, uniforms, alto: 0, foco: 0, z: cuerpo.position.z };
  });
  const porId = new Map(torres.map((t) => [t.c.id, t]));

  // Lo que tiene que caber: cada torre con la mayor altura que alcanza en cualquier uso. Así la cámara no se mueve.
  const maximos = usos.map((m) => Math.max(...m.values()));
  const esquinas = torres.flatMap((t) => {
    const h = Math.max(...usos.map((m, i) => m.get(t.c.id) / maximos[i])) * ALTO, { x, z: zz } = t.cuerpo.position, l = t.w / 2;
    return [[-l, -l], [-l, l], [l, -l], [l, l]].flatMap(([a, b]) => [0, h].map((y) => ({ v: new THREE.Vector3(x + a, y, zz + b), alta: h === ALTO })));
  });

  // La meta: una línea en el JSP más bajo. La sombra ganadora es la única que no la cruza.
  const meta = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x888888 }),
  );
  escena.add(meta);

  let paleta = colores();
  function pintar() {
    paleta = colores();
    fachada.uLuz.value.set(paleta.luz); fachada.uHueco.value.set(paleta.hueco);
    fachada.uNoche.value = paleta.noche ? 1 : 0;
    comunes.uFocoColor.value.set(paleta.foco); meta.material.color.set(paleta.foco);
    for (const t of torres) t.uniforms.uMuro.value.set(paleta.anchos[t.c.d]);
    pedir();
  }

  const meta_ = { mu: 0, cmax: 1, costos: new Map(), gana: null };   // a dónde va
  const hoy = { mu: 0, cmax: 1, x: 0 };                              // dónde está
  let primera = true;
  const a3 = new THREE.Vector3();

  function acomodar() {
    const ancho = canvas.clientWidth, alto = canvas.clientHeight;
    if (!ancho || !alto) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, ancho < 700 ? 1.75 : 2));
    renderer.setSize(ancho, alto, false);
    camara.aspect = ancho / alto;
    const v = camara.aspect < 1.1;
    camara.fov = v ? 42 : 32;
    camara.position.set(0, 0, 0);
    const [giro, cabeceo] = v ? [0.1, -0.05] : [0.3, 0];   // casi de frente al sol: así las 25 se ven separadas
    camara.lookAt(-Math.cos(giro), cabeceo, -Math.sin(giro));
    const eje = { x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() };
    camara.updateMatrixWorld(); camara.matrixWorld.extractBasis(eje.x, eje.y, eje.z);
    camara.position.copy(encuadre(eje, esquinas, zona(ancho, alto), ancho, alto, Math.tan(camara.fov * Math.PI / 360)));
    camara.updateMatrixWorld();
    comunes.uLejos.value = Math.max(150, camara.position.length() * 1.75);
    camara.updateProjectionMatrix();
    pedir();
  }

  function proyectar(x, y, zz) {
    a3.set(x, y, zz).project(camara);
    return { x: (a3.x + 1) / 2 * canvas.clientWidth, y: (1 - a3.y) / 2 * canvas.clientHeight, detras: a3.z > 1 };
  }

  let reloj = 0, pedido = 0, visible = true;
  function pedir() { if (!pedido && visible) { reloj = performance.now(); pedido = requestAnimationFrame(cuadro); } }
  function cuadro(ahora) {
    pedido = 0;
    const dt = Math.min(0.05, Math.max(0, (ahora - reloj) / 1000)); reloj = ahora;
    const k = primera || quieto() ? 1 : 1 - Math.exp(-dt * 7);
    let resto = 0;
    const ir = (o, campo, fin, escala) => { const d = fin - o[campo]; o[campo] += d * k; resto = Math.max(resto, Math.abs(d * (1 - k)) / escala); };
    ir(hoy, 'mu', meta_.mu * meta_.cmax, Math.max(meta_.mu * meta_.cmax, 0.01)); // en nats por torre más alta
    for (const t of torres) {
      ir(t, 'alto', (meta_.costos.get(t.c.id) ?? 0) / meta_.cmax * ALTO, ALTO);
      ir(t, 'foco', t.c.id === meta_.gana ? 1 : 0, 1);
    }
    primera = false;

    const cot = hoy.mu * SX / ALTO;
    const elev = Math.atan2(1, cot);
    comunes.uSol.value.set(-Math.cos(elev), Math.sin(elev), 0);
    const tarde = 1 - suave(0.04, 0.95, elev);
    const p = paleta.cielo;
    const tri = (u, [a, b, c]) => (tarde < 0.5 ? u.value.set(a).lerp(c3(b), tarde * 2) : u.value.set(b).lerp(c3(c), tarde * 2 - 1));
    tri(comunes.uCenit, p.cenit); tri(comunes.uHorizonte, p.horizonte); tri(comunes.uDisco, p.disco);
    tri(suelo.uSuelo, p.suelo); tri(suelo.uSombra, p.sombra);
    comunes.uBrillo.value = mezcla(0.3, 1, tarde) * (paleta.noche ? 0.5 : 1);
    fachada.uSolAlto.value = Math.sin(elev);

    let fin = Infinity;
    for (const t of torres) {
      t.uniforms.uTam.value.y = Math.max(t.alto, 0.02);
      t.uniforms.uFoco.value = t.foco;
      t.blanco.scale.set(t.w, Math.max(t.alto, 0.8), t.w);
      const l = t.w + cot * t.alto;
      t.sombra.scale.set(l, 1, t.w);
      t.sombra.material.uniforms.uFoco.value = t.foco;
      t.punta = xDe(t.c.r) + cot * t.alto;
      fin = Math.min(fin, t.punta);
    }
    hoy.x = fin;
    meta.position.set(fin + 0.07, 0.03, 0); meta.scale.set(0.14, 1, largo + 8);
    renderer.render(escena, camara);
    alDibujar({
      techo: (id) => { const t = porId.get(id); return proyectar(t.cuerpo.position.x, t.alto, t.z); },
      marca: (r) => proyectar(xDe(r), 0, largo / 2 + 3.5),
      ancho: canvas.clientWidth, alto: canvas.clientHeight,
    });
    if (resto > 0.0006) pedir();
  }

  const rayo = new THREE.Raycaster(), v2 = new THREE.Vector2();
  const blancos = torres.flatMap((t) => [t.blanco, t.sombra]);
  function bajo(e) {
    const b = canvas.getBoundingClientRect();
    v2.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
    rayo.setFromCamera(v2, camara);
    return rayo.intersectObjects(blancos, false)[0]?.object.userData.id ?? null;
  }
  const fino = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fino) {
    canvas.addEventListener('pointermove', (e) => {
      const id = bajo(e);
      canvas.style.cursor = id ? 'pointer' : '';
      alPasar(id); pedir();
    });
    canvas.addEventListener('pointerleave', () => { alPasar(null); pedir(); });
  }
  canvas.addEventListener('click', (e) => { const id = bajo(e); if (id) alElegir(id); });

  new ResizeObserver(acomodar).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) pedir(); }).observe(canvas);
  pintar(); acomodar();

  return {
    pintar, pedir, acomodar,
    poner({ mu, costos, gana }) {
      meta_.mu = mu; meta_.costos = costos; meta_.cmax = Math.max(...costos.values()); meta_.gana = gana;
      pedir();
    },
    /** Para las pruebas: dónde caen las esquinas de las torres, y la punta de cada sombra, en nats. */
    caben: () => esquinas.map((q) => proyectar(q.v.x, q.v.y, q.v.z)),
    puntas: () => Object.fromEntries(torres.map((t) => [t.c.id, t.punta / SX + rMin])),
  };
}
