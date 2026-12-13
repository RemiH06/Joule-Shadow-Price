// Los textos fijos en español viven en index.html (así la página se lee sin JavaScript) y aquí está su versión en
// inglés, con la misma clave de data-t. Los que arma el código van en los dos idiomas.
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export const FIJOS_EN = {
  titulo: 'JSP · Joule Shadow Price',
  descripcion: 'A way to choose models that charges each one for the Joules it spends. The price comes from your energy budget.',
  saltar: 'Skip to content',
  'nav-formula': 'The formula', 'nav-dentro': 'Inside', 'nav-medido': 'Measured', 'nav-usar': 'Use it',
  lema: 'A larger language model almost always makes fewer mistakes, but it also spends more energy. This helps you decide how much of that energy is worth paying for.',
  'l-precio': 'Price per Joule', mediodia: 'noon, free', atardecer: 'sunset, very expensive',
  'l-uso': 'Tokens you will generate', ninguno: 'none', milmillones: 'one billion',
  gana: 'Winner:',

  'h-formula': 'How to read the shadow',
  'formula-1': 'Each tower is a language model I trained from scratch while measuring the energy the computer was using. Where it stands is its error and its height is the Joules it cost, so the tallest one here is also the one that makes the fewest mistakes, and it may still be the wrong choice for you.',
  'formula-2': 'The price of energy tilts the sun. If energy were free the sun would be straight overhead, there would be no shadows, and the tower with the lowest error would win no matter what it cost. As the price goes up the shadows stretch (those of the tall towers, much more) and at some point a small one starts to make sense. The shadow that ends first wins, because its tip marks the value of JSP.',
  'formula-3': 'I could have set that price by hand. The first version worked that way, with constants I picked myself, and changing units was enough to make a different model win. I think the price should come from the budget: you say how many Joules you have and a linear program returns μ, which is what one Joule is worth once you have none to spare. Economists call that a shadow price, and that is where the name comes from.',
  'd-formula': 'A tower standing at its error r̂, with height C. The tilted sun casts a shadow of length μ times C, and its tip lands on JSP.',
  'dd-r': 'error on data the model never saw, in nats per token',
  'dd-c': 'Joules to train it plus Joules to use it',
  'dd-mu': 'what a Joule is worth under your budget',

  'h-dentro': 'Inside the towers',
  'dentro-1': 'Each floor is one layer of the model, and the widths are to scale. The attention heads together are as wide as the model, and the MLP slab sticks out because it really is about 2.7 times wider. In some towers several heads share their keys and values, which means reading far less from memory, although the energy saved was quite a bit smaller, and with short contexts it did not show at all.',
  'k-q': 'Query heads', 'k-kv': 'Keys and values, the part that gets cached', 'k-mlp': 'MLP',
  'h-estante': 'The 13 architectures I measured',

  'h-medido': 'Why measure instead of count',
  'medido-0': 'Counting operations is convenient, because the number comes straight from the architecture and nobody has to measure anything. I think that convenience is expensive, at least in the four cases below.',
  'h-atencion': 'Same operations, up to fourteen times the energy',
  'p-atencion': 'These are four ways of computing the same attention, all with the same number of operations. A criterion that only counts FLOPs cannot tell them apart, and the most expensive one is the one PyTorch ships as its reference.',
  'n-atencion': 'RTX 3060, sequence length 2,048, forward pass only. Dynamic energy relative to unfused attention.',
  'h-tope': 'Capping the card at 100 W saves 31%',
  'p-tope': 'I capped the card at 100 W and the same bert-mini went from 22.0 mJ per review to 15.0, although it took 13% longer. The weights and the operations are identical, so by counting I would never have found out.',
  'n-tope': 'bf16, batches of 256. For JSP, each way of running a model is one more candidate.',
  'h-cpu': 'The processor spends energy too',
  'p-cpu': 'While the GPU writes a text token by token, the CPU keeps working to feed it instructions. I left it out at first, and it turned out I was underestimating the cost of each token by a factor of 2 to 4.5.',
  'n-cpu': 'Qwen2.5 0.5B and 1.5B on the GPU, one text at a time. Joules per token.',
  'h-prediccion': 'You can choose before training',
  'p-prediccion': 'Training every option just to keep one would spend exactly the energy I was trying to save. So I predicted what six training runs would cost and then ran them to see how far off I was: the full model missed by 5.7% on average, and counting only FLOPs would have missed by 20%.',
  'n-prediccion': 'The choice itself only half worked: one pick went over budget by 0.7%, and the other by 9%, tied in error with its rival.',

  'h-usar': 'How to use it',
  'usar-1': 'It is a Python library. It needs the error and the Joules of each candidate, plus your budget, and it returns the price, the optimal mix and the best single model you can afford.',
  codigo: 'See the code', estrella: 'Star it on GitHub', derivacion: 'Read the derivation (in Spanish)',
  ejemplo: `from jsp import Candidate, compare, shadow_price

models = [
    Candidate("small",  risk=1.84, cost_joules=92e3),
    Candidate("medium", risk=1.57, cost_joules=493e3),
    Candidate("large",  risk=1.45, cost_joules=1.8e6),
]

sp = shadow_price(models, budget_joules=500e3)
sp.mu                      <i># what a Joule is worth</i>
sp.best_single.name        <i># "medium"</i>
compare(models, sp.mu)     <i># all of them, best to worst</i>`,
  'h-limites': 'What already existed and what is missing',
  'limites-1': 'Moussa was already adding a compute cost to the error with a multiplier <a href="https://doi.org/10.1063/5.0142248">in 2023</a>, and Sardana and colleagues put training and usage together <a href="https://arxiv.org/abs/2401.00448">in 2024</a>. I think what JSP does add is combining that with measured energy and with a price that comes from the budget (I looked and did not find anyone else doing it, but I cannot promise nobody has).',
  'limites-2': 'I measured everything on a single desktop computer with an RTX 3060, and the towers learned to write from synthetic stories. On other hardware the numbers will be different, and I do not know yet by how much.',
  hecho: 'Made by <a href="https://github.com/RemiH06">RemLam</a>. Code under the AGPL v3 license.',
  repo: 'Repository', literatura: 'Literature', datos: 'Data behind the plaza',

  // aria-label y title
  'a-marca': 'JSP, home', 'a-nav': 'Sections', 'a-estrella': 'Star the repository on GitHub', 'a-github': "RemiH06's GitHub profile",
  'a-torre': 'Three-dimensional model of the chosen architecture', 'a-ejemplo': 'Code example',
};

