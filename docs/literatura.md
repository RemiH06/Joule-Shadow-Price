# Revisión: selección de modelos con costo físico

Tipo: de alcance (no sistemática) · Fecha: 2026-12-12 · Ventana: sin límite inferior, hasta
diciembre de 2026 · Bases: OpenAlex, arXiv, Crossref, Semantic Scholar (solo citas) y búsqueda
web

## Pregunta

¿Qué partes de JSP ya estaban publicadas, cuáles no aparecieron y qué resultados de I1 a I6
coinciden o chocan con lo medido por otros?

## Respuesta corta

1. **La fórmula tiene un precedente directo.** Moussa (2023) suma a un criterio tipo AIC un
   término γ(t − t₀), con γ multiplicador de un presupuesto de cómputo. También mezcla dos modelos
   al azar para cumplirlo y usa la envolvente convexa. Es química computacional, con costo en
   CPU-segundos.
2. **El costo E_train + N_inf·e_inf tampoco es nuevo como idea.** Sardana et al. (2024) minimizan
   entrenamiento más inferencia a calidad fija, en FLOPs y en dólares.
3. **La lectura MDL de I3 coincide en gran parte con Finzi et al. (2026)**: código más corto con
   un límite de cómputo que paga repetir el entrenamiento y evaluar.
4. **El acrónimo JIC estaba ocupado** por el *jump information criterion* (Biometrika, 2015).
   Por eso el criterio se llama ahora JSP (Joule Shadow Price).
5. **Lo que no apareció** es la combinación: riesgo fuera de muestra por ejemplo, energía medida
   de todo el ciclo de vida y μ calculado como dual de un presupuesto declarado, aplicada a elegir
   modelo, ejecución y arquitectura.

La contribución defendible es esa combinación y su evidencia medida, no la forma `r̂ + μ·C`.

## Criterios

- **Entra:** criterios o reglas de selección con costo de cómputo o energía; leyes de escala con
  costo de uso; modelos o mediciones de energía de Transformers; MDL con cómputo acotado; usos
  previos del acrónimo.
- **No entra:** aceleradores nuevos, redes de impulsos, pronóstico de consumo eléctrico y
  enrutadores por consulta que no aportan a la geometría costo-calidad.
- **Profundidad:** **[S]** se leyeron las secciones pertinentes del texto completo; **[R]** solo el
  resumen. Nada se cita por un fragmento de buscador.
- Muchos trabajos de 2025 y 2026 son preprints sin arbitraje. Van marcados en las referencias.

## Síntesis por temas

### 1. Elegir modelos con un costo

| Trabajo | Qué minimiza | De dónde sale el precio | Costo |
|---|---|---|---|
| Moussa 2023 [S] | ajuste + penalización AIC o Takeuchi + γ(t − t₀) | multiplicador de un presupuesto | CPU-s de aplicar el modelo a las tareas |
| Ignatov 2026 [S] | −ln ε + Σ λᵢ ln tᵢ | minimax sobre la frontera, sin presupuesto: λᵢ = αᵢ/(N+1) | cualquiera, en logaritmo |
| Agarwal et al. 2011, 2012 [S, introducción] | riesgo, con cómputo total acotado | no hay precio: reparte el presupuesto de *buscar* | cómputo de ajustar |
| Yang et al. 2019, ECC [S] | pérdida con energía ≤ presupuesto | variable dual durante la compresión | energía de inferencia, con un modelo ajustado a mediciones |
| **JSP** | r̂ por ejemplo + μ·C | dual del LP para un B declarado | Joules medidos, entrenamiento + uso |

**Moussa es el antecedente que hay que citar primero.** Lo que JSP tiene y no encontré ahí: r̂ fuera
de muestra en vez de penalización por parámetros, el valor de μ calculado a partir de B, la brecha
de dualidad, el costo de entrenar dentro de C y energía medida. Una diferencia fina: Moussa sortea el
modelo en cada tarea; la mezcla del LP de JSP sortea antes de entrenar (I3, sección 2.5). Semantic
Scholar lista dos trabajos que lo citan, ambos de química semiempírica, así que no parece haber pasado
a aprendizaje automático.

**Ignatov es el trabajo reciente más cercano (preprint del 15 de noviembre de 2026)** y comparte tres
ideas con JSP:

- Solo los vértices de la envolvente pueden ganar con algún precio. En sus 117 fronteras, la mediana
  de modelos eficientes que nunca ganan es 62.5 %.
