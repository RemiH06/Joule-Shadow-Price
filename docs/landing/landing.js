import { costo, envolvente, ganador, pendientes, precio } from './jsp.js';
import { FIJOS_EN, VIVOS } from './textos.js';

const $ = (s) => document.querySelector(s);
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const num = (x, d = 0) => x.toLocaleString(t.local, { minimumFractionDigits: d, maximumFractionDigits: d });
const energia = (j) => (j >= 1e9 ? `${num(j / 1e9, 1)} GJ` : j >= 1e6 ? `${num(j / 1e6, 2)} MJ` : `${num(j / 1e3)} kJ`);
const millones = (x) => `${num(x / 1e6, x < 1e7 ? 1 : 0)} M`;
const menosMovimiento = matchMedia('(prefers-reduced-motion: reduce)');
const quieto = () => menosMovimiento.matches;
const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

/* Idioma: ?lang= manda, luego lo que se eligió antes, luego el del navegador. El español se toma del propio HTML. */
const fijos = [...document.querySelectorAll('[data-t]')], conAria = [...document.querySelectorAll('[data-ta]')];
const descripcion = $('meta[name=description]');
const fijosEs = { titulo: document.title, descripcion: descripcion.content };
for (const n of fijos) fijosEs[n.dataset.t] = n.innerHTML;
for (const n of conAria) fijosEs[n.dataset.ta] = n.getAttribute('aria-label');
let idioma = [new URLSearchParams(location.search).get('lang'), leer('jsp-idioma'), navigator.language.slice(0, 2)].find((l) => l in VIVOS) ?? 'en';
let t = VIVOS[idioma];
function traducir() {
  t = VIVOS[idioma];
  const f = idioma === 'en' ? FIJOS_EN : fijosEs;
  document.documentElement.lang = t.local;
  document.title = f.titulo; descripcion.content = f.descripcion;
  for (const n of fijos) n.innerHTML = f[n.dataset.t];
  for (const n of conAria) { n.setAttribute('aria-label', f[n.dataset.ta]); if (n.title) n.title = f[n.dataset.ta]; }
  const b = $('#idioma');
  b.textContent = t.otro; b.lang = t.otro.toLowerCase(); b.title = t.idioma; b.setAttribute('aria-label', t.idioma);
}
traducir();

const corridas = await (await fetch(new URL('corridas.json', import.meta.url))).json();
const porId = new Map(corridas.map((c) => [c.id, c]));
const REGIMEN = 'gen32x64';                       // servicio en lotes de 64 con contexto corto
const USOS = [0, 1e6, 1e7, 3e7, 1e8, 3e8, 1e9];
const nombre = (c) => `${t.forma(c)}${c.kv < c.cabezas ? `, ${c.kv} K/V` : ''}, ${t.tokens(num(c.tokens / 1e6))}`;

/* Las escenas toman sus colores de los mismos tokens que el resto de la página. */
const token = (n) => getComputedStyle(document.body).getPropertyValue(n).trim();
const esNoche = () => document.body.classList.contains('noche');
const coloresPlaza = () => ({
  noche: esNoche(),
  luz: esNoche() ? '#FFC873' : '#FBE3B4', hueco: esNoche() ? '#120D1F' : '#4B2138', foco: token('--acento'),
  anchos: Object.fromEntries([128, 192, 256, 384, 512, 768].map((d) => [d, token(`--w${d}`)])),
  // [mediodía, media tarde, atardecer]
  cielo: esNoche() ? {
    cenit: ['#1B1B45', '#1A1740', '#151031'], horizonte: ['#4A4480', '#4A3A72', '#4A2D5C'], disco: ['#8E7BA8', '#A0668F', '#A94A78'],
    suelo: ['#57466A', '#483A5C', '#382C4B'], sombra: ['#1D1530', '#191229', '#150F23'],
  } : {
    cenit: ['#5FB0CE', '#8DB9C6', '#D98C86'], horizonte: ['#F4E3C9', '#F8D5A6', '#F9B66B'], disco: ['#FFF3CF', '#FFE9AE', '#FFE08A'],
    suelo: ['#EFC892', '#E8B274', '#DC9058'], sombra: ['#8A4A52', '#74394C', '#5A2542'],
  },
});
const coloresTorre = () => ({
  q: token('--c-q'), kv: token('--c-kv'), mlp: token('--c-mlp'), base: token('--c-base'), linea: token('--c-linea'), luz: token('--c-luz'),
});