export const VIVOS = {
  es: {
    local: 'es-MX',
    idioma: 'Switch to English', otro: 'EN',
    modo: (noche) => (noche ? 'Cambiar a modo día' : 'Cambiar a modo noche'),
    forma: (c) => `${c.capas} capas de ${c.d}`,
    tokens: (m) => `${m} M de tokens`,
    eje: (v) => `error ${v}`,
    precio: (v) => `${v} nats por MJ`, cero: 'cero',
    uso: (m) => `${m} millones de tokens`, sinUso: 'ninguno, solo se entrena',
    resultado: (r, s, j, e) => `Su error es ${r} y su sombra le suma ${s}, así que su JSP queda en ${j}. Es la que elegirías con un presupuesto de ${e}.`,
    fNombre: (c) => `${c.capas} capas, ${c.d} de ancho`,
    fForma: (c) => (c.kv < c.cabezas
      ? `${c.cabezas} cabezas que comparten ${c.kv === 1 ? 'un solo juego' : `${c.kv} juegos`} de claves y valores`
      : `${c.cabezas} cabezas, cada una con sus claves y valores`),
    parametros: 'Parámetros', entrenarla: (m) => `Entrenarla con ${m} M de tokens`, error: 'Error',
    lote: 'Un token, sirviendo 64 textos a la vez', largo: 'Igual, con contexto largo', solo: 'Un token, un solo texto (otra escala)',
    cabezas: (n) => `${n} cabezas`,
    atencion: ['math, la de referencia de PyTorch', 'Sin fusionar', 'Eficiente en memoria', 'FlashAttention'],
    tope: ['170 W, de fábrica', '130 W', '100 W'],
    cpu: ['0.5B en bf16', '1.5B en bf16', '0.5B en int8', '1.5B en int8'],
    prediccion: ['Promedio de las seis, modelo completo', 'Promedio de las seis, solo FLOPs', 'La más grande, modelo completo', 'La más grande, solo FLOPs'],
    fallo: (v) => `${v} % de error`,
  },
  en: {
    local: 'en-US',
    idioma: 'Cambiar a español', otro: 'ES',
    modo: (noche) => (noche ? 'Switch to day mode' : 'Switch to night mode'),
    forma: (c) => `${c.capas} layers of ${c.d}`,
    tokens: (m) => `${m}M tokens`,
    eje: (v) => `error ${v}`,
    precio: (v) => `${v} nats per MJ`, cero: 'zero',
    uso: (m) => `${m} million tokens`, sinUso: 'none, training only',
    resultado: (r, s, j, e) => `Its error is ${r} and its shadow adds ${s}, so its JSP is ${j}. It is the one you would pick with a budget of ${e}.`,
    fNombre: (c) => `${c.capas} layers, ${c.d} wide`,
    fForma: (c) => (c.kv < c.cabezas
      ? `${c.cabezas} heads sharing ${plural(c.kv, 'set', 'sets')} of keys and values`
      : `${c.cabezas} heads, each with its own keys and values`),
    parametros: 'Parameters', entrenarla: (m) => `Training it on ${m}M tokens`, error: 'Error',
    lote: 'One token, serving 64 texts at once', largo: 'Same, with a long context', solo: 'One token, a single text (different scale)',
    cabezas: (n) => `${n} heads`,
    atencion: ['math, the PyTorch reference', 'Unfused', 'Memory efficient', 'FlashAttention'],
    tope: ['170 W, factory setting', '130 W', '100 W'],
    cpu: ['0.5B in bf16', '1.5B in bf16', '0.5B in int8', '1.5B in int8'],
    prediccion: ['Average of the six, full model', 'Average of the six, FLOPs only', 'The largest, full model', 'The largest, FLOPs only'],
    fallo: (v) => `${v}% error`,
  },
};