- Una regla que cambia al cambiar de unidad no sirve: pasar de GFLOP a MFLOP mueve la elección de
  precisión / log₁₀(costo) en 94 de 96 fronteras. Es la misma falla de FIC.
- Un precio por recurso.

Se separan en el costo y en el precio. Ignatov usa ln t, así que cada duplicación del costo pesa
igual, y deduce el precio de la frontera porque supone que nadie lo declaró. JSP usa el costo
lineal porque su presupuesto es aditivo, y exige declarar B y N_inf. Son dos preguntas distintas:
"qué punto es razonable si no sé el uso" contra "qué conviene con este presupuesto". Las envolventes
no coinciden, porque una vive en (ln C, ln ε) y la otra en (C, r̂).

**La geometría es clásica.** Provost y Fawcett (2001) [R] comparan clasificadores con la envolvente
convexa de la curva ROC cuando los costos son inciertos. En LLMs, RouterBench (Hu et al. 2024) [S]
usa la envolvente no decreciente en (costo, calidad) y un "Zero router" que mezcla modelos al azar
sobre ella: es el LP de JSP cuando solo cuenta el costo de uso. El "enrutador" que salió en I5 ya
tenía nombre.

Confianza: alta en que los componentes existen por separado; media en que la combinación no está
publicada, porque la búsqueda no es exhaustiva.

### 2. MDL con cómputo acotado

Finzi et al. (2026) [S] definen el mínimo de |P| + E[log 1/P(X)] entre programas que corren en tiempo
T. Lo estiman con redes: codificar el modelo con código precuencial o "requential", decodificarlo
repitiendo el entrenamiento (6ND) y evaluar los datos (2N𝒟), con 6ND + 2N𝒟 ≤ T. Es la misma
restricción que la sección 2.3 de I3, con FLOPs en vez de Joules.

Diferencias:

- **Pagan la descripción del modelo, |P|.** JSP no, porque el bloque de entrenamiento se codifica con
  un código fijo igual para todos.
- **El propósito es otro.** Ellos miden cuánta estructura hay en los datos y presentan su medida como
  el dual de elegir modelo: "elegir datos con cómputo fijo".
- **Fijan T y no le ponen precio.** El multiplicador, su rango y la brecha son de JSP.

También advierten que el código precuencial no da, en rigor, un programa para el modelo que corra en
6ND. A JSP no lo tumba, porque no usa |P|, pero conviene no llamar "código del modelo" a r̂.

Antecedentes del código precuencial en redes: Blier y Ollivier (2018) [R] muestran que los métodos
incrementales comprimen mucho mejor que los variacionales, y Bornschein et al. (2020, 2022) [R] lo
usan para elegir y evaluar redes. Respaldan r̂ sin término de parámetros.

Confianza: alta.

### 3. Leyes de escala con uso y elección de arquitectura

- **Sardana et al. (2024, ICML) [S]** buscan N y D que minimizan FLOPs de entrenar + FLOPs de usar con
  L(N, D) = ℓ. Con mucho uso (~1e9 peticiones) conviene entrenar modelos más chicos por más tiempo. Su
  versión en costo real divide los FLOPs entre la utilización (MFU) y separa entrada de salida. Fijar
  calidad y minimizar costo, o fijar costo y minimizar r̂, recorre la misma frontera. Lo que cambia en
  I6 es la moneda y que la forma del modelo (capas, ancho, GQA) entra al costo.
- **Sun et al. (2026, 2602.10377) [S]** ajustan la pérdida como función de profundidad, ancho, FFN, GQA
  y expertos con 170 modelos, y la cruzan con latencia de un modelo *roofline* en Jetson. Es el método
  de I6 con latencia en vez de Joules y con los datos de entrenamiento fijos (10 mil millones de
  tokens), así que no hay balance entre entrenar y usar. Su ley sí ve la forma y favorece modelos
  anchos y poco profundos. La de I6 no la ve, y ahí "que gane lo ancho" no quedó demostrado.
- **Fahim y Karim (2026) [R]** también proponen una ley con profundidad y ancho separados y
  recomiendan crecer más en ancho. Es la dirección natural si se amplía la ley de I6.
- **Hao y Merrill (2026) [R]** maximizan la ganancia de una empresa que entrena LLMs con leyes de
  escala: otra forma de ponerle precio a la calidad.