/* La plaza */
const estado = { t: 0, uso: 0, gana: null, sobre: null, elegida: null, mu: 0 };
let plaza = null;
const rotulos = $('#rotulos');
const rotulo = (clase) => { const r = el(`<div class="${clase}" hidden></div>`); rotulos.append(r); return r; };
const rGana = rotulo('rotulo g'), rSobre = rotulo('rotulo');
const ejes = [1.5, 1.75, 2, 2.25].map((r) => { const m = rotulo('marcaeje'); m.r = r; return m; });
const pintarEjes = () => ejes.forEach((m, i) => { m.textContent = i ? num(m.r, 2) : t.eje(num(m.r, 2)); });
pintarEjes();

let memo = null;
function costos() {
  if (memo?.uso !== estado.uso) memo = { uso: estado.uso, m: new Map(corridas.map((c) => [c.id, costo(c, USOS[estado.uso], REGIMEN)])) };
  return memo.m;
}
function ubicar(nodo, p, ancho) {
  nodo.hidden = p.detras;
  const w = nodo.offsetWidth, x = Math.min(ancho - w - 6, Math.max(6, p.x - w / 2));
  nodo.style.transform = `translate(${x.toFixed(1)}px, ${Math.max(60, p.y - nodo.offsetHeight - 10).toFixed(1)}px)`;
}
function alDibujar({ techo, marca, ancho, alto }) {
  if (estado.gana) ubicar(rGana, techo(estado.gana), ancho);
  const s = estado.sobre ?? estado.elegida;
  if (s && s !== estado.gana) {
    rSobre.textContent = `${nombre(porId.get(s))} · ${energia(costos().get(s))}`;
    ubicar(rSobre, techo(s), ancho);
  } else rSobre.hidden = true;
  for (const m of ejes) {
    const p = marca(m.r);
    m.hidden = ancho < 600 || alto < 450 || p.detras || p.x < 4 || p.x > ancho - 60 || p.y > alto - 18;
    m.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
  }
}
function actualizar() {
  const puntos = corridas.map((c) => ({ id: c.id, r: c.r, c: costos().get(c.id) }));
  estado.mu = precio(estado.t, pendientes(envolvente(puntos)));
  const g = ganador(puntos, estado.mu), c = porId.get(g.id), n = USOS[estado.uso];
  estado.gana = g.id;
  const mj = estado.mu * 1e6, sombra = estado.mu * g.c;
  $('#precio-v').textContent = mj ? t.precio(num(mj, mj < 1 ? 2 : 1)) : t.cero;
  $('#precio').setAttribute('aria-valuetext', $('#precio-v').textContent);
  $('#uso-v').textContent = n ? `${num(n / 1e6)} M` : '0';
  $('#uso').setAttribute('aria-valuetext', n ? t.uso(num(n / 1e6)) : t.sinUso);
  $('#gana').textContent = nombre(c);
  $('#gana-d').textContent = t.resultado(num(c.r, 2), num(sombra, 2), num(c.r + sombra, 2), energia(g.c));
  rGana.textContent = t.forma(c);
  plaza?.poner({ mu: estado.mu, costos: costos(), gana: g.id });
}

const iPrecio = $('#precio'), iUso = $('#uso');
let entrada = 0;
const alMover = (i, campo) => i.addEventListener('input', () => { cancelAnimationFrame(entrada); estado[campo] = +i.value; actualizar(); });
alMover(iPrecio, 't'); alMover(iUso, 'uso');
iPrecio.value = 0; iUso.value = 0;