No apareció un trabajo que elija arquitectura con entrenamiento y uso medidos en Joules y que después
entrene la elegida para comprobar la predicción. Confianza: media.

### 4. Modelos físicos de energía

| Trabajo | Forma | Error reportado | Medido en |
|---|---|---|---|
| Zoubeirou a Mayaki 2026 [S] | log-log en cómputo, tráfico aproximado y eficiencia del hardware | R² 0.85 | entrenamiento de BERT, varias GPUs |
| SIMPLE, Pizzini Cavagna et al. 2026 [S] | 4 parámetros: prefill, caché de K/V, siguiente token; incluye GQA | 12 % de MAPE, 13 modelos | H100 |
| Niu et al. 2026 [S] | bytes activos + tiempo de decodificar, coeficientes por modelo | ≤ 3.7 % | Hopper, Blackwell |
| Vartziotis et al. 2026 [S] | FLOPs + bytes con constantes de la literatura | 5 a 27 % contra mediciones de otro estudio | H100 |
| I2 / I6 | FLOPs + bytes + número de operaciones | 17 % / 6.7 % dejando fuera | RTX 3060 |

- **La forma "cómputo + memoria" es terreno común**, no un aporte. SIMPLE reporta además que un modelo
  de solo FLOPs y operaciones de memoria se queda en 39 % de MAPE, en línea con lo visto en I2: hace
  falta un tercer término.
- **El término por operación (lanzamiento de kernels) no apareció en estos modelos.** En los
  servidores que miden, con lotes grandes y kernels compilados, debe pesar poco. En la 3060 con
  PyTorch directo pesa mucho. Niu et al. absorben algo parecido con el tiempo, y Basta (2026) atribuye
  al lanzamiento de kernels que varias cuantizaciones no ahorren, pero no lo modela.
- **Los coeficientes no son comparables sin cuidado.** Vartziotis et al. usan 0.52 pJ/FLOP y 11.68
  pJ/bit (93 pJ/B); I2 ajustó 6.0 pJ/FLOP y 517 pJ/B. Los suyos son de microarquitectura en un H100 y
  los de I2 absorben todo lo que gasta la tarjeta. No hay contradicción, pero los de I2 no deben
  presentarse como energía por operación del chip.

Confianza: alta en la forma; baja en trasladar coeficientes entre equipos.

### 5. Mediciones que se pueden contrastar

- **FlashAttention: ya hay una fuente de energía.** Tian et al. (2025) [S] entrenan modelos completos
  en una RTX 4090. Flash contra la atención base: 1.07 contra 1.39 MJ en GPT-2 (−23 %) y 1.54 contra
  2.55 MJ en ModernBERT (−40 %). El "~25 %" que se citaba de memoria es compatible con el caso de
  GPT-2, aunque no se puede probar que venga de ahí. No choca con el 66 a 82 % de I1: aquello es la
  operación de atención aislada y esto es el modelo entero.
  - **Dos diferencias con I1.** Ellos atribuyen parte del ahorro a menor potencia; en I1 la potencia
    casi no cambia y manda el tiempo. Y reportan menos FLOPs con flash, mientras I1 cuenta 16.7 % más
    en entrenamiento. El texto no dice cómo los cuentan (y a veces los define por segundo), así que la
    diferencia queda abierta.
- **GQA coincide con I6.** Chkir et al. (2026) [S]: al pasar de 128 a 1,800 tokens de contexto, la
  energía por token sube 17 a 18 % en los dos modelos MHA y 3.6 % en el GQA. Comparan modelos
  distintos entre sí; I6 compara la misma arquitectura con y sin GQA, que es un control más limpio.
- **Lote:** el mismo trabajo mide 80 a 87 % menos energía por token al pasar de lote 1 a 8. Coincide en
  dirección con I5 (11 a 14 veces menos con lote 16).
- **int8 de bitsandbytes choca con I5.** Basta (2026, tesis) [S] lo pone entre lo más eficiente, con
  ~3.6 veces menos energía con lote 1 en una carga de puro prefill (1,000 tokens de entrada, 1 de salida). Pero su línea base es fp32 y la de I5 es bf16, con modelos de 0.5 a 1.5B
  contra 1 a 14B. La línea base explica parte; el tamaño puede explicar otra. "int8 nunca entra" debe
  decir siempre: contra bf16, modelos chicos, RTX 3060.
- **Tope de potencia:** McDonald et al. (2022) [R] reportan 15 % menos energía al entrenar con poco
  tiempo extra. I2 midió 28 a 31 % en inferencia. Misma dirección.
- **CPU:** medir CPU y DRAM además de GPU tiene precedente (Niu et al. 2025, citado por Niu et al.
  2026; no se leyó). SIMPLE, Niu et al. 2026 y Chkir et al. solo miden la GPU. La advertencia de I5b
  (el CPU es 48 a 76 % al decodificar en esta máquina) aplica a comparaciones con esos números.
- **"FLOPs no es energía"** lo sostienen también Chung et al. (2026) [S] con 46 modelos: la energía
  depende de memoria y utilización. Es consenso, no hallazgo.

### 6. El nombre: de JIC a JSP

Hasta esta revisión el criterio se llamaba JIC (Joule Information Criterion).

Xia y Qiu (2015, *Biometrika*) [R] propusieron el *jump information criterion* para contar saltos en
curvas discontinuas: ajuste más una penalización por número y tamaño de los saltos. Zhao, Fan y Xia
(2026, *Entropy*) [R] lo usan con el acrónimo "JIC" en el propio resumen. Es un criterio de
información estadístico, en una revista central del área y con uso vigente (38 citas en OpenAlex).

La búsqueda de septiembre no lo encontró. Es el mismo tipo de choque que descartó FIC (Focused) y
RIC, así que por la regla del proyecto es evidencia nueva. "Joule Information Criterion" como frase
completa no dio ningún resultado: choca el acrónimo, no el nombre.

**Decidido el 2026-12-12: JSP (Joule Shadow Price).** Dos razones:

1. JIC choca con un criterio de selección vigente.
2. La v2 ya no tiene la penalización de un criterio de información. Es riesgo fuera de muestra con un
   precio por Joule, y el nombre nuevo dice eso.

JSP es el criterio completo; el precio sombra en sí es μ. La frase completa no dio resultados en
OpenAlex ni en arXiv. El acrónimo sí tiene otro uso conocido: *job-shop scheduling problem*, en
optimización combinatoria. Es un problema, no un criterio de selección, y por eso se acepta, pero
conviene escribir el nombre completo en la primera mención.

Descartados:

- **WIC** (por watt): ya existen el *weighted-average information criterion* (Wu y Sepulveda, 1998)
  y el WIC de Ishiguro y Sakamoto (1991). Además, el watt es potencia y aquí se paga energía.
- **EIC**: ya es el *extended information criterion* (Ishiguro, Sakamoto y Kitagawa, 1997).

## Qué se puede afirmar y qué no

| No afirmar | Afirmar |
|---|---|
| "Primer criterio que penaliza el costo de cómputo" | Extiende la penalización de costo de Moussa a energía medida y ciclo de vida |
| "Primera ley de escala que incluye el uso" | Pasa el balance de Sardana et al. a Joules medidos y deja que la forma cambie el costo |
| "Nueva derivación desde MDL" | Lectura con precio de un MDL con cómputo acotado, afín a Finzi et al. |
| "Nuevo modelo físico de energía" | El término por operación es necesario en una GPU de consumo con PyTorch |
| "No hay fuente del ahorro de FlashAttention" | Tian et al. miden 23 a 40 % en modelos completos; I1 aísla la operación |

Sin precedente encontrado, con la reserva de que la búsqueda fue de alcance:

- μ como dual de un presupuesto declarado en Joules, con su rango por vértice y la brecha reportada.
- La ejecución (precisión, lote, tope de potencia) y el modelo como candidatos del mismo criterio.
- La arquitectura elegida en Joules de ciclo de vida sin entrenar, y luego comprobada.

## Huecos y limitaciones

- No se buscó en Google Scholar (solo se puede a mano), ni en IEEE o ACM directamente, ni en SciELO o
  Redalyc. Falta esa pasada antes de publicar.
- La búsqueda en arXiv fue sobre resúmenes: un criterio equivalente con otro vocabulario pudo quedar
  fuera. Moussa apareció así, por una búsqueda web y no por las consultas con palabras clave.
- No se revisó literatura de la parte de incertidumbre (I4): empates pareados con desempate por costo
  y bootstrap de la decisión.