/* Por dentro */
const arqs = new Map();
for (const c of corridas) {
  const k = `${c.capas}-${c.d}-${c.kv}`;
  if (!arqs.has(k) || arqs.get(k).tokens < c.tokens) arqs.set(k, c);
}
const lista = [...arqs.values()].sort((a, b) => a.n - b.n);
let torre = null, actual = null;
const maxDe = (g) => Math.max(...lista.map((x) => x.inf[g]));
const maxLote = Math.max(maxDe('gen32x64'), maxDe('gen960x64')), maxUno = maxDe('gen32x1');
function elegir(c) {
  actual = c;
  $('#f-nombre').textContent = t.fNombre(c);
  $('#f-forma').textContent = t.fForma(c);
  const dato = (que, v) => `<div><dt>${que}</dt><dd>${v}</dd></div>`;
  $('#f-datos').innerHTML = dato(t.parametros, millones(c.n)) + dato(t.entrenarla(num(c.tokens / 1e6)), energia(c.e)) + dato(t.error, num(c.r, 2));
  const uso = (que, g, max) => {
    const mj = c.inf[g] * 1e3, gpu = c.inf_gpu[g] / c.inf[g] * 100;
    return `<div class="uso"><div><span>${que}</span><b>${num(mj, mj < 100 ? 1 : 0)} mJ</b></div>
      <div class="pista" style="width:${c.inf[g] / max * 100}%"><span class="gpu" style="width:${gpu}%"></span><span class="cpu" style="flex:1"></span></div></div>`;
  };
  $('#f-uso').innerHTML = uso(t.lote, 'gen32x64', maxLote) + uso(t.largo, 'gen960x64', maxLote)
    + uso(t.solo, 'gen32x1', maxUno)
    + '<p class="leyenda"><span><i class="k-kv"></i>GPU</span><span><i class="k-mlp"></i>CPU</span></p>';
}
const estante = $('#estante'), pies = [];
const pintarEstante = () => pies.forEach(([s, c]) => { s.innerHTML = `${c.capas} × ${c.d}<br>${c.kv < c.cabezas ? `${c.kv} K/V` : t.cabezas(c.cabezas)}`; });
for (const c of lista) {
  const w = c.d / 12, piso = 8, h = c.capas * piso;
  const pisos = Array.from({ length: c.capas }, (_, i) => `<rect y="${i * piso}" width="${w}" height="${piso - 1.5}"/>`).join('');
  const l = el(`<label><input type="radio" name="arq" value="${c.id}"><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${pisos}</svg><span></span></label>`);
  l.firstChild.addEventListener('change', () => { elegir(c); torre?.construir(c); });
  pies.push([l.querySelector('span'), c]);
  estante.append(l);
}
const inicial = lista.find((c) => c.d === 512 && c.kv === 1);
[...estante.querySelectorAll('input')].find((x) => x.value === inicial.id).checked = true;
pintarEstante(); elegir(inicial);

/* Lo medido: cifras de docs/i1_e3.md, i2_ejecucion.md, i5b_cpu.md e i6_arquitectura.md */
const fila = (que, v, partes) => `<div class="fila"><div><span>${que}</span><b>${v}</b></div><div class="tira">${partes.map(([w, k]) => `<span class="${k}" style="width:${w}%"></span>`).join('')}</div></div>`;
const barras = (id, rotulos, datos, max, f) => { $(id).innerHTML = datos.map(([v, k = ''], i) => fila(rotulos[i], f(v), [[v / max * 100, k]])).join(''); };
function pintarBarras() {
  barras('#g-atencion', t.atencion, [[2.94], [1], [0.29], [0.21, 'a']], 2.94, (v) => `${num(v, 2)}×`);
  barras('#g-tope', t.tope, [[22.0], [17.8], [15.0, 'a']], 22, (v) => `${num(v, 1)} mJ`);
  $('#g-cpu').innerHTML = [[1.644, 3.25], [3.107, 2.888], [5.204, 16.76], [6.856, 17.51]]
    .map(([g, c], i) => fila(t.cpu[i], `${num(g + c, 1)} J`, [[g / 24.4 * 100, 'a'], [c / 24.4 * 100, 'b']])).join('')
    + '<p class="leyenda"><span><i class="a"></i>GPU</span><span><i class="b"></i>CPU</span></p>';
  barras('#g-prediccion', t.prediccion, [[5.7, 'a'], [20], [8.9, 'a'], [56]], 56, (v) => t.fallo(num(v, v < 10 ? 1 : 0)));
}
pintarBarras();

if (!quieto() && 'IntersectionObserver' in window) {
  const ver = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('vista'); ver.unobserve(e.target); } }), { threshold: 0.25 });
  document.querySelectorAll('.barras').forEach((b) => { b.classList.add('animable'); ver.observe(b); });
}