- No se leyeron los dos trabajos previos de los que dependen otros: Ignatov 2026a (SSRN, un solo
  recurso) y Niu et al. 2025 (CPU y DRAM).
- El cribado lo hizo una sola lectura, sin doble revisión.

## Referencias

Los DOI se comprobaron en Crossref, y los identificadores de arXiv contra su ficha.

**Artículos y memorias arbitradas**

- Agarwal, A., Duchi, J. C., Bartlett, P. L. y Levrard, C. (2011). Oracle inequalities for
  computationally budgeted model selection. *COLT*. Se leyó la versión extendida: Agarwal, Bartlett y
  Duchi (2012), Oracle inequalities for computationally adaptive model selection, arXiv:1208.0129.
- Blier, L. y Ollivier, Y. (2018). The description length of deep learning models. *NeurIPS*.
  arXiv:1802.07044.
- Hu, Q. J. et al. (2024). RouterBench: a benchmark for multi-LLM routing system. arXiv:2403.12031.
- Levin, L. A. (1973). Universal sequential search problems. *Problems of Information Transmission*,
  9(3), 265-266.
- Levin, L. A. (1984). Randomness conservation inequalities; information and independence in
  mathematical theories. *Information and Control*, 61, 15-37. doi:10.1016/S0019-9958(84)80060-1
- Moussa, J. E. (2023). Model selection in atomistic simulation. *The Journal of Chemical Physics*,
  158(13), 134103. doi:10.1063/5.0142248. arXiv:2301.05287.
- Provost, F. y Fawcett, T. (2001). Robust classification for imprecise environments. *Machine
  Learning*, 42(3), 203-231. doi:10.1023/A:1007601015854
- Sardana, N., Portes, J., Doubov, S. et al. (2024). Beyond Chinchilla-optimal: accounting for
  inference in language model scaling laws. *ICML*, PMLR 235. arXiv:2401.00448.
- Xia, Z. y Qiu, P. (2015). Jump information criterion for statistical inference in estimating
  discontinuous curves. *Biometrika*, 102(2), 397-408. doi:10.1093/biomet/asv018
- Yang, H., Zhu, Y. y Liu, J. (2019). ECC: platform-independent energy-constrained deep neural network
  compression via a bilinear regression model. *CVPR*, 11198-11207. doi:10.1109/CVPR.2019.01146
- Zhao, Fan y Xia (2026). Change point detection in panel linear regression models based on jump
  information criterion. *Entropy*, 28(4), 375. doi:10.3390/e28040375

**Preprints y tesis** (si alguno ya salió en revista o congreso, falta actualizarlo)

- Basta, P. (2026). Towards green AI: evaluating energy efficiency for quantized LLM inference.
  Tesis. arXiv:2610.17531.
- Bornschein, J., Visin, F. y Osindero, S. (2020). Small data, big decisions: model selection in the
  small-data regime. arXiv:2009.12583.
- Bornschein, J., Li, Y. y Hutter, M. (2022). Sequential learning of neural networks for prequential
  MDL. arXiv:2210.07931.
- Chkir, M., Danish, S. M., Höll, J. et al. (2026). Understanding the energy scaling of large language
  model inference across context lengths and attention architectures. arXiv:2608.25096.
- Chung, J.-W., Wu, R., Ma, J. J. y Chowdhury, M. (2026). Where do the Joules go? Diagnosing inference
  energy consumption. arXiv:2601.22076.
- Fahim, M. M. M. y Karim, M. R. (2026). The depth delusion: why Transformers should be wider, not
  deeper. arXiv:2601.20994.
- Finzi, M., Qiu, S., Jiang, Y. et al. (2026). From entropy to epiplexity: rethinking information for
  computationally bounded intelligence. arXiv:2601.03220.
- Hao, S. y Merrill, W. (2026). A theory of training profit-optimal LLMs. arXiv:2605.16430.
- Hoffmann, J. et al. (2022). Training compute-optimal large language models. arXiv:2203.15556.
- Ignatov, D. (2026). A differential theory of quality-resource trade-offs for AI model selection: the
  multiresource frontier and its minimax price. arXiv:2611.23324. Antecedente de un recurso:
  doi:10.2139/ssrn.7683960 (no leído).
- McDonald, J. et al. (2022). Great power, great responsibility: recommendations for reducing energy
  for training language models. arXiv:2205.09646.
- Niu, C., Sencer, B., Zhang, W. et al. (2026). The token-energy law of LLM decode. arXiv:2610.28576.
- Pizzini Cavagna, H., Proia, A., Cesarini, D. et al. (2026). The SIMPLE law for energy cost of LLM
  inference. arXiv:2611.03330.
- Sun, L., Jiang, J., Ding, Y. et al. (2026). Hardware co-design scaling laws via roofline modelling for
  on-device LLMs. arXiv:2602.10377.
- Tian, Z., Krishna Kumar, A. P., Krishnakumar, H. et al. (2025). Attentions under the microscope: a
  comparative study of resource utilization for variants of self-attention. arXiv:2507.07247.
- Vartziotis, T., Kosteli, R., Vartziotis, E. et al. (2026). From tokens to watt-hours: analytical
  energy estimation for LLM inference on modern GPUs. arXiv:2607.26571.
- Zoubeirou a Mayaki, M. (2026). The energy consumption of Transformer fine-tuning: a roofline-inspired
  scaling model. arXiv:2606.23546.

**Retirado, no citar como antecedente:** Lucas (2025), thermodynamic information criterion,
arXiv:2506.04519, retirado por disputa de autoría.

## Bitácora de búsqueda

Todas del 2026-12-12. En OpenAlex se revisaron los 12 primeros por relevancia; en arXiv, los 15
primeros. Los totales de OpenAlex son de texto libre y por eso son grandes.

| Base | Consulta | Total | Qué aportó |
|---|---|---:|---|
| OpenAlex | `"Joule Information Criterion"` | 0 | nombre completo libre |
| OpenAlex | `"JIC" information criterion model selection` | 2,149 | pista del choque |
| OpenAlex | `"Joule shadow price"` | 0 | nombre nuevo libre |
| arXiv | `"Joule shadow price"` | 0 | nombre nuevo libre |
| arXiv | `abs:"JSP" AND abs:"model selection"` | 0 | sin choque en selección de modelos |
| OpenAlex | `"jump information criterion"` | 21 | Xia y Qiu; Zhao et al. |
| OpenAlex | `computationally budgeted model selection oracle inequality` | 9,598 | Agarwal et al. |
| OpenAlex | `minimum description length computational resources bounded decoding time model selection` | 25,315 | Finzi et al. |
| OpenAlex | `prequential description length neural networks model selection` | 469 | Blier; Bornschein |
| OpenAlex | `accuracy latency Pareto frontier convex hull randomized mixture of models expected cost` | 145 | Ignatov |
| OpenAlex | `scaling laws inference cost compute-optimal training energy` | 61,602 | Sardana; SIMPLE |
| OpenAlex | `energy consumption transformer roofline memory traffic model` | 314 | Zoubeirou a Mayaki |
| OpenAlex | `energy per token grouped-query attention context length measurement` | 11,433 | Chkir; Niu |
| OpenAlex | `FlashAttention energy consumption measurement GPU` | 600 | Vartziotis |
| arXiv | `abs:"information criterion" AND abs:energy AND abs:"neural network" AND abs:"model selection"` | 0 | |
| arXiv | `abs:"information criterion" AND abs:"FLOPs"` | 0 | |
| arXiv | `abs:"cost-aware" AND abs:"information criterion"` | 0 | |
| arXiv | `abs:"model selection" AND abs:"computational budget" AND abs:oracle` | 2 | Agarwal et al. |
| arXiv | `abs:"shadow price" AND (abs:"language model" OR abs:"machine learning" OR abs:"neural")` | 11 | precios sombra por consulta, no por modelo |
| arXiv | `abs:"FlashAttention" AND abs:energy` | 18 | solo aceleradores y kernels |
| arXiv | `abs:"energy" AND abs:"grouped-query attention"` | 10 | Chkir |
| arXiv | `abs:"bitsandbytes" AND abs:energy` | 1 | Basta |
| arXiv | `abs:"energy-constrained" AND abs:"neural network" AND abs:compression` | 8 | |
| Web | FlashAttention contra atención estándar en Joules | | Tian et al. |
| Web | selección con presupuesto de energía, multiplicador y número de predicciones | | Moussa |
| Web | arquitectura de Transformer que minimiza la energía de entrenamiento | | Fahim y Karim |
| Semantic Scholar | trabajos que citan arXiv:2301.05287 | 2 | ninguno de aprendizaje automático |

Se omiten unas 30 consultas que no aportaron trabajos nuevos.