/* Día y noche */
const modo = $('#modo');
const rotularModo = () => { modo.title = t.modo(esNoche()); modo.setAttribute('aria-label', modo.title); };
function ponerModo(noche) {
  document.body.classList.toggle('noche', noche);
  rotularModo();
  $('meta[name=theme-color]').content = token('--papel');
  plaza?.pintar(); torre?.pintar();
}
const guardado = leer('jsp-modo');
ponerModo(guardado ? guardado === 'noche' : matchMedia('(prefers-color-scheme: dark)').matches);
modo.addEventListener('click', () => {
  ponerModo(!esNoche());
  guardar('jsp-modo', esNoche() ? 'noche' : 'dia');
});
$('#idioma').addEventListener('click', () => {
  idioma = idioma === 'es' ? 'en' : 'es';
  guardar('jsp-idioma', idioma);
  if (location.search) history.replaceState(null, '', location.pathname + location.hash); // si no, ?lang= regresaría al recargar
  traducir(); pintarEjes(); pintarEstante(); elegir(actual); pintarBarras(); rotularModo(); actualizar();
  plaza?.acomodar();                              // el título cambia de alto
});

const barra = $('.barra');
const fijar = () => barra.classList.toggle('fija', scrollY > 24);
addEventListener('scroll', fijar, { passive: true }); fijar();

actualizar();

/* Las escenas llegan después del texto. Si WebGL falla, quedan el fondo plano, los controles y las cifras. */
const T_INICIAL = 0.7;
function intro() {
  if (quieto()) { iPrecio.value = estado.t = T_INICIAL; actualizar(); return; }
  let t0 = 0;
  const paso = (ahora) => {
    t0 ||= ahora;
    const k = Math.min(1, (ahora - t0) / 2600), s = 1 - (1 - k) ** 3;
    iPrecio.value = estado.t = T_INICIAL * s;
    actualizar();
    if (k < 1) entrada = requestAnimationFrame(paso);
  };
  entrada = requestAnimationFrame(paso);
}
/* Dónde pueden ir las torres: si cabe, con la más alta a la derecha del título; si no, debajo del texto. */
function zona(ancho, alto) {
  const e = $('.escena').getBoundingClientRect(), h = document.createRange(), margen = Math.max(16, ancho * 0.035);
  h.selectNodeContents($('h1'));
  const der = h.getBoundingClientRect().right - e.left, cabe = ancho - der > 150 && ancho > alto;
  return {
    izq: margen, der: ancho - margen, abajo: alto - Math.max(22, alto * 0.045),
    arriba: cabe ? 110 : $('.titular').getBoundingClientRect().bottom - e.top + 44, titulo: cabe ? der + 24 : 0,
  };
}
try {
  const { montarPlaza } = await import('./plaza.js');
  plaza = montarPlaza({
    canvas: $('#plaza'), corridas, usos: USOS.map((n) => new Map(corridas.map((c) => [c.id, costo(c, n, REGIMEN)]))), zona, colores: coloresPlaza, quieto, alDibujar,
    alPasar: (id) => { estado.sobre = id; },
    alElegir: (id) => {
      estado.elegida = estado.elegida === id ? null : id;
      plaza.pedir();
    },
  });
  actualizar();
  intro();
} catch (e) {
  console.warn('Sin escena 3D:', e);
  $('#plaza').remove(); rotulos.remove();
  iPrecio.value = estado.t = T_INICIAL; actualizar();
}
try {
  const { montarTorre } = await import('./torre.js');
  torre = montarTorre({ canvas: $('#torre'), colores: coloresTorre, quieto });
  torre.construir(actual);
  const abrir = () => {
    const b = $('#torre').getBoundingClientRect();
    const k = 1 - Math.abs(b.top + b.height / 2 - innerHeight / 2) / innerHeight;
    torre.abrir(Math.min(1, Math.max(0, k * 1.5)));
  };
  addEventListener('scroll', abrir, { passive: true }); abrir();
} catch (e) {
  console.warn('Sin maqueta 3D:', e);
  $('.maqueta').remove();
}
window.__jsp = { plaza, estado };                 // para las pruebas
