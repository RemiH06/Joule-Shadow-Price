# Joule Shadow Price: elegir modelos con un precio por la energía que gastan

**Lambda R. Heredia**

Borrador del 13 de diciembre de 2026. Código y datos: <https://github.com/RemiH06/Joule-Shadow-Price> · [English version](article.md)

## Resumen

Elegir un modelo por su error deja fuera lo que cuesta entrenarlo y usarlo, y cuando ese costo se toma en cuenta suele medirse en parámetros o en FLOPs. Propongo el Joule Shadow Price (JSP), que suma al riesgo fuera de muestra de cada modelo la energía de su ciclo de vida, en Joules medidos, multiplicada por un precio μ. El precio no se escoge: es la variable dual de un presupuesto de energía declarado. La forma riesgo más precio por costo tiene antecedentes; lo que aporto es usarla con energía medida de entrenamiento y uso, tratar la manera de correr un modelo como un candidato más, y elegir arquitecturas sin entrenarlas para luego entrenarlas y comprobar. En una RTX 3060, cuatro implementaciones de la misma atención gastan hasta 14 veces distinta energía con los mismos FLOPs. Un clasificador ya entrenado cambia 19 veces su energía por predicción según cómo se corra, sin que su error se mueva. Con modelos de lenguaje propios de hasta 85 millones de parámetros, el error y la energía de entrenamiento de seis arquitecturas nuevas se predijeron con 0.023 nats y 5.7 % de error. También muestro dónde el criterio aporta poco y qué tan frágil es la elección. Todo se midió en una sola máquina, y los coeficientes no se trasladan a otra.

## 1. Introducción

Elegir un modelo suele empezar por la pregunta de cuál se equivoca menos, y casi siempre termina ahí también. Cuando alguien sí voltea a ver el costo (porque el presupuesto ya se acabó, o porque el modelo de plano no cabe en la tarjeta), lo común es contar parámetros o FLOPs, que son números cómodos: salen de la arquitectura, no dependen de la máquina y nadie tiene que medir nada. Creo que esa comodidad sale cara. En la tarjeta con la que hice este trabajo, una RTX 3060 de escritorio, FlashAttention (Dao et al., 2022) cuenta 16.7 % más FLOPs que la atención sin fusionar durante el entrenamiento y gasta de tres a cuatro veces menos energía, así que un criterio basado en FLOPs no solamente se queda corto, sino que ordena las dos implementaciones al revés. Yo misma empecé por ahí: la primera versión de este criterio castigaba FLOPs, y su ganador podía cambiar según si los contaba de uno en uno o en millones [apéndice A]. ¿Qué debería pagar entonces un modelo? Lo que propongo es cobrarle los Joules que gasta al entrenarse y al usarse, a un precio que no elijo yo, sino que sale del presupuesto que cada quien declare.

Que los FLOPs no son energía ya se sabe. Chung et al. (2026) lo muestran con 46 modelos, y antes de ellos hay varios trabajos que separan el cómputo del tráfico de memoria. Lo que me interesa es qué hacer con eso al momento de escoger, porque una medición de energía por sí sola tampoco decide nada: si un modelo gasta diez veces más y se equivoca un poco menos, hace falta saber cuánto vale ese poco. Con un presupuesto B en Joules, la programación lineal responde la pregunta sin pedirle su opinión a nadie. La variable dual de la restricción de presupuesto, que en economía se llama precio sombra, dice cuánto bajaría el riesgo si hubiera un Joule más para gastar. Ese número es μ, y con él cada modelo recibe una calificación que se puede comparar:

$$\mathrm{JSP}(m) = \hat r(m) + \mu\,C(m), \qquad C(m) = E_{\text{train}}(m) + N_{\inf}\,e_{\inf}(m).$$

Aquí $\hat r$ es el riesgo por ejemplo en datos que el modelo no vio, $E_{\text{train}}$ los Joules de entrenarlo una vez, $e_{\inf}$ los de cada predicción y $N_{\inf}$ cuántas predicciones se espera hacer.

Esta forma no es nueva y prefiero decirlo desde ahora. Moussa (2023) ya le había sumado a un criterio tipo AIC el costo de cómputo con el multiplicador de un presupuesto, en química computacional. Sardana et al. (2024) ya habían juntado entrenamiento y uso en las leyes de escala, en FLOPs y en dólares. Lo que no encontré publicado, con la reserva de que busqué con método pero no de manera exhaustiva, son estas tres cosas:

1. **El precio como dual de un presupuesto en Joules medidos**, junto con el rango de precios en que cada modelo gana y lo que se pierde por quedarse con uno solo.
2. **El modelo y su manera de correr en la misma comparación.** La precisión numérica, el lote, el tope de potencia y hasta el dispositivo son candidatos, igual que otra arquitectura.
3. **Arquitecturas elegidas en Joules de ciclo de vida sin entrenarlas**, y entrenadas después para ver si la predicción se sostenía.

El resto del texto va en ese orden. La sección 2 revisa de dónde viene cada pieza, la 3 plantea el criterio y la 4 cuenta cómo se mide y se predice la energía. La 5 trae los resultados, primero con clasificadores chicos y después con modelos de lenguaje. La 6 se pregunta qué tanto se le puede creer a la elección, y la 7 junta lo que este trabajo no puede decir.

## 2. Trabajo relacionado

**Cobrar el cómputo al elegir modelo.** El antecedente más directo es Moussa (2023). Para elegir entre modelos de simulación atómica suma el ajuste, una penalización por parámetros (la de Akaike o la de Takeuchi) y un término γ(t − t₀), donde t es el tiempo de CPU de aplicar el modelo y γ el multiplicador de un presupuesto de cómputo. También sortea entre dos modelos para cumplir el presupuesto justo y usa la envolvente convexa, que son dos ideas que van a aparecer aquí. JSP se separa en que el riesgo se mide fuera de muestra y no lleva término de parámetros, en que el costo son Joules medidos, y en que entrenar también se cobra. Hasta donde pude revisar, a ese artículo solo lo citan dos trabajos, ambos de química.

Ignatov (2026, preprint de noviembre) es lo más cercano en aprendizaje automático. Minimiza ln ε + λ ln C, con ε el error y C el costo, y demuestra que solo los vértices de la envolvente pueden ganar. Además exige que la regla no dependa de las unidades, y muestra lo que pasa si no se cumple: al pasar de GFLOP a MFLOP, la razón entre precisión y logaritmo del costo cambia de ganador en 94 de 96 fronteras. La diferencia está en la pregunta. Ignatov supone que nadie declaró un presupuesto y deduce un precio razonable de la forma de la frontera; yo pido el presupuesto y el uso, y calculo qué conviene con ellos. En la sección 5.1 comparo las dos respuestas, porque no siempre son distintas.

Agarwal et al. (2012) también trabajan con un cómputo limitado, pero lo reparten durante la búsqueda. Yang et al. (2019) usan la variable dual de un presupuesto de energía para comprimir una red, que es el mismo mecanismo puesto a resolver otra cosa.

**Mezclar modelos.** La geometría de todo esto es vieja: Provost y Fawcett (2001) comparaban clasificadores con la envolvente convexa de la curva ROC cuando los costos eran inciertos. En modelos de lenguaje, RouterBench (Hu et al., 2024) pone costo y calidad en un plano y mezcla modelos al azar sobre la envolvente, aunque solo cuenta el costo de uso. Khosravi y Huo (2026, preprint) asignan un modelo a cada tipo de trabajo con un presupuesto y calificaciones inciertas, sin energía ni entrenamiento. Wan et al. (2026) también hablan de un precio sombra, en su caso para decidir cuánto debe razonar un modelo en cada consulta; el nombre se parece, la decisión es otra.

**El código más corto con cómputo limitado.** Que el riesgo vaya sin penalización por parámetros se puede leer como compresión de datos [sección 3.2]. Finzi et al. (2026, preprint) definen el código más corto entre los programas que corren en un tiempo acotado, y su tiempo paga repetir el entrenamiento y evaluar los datos, que es casi la restricción que uso yo, con FLOPs donde van mis Joules. Ellos además pagan la descripción del modelo y no le ponen precio al tiempo. Blier y Ollivier (2018) y Bornschein et al. (2020, 2022) ya habían usado códigos predictivos para evaluar y elegir redes.

**Arquitectura y uso.** Sardana et al. (2024) buscan el tamaño y los datos que minimizan entrenamiento más uso a una calidad fija, y encuentran que con mucho uso conviene entrenar modelos más chicos por más tiempo. Bian et al. (2025, 2026) y Sun et al. (2026, preprint) meten la forma del modelo a la ley de escala (profundidad, ancho, cabezas compartidas) y eligen por latencia o rendimiento. Es una línea más avanzada que la mía en un punto concreto, porque su ley distingue un modelo ancho de uno profundo cuando los dos tienen el mismo número de parámetros. Chen et al. (2025) eligen tamaño y agrupamiento de cabezas según la longitud del contexto, en FLOPs y memoria. D'Ambrosia et al. (2026) sí ponen error de generalización y energía en la misma fórmula, para regresión lineal de un parámetro, con el límite de Landauer como energía y con un precio que viene de fuera.

**Modelos físicos de energía.** Sumar cómputo y memoria, cada uno con su coeficiente, es terreno común. Zoubeirou a Mayaki (2026) lo hace para el ajuste fino de Transformers; Vartziotis et al. (2026), con constantes de la literatura, y Niu et al. (2026), con los bytes activos y el tiempo. SIMPLE (Pizzini Cavagna et al., 2026) llega a 12 % de error en 13 modelos sobre una H100, y reporta que FLOPs y memoria solos se quedan en 39 %, que es un aviso de que falta algo. Todos ellos son preprints y casi todos miden tarjetas de centro de datos.

**Desempatar.** La regla que uso para los empates [sección 6] tampoco es mía. Es la regla modificada de un error estándar de Yates et al. (2021), y Kohyarnejadfard y Reavie (2026, preprint) ya desempatan por costo, en segundos de cómputo.

| Trabajo | Qué comparte con JSP | Qué cambia |
|---|---|---|
| Moussa 2023 | criterio + multiplicador × cómputo, mezcla al azar, envolvente | tiempo de CPU; penaliza parámetros; no cobra entrenar |
| Ignatov 2026 | solo ganan los vértices; no depende de unidades | costo en logaritmo; precio deducido de la frontera, sin presupuesto |
| Yang et al. 2019 | dual de un presupuesto de energía | comprime una red; solo inferencia |
| Sardana et al. 2024 | entrenamiento + uso | FLOPs y dólares, a calidad fija |
| Hu et al. 2024 | envolvente y mezcla de modelos | solo costo de uso |
| Khosravi y Huo 2026 | presupuesto con evaluación incierta | asignación entera; sin energía ni entrenamiento |
| Finzi et al. 2026 | código más corto con cómputo acotado | FLOPs; paga describir el modelo; no le pone precio al tiempo |
| Bian et al. 2025, 2026; Sun et al. 2026 | arquitectura elegida con una ley de escala | latencia o rendimiento; su ley sí ve la forma |
| D'Ambrosia et al. 2026 | generalización y energía en una fórmula | regresión lineal, energía teórica, precio externo |

## 3. El criterio

### 3.1 Del presupuesto al precio

Hay m candidatos ya evaluados. Del candidato i se conocen su riesgo $\hat r_i$, medido en datos de validación, y su costo $C_i$ en Joules. Quien va a usar el modelo declara un presupuesto B. El problema sería escoger el menor riesgo entre los que caben, pero resuelto así no da ningún precio. La versión que sí lo da permite repartir: se le asigna a cada candidato un peso $w_i$ y se resuelve

$$\min_{w}\ \sum_i w_i\,\hat r_i \quad\text{sujeto a}\quad \sum_i w_i\,C_i \le B,\qquad \sum_i w_i = 1,\qquad w \ge 0.$$

Es un programa lineal chico que cualquier librería resuelve en milisegundos (uso HiGHS por medio de SciPy), y μ es la variable dual de la primera restricción. Se mide en nats por ejemplo por Joule. En uno de los conjuntos de datos que uso, con B = 20 J, vale 0.00061: un Joule más de presupuesto compraría unas seis diezmilésimas de nat. Si el presupuesto sobra, μ vale cero, porque un Joule extra no compra nada, y JSP se reduce a elegir el menor riesgo. De ahí que no haga falta un caso aparte para cuando la energía no importa.

### 3.2 Por qué el riesgo va sin término de parámetros

AIC (Akaike, 1974) y BIC castigan parámetros porque trabajan con el ajuste sobre los mismos datos con que se entrenó, que siempre es optimista. En validación ese optimismo no está, y sumar 2k sería cobrarlo dos veces. (La primera versión de JSP lo hacía, y en redes el término se comía a todos los demás.)

Hay otra manera de llegar a lo mismo. La pérdida logarítmica de un modelo sobre un dato es la longitud, en nats, del código con que ese modelo lo comprimiría. El principio de mínima longitud de descripción predictivo (Rissanen, 1984; Dawid, 1984) codifica cada dato con lo aprendido de los anteriores, y quien decodifica reconstruye el modelo repitiendo el entrenamiento, así que nunca hace falta enviar los parámetros. Entrenar y luego validar es la versión por bloques de ese código. Lo interesante es que el decodificador sí paga algo: tiene que entrenar una vez y evaluar el modelo en cada predicción, que es justo $E_{\text{train}} + N_{\inf}\,e_{\inf}$. Visto así, JSP busca el código más corto cuyo decodificador cabe en el presupuesto. Es una lectura y no una descripción de lo que pasa en la práctica, donde uno entrena una vez y copia los pesos, pero explica por qué el riesgo va solo y por qué el costo entra lineal y no en logaritmo, como en la complejidad Kt de Levin (1984), donde lo que se paga es encontrar el programa.

### 3.3 Quién puede ganar

Al poner los candidatos en un plano de costo contra riesgo, la recta de pendiente −μ que los toca por debajo señala al ganador. De ahí sale que solo pueden ganar los vértices de la envolvente convexa inferior. Un modelo que no esté en ella puede ser el mejor dentro de su rango de energía y aun así no ganar con ningún precio.

![Energía contra riesgo de los candidatos de smoking, con la envolvente convexa, el presupuesto de 20 J y la brecha de dualidad](figuras/fig1.svg)

**Figura 1.** Cómo sale el precio, con los modelos de smoking. Solo ganan los de la envolvente. La recta que toca a mlp52 y mlp26 tiene pendiente −μ, y la barra naranja es lo que se pierde por elegir un solo modelo en vez de la mezcla. Se recorta en 100 J; quedan fuera los modelos más caros y los de mayor r̂.

Cuatro propiedades se usan en el resto del texto, y sus pruebas están en el apéndice B:

- **Cada vértice gana en un intervalo de precios**, delimitado por las pendientes hacia sus vecinos. Un intervalo ancho es una elección que aguanta cambios de presupuesto. Uno angosto avisa que el modelo casi empata con el de al lado.
- **Hay una brecha entre la mezcla y el modelo único.** El programa lineal puede repartir entre dos modelos y quien va a desplegar uno solo no. La diferencia es la brecha de dualidad: vale cero si B cae justo en un vértice de la envolvente o si sobra, y es positiva en medio, aunque la frontera se vea perfectamente convexa.
- **Entrenamiento y uso se cruzan.** Dos modelos cuestan lo mismo en $N^* = (E_b - E_a)/(e_a - e_b)$ predicciones. Antes de ese punto gana el barato de entrenar y después el barato de usar.
- **Las unidades no importan.** Pasar de J a mJ, o de nats a bits, reescala μ y deja intacta la elección.

Hay un detalle de la figura 1 que es fácil pasar por alto. Con B entre dos vértices, que es lo normal, μ es exactamente la inclinación del segmento que los une, y los dos empatan en JSP. El criterio por sí solo no decide entre ellos. Lo que decide es el presupuesto, porque uno de los dos no cabe, y por eso conviene reportar siempre el precio junto con la brecha y no nada más el nombre del ganador.

### 3.4 Varios recursos

Con K recursos, cada uno con su presupuesto, el mismo razonamiento da $\mathrm{JSP} = \hat r + \sum_k \mu_k C_k$, con un precio por recurso en sus propias unidades. Sirve, por ejemplo, para separar la energía de entrenar de la de usar cuando las paga gente distinta (Yun et al., 2024, ya usan dos presupuestos así en modelos de expertos, sin precios). Los límites que no se acumulan, como la memoria de la tarjeta, no llevan precio: un modelo que no cabe no se puede correr ni una vez, y se descarta antes. En lo que sigue uso un solo recurso.

## 4. Medir y predecir la energía

### 4.1 Cómo se midió

Todo se midió en la misma computadora de escritorio, con una RTX 3060 de 12 GB y un Ryzen 7 5700X. La tarjeta trae un contador que acumula los Joules consumidos, y la energía de una tarea es la diferencia entre dos lecturas. Suena directo y no lo es tanto. El contador se actualiza cada 100 ms, así que una tarea corta es casi puro error de redondeo, y una tarjeta fría gasta distinto que una caliente: el mismo clasificador llegó a medir entre 3.7 y 13 J según cómo estuviera el reloj de la GPU en ese momento.

El protocolo que quedó fue calentar medio segundo, repetir la tarea dentro de una ventana de al menos dos segundos y dividir entre las repeticiones. Cada punto se midió varias veces, rotando el orden para que la temperatura no favoreciera a nadie, y con los demás procesos de la tarjeta en pausa. Con eso la variación entre repeticiones quedó entre 0.1 y 4.6 % en el experimento de atención, y más arriba (hasta 16 %) cuando se procesa un solo ejemplo a la vez. La energía del CPU se sumó a partir de los experimentos con modelos de lenguaje, leyendo el contador del paquete.

Distingo dos cifras. La energía **total** es la que marca el contador. La **dinámica** le resta lo que la máquina habría gastado en reposo durante ese tiempo. Para elegir uso la total, porque el reposo también se paga, y uso la dinámica cuando quiero comparar implementaciones. Cuál de las dos se use puede cambiar la elección [sección 5.3], por lo que hay que decirlo.

### 4.2 Los mismos FLOPs, otra energía

La atención es el mejor lugar para ver el problema, porque se puede calcular lo mismo de varias maneras. Comparé cuatro implementaciones, con secuencias de 512 a 4,096 tokens. En inferencia, las cuatro hacen exactamente los mismos FLOPs. FlashAttention gasta de 77 a 82 % menos energía dinámica que la atención sin fusionar, y hasta 14 veces menos que la implementación de referencia de PyTorch, que sube los puntajes a 32 bits.

![Energía dinámica contra FLOPs por secuencia en cuatro implementaciones de la atención, en inferencia y en entrenamiento](figuras/fig2.svg)

**Figura 2.** La misma atención con cuatro implementaciones, de 512 a 4,096 tokens, en escala logarítmica. Con los mismos FLOPs en inferencia, la energía cambia más de 10 veces entre PyTorch math (que calcula en fp32) y FlashAttention. El punto más largo de PyTorch math al entrenar no se midió.

Al entrenar, FlashAttention recalcula la matriz de puntajes en vez de leerla de la memoria. Por eso cuenta 16.7 % más FLOPs, y aun así gasta de 66 a 74 % menos. La potencia casi no cambia entre implementaciones (entre 145 y 170 W en casi todos los puntos), lo que cambia es el tiempo, y el tiempo sigue a la memoria. Ni siquiera la memoria pico lo explica: FlashAttention y la versión eficiente en memoria ocupan lo mismo y hacen las mismas operaciones, y la segunda gasta de 1.4 a 1.9 veces más.

Tian et al. (2025) midieron modelos completos en una RTX 4090 y el ahorro fue de 23 % en GPT-2 y de 40 % en ModernBERT. No hay contradicción, porque aquí la atención está aislada y en un modelo entero se diluye entre todo lo demás. Sí queda una diferencia que no pude resolver: ellos reportan menos FLOPs con FlashAttention y yo cuento más al entrenar, y su texto no dice cómo los cuentan.

### 4.3 Predecir sin medir

Medir cada candidato es caro, y con modelos de lenguaje es justo lo que no se puede pagar. La alternativa es un modelo físico que sume lo que se cuenta, con un coeficiente por cada cosa:

$$E = e_{\text{flop}}\cdot\text{FLOPs} + e_{\text{byte}}\cdot\text{bytes} + e_{\text{op}}\cdot\text{operaciones}.$$

Los bytes son los que cada operación lee y escribe, calculados con una herramienta que intercepta las llamadas de PyTorch, sin contadores de hardware (el driver no me dio permiso de usarlos). El tercer término cobra por cada operación que el CPU manda a la tarjeta. Con 54 configuraciones de atención y de un clasificador de texto, los FLOPs solos se equivocan 50 % al predecir una configuración que el ajuste no vio. Con bytes el error baja a 25 %, y con operaciones a 17 %.

![Error relativo medio del modelo físico con FLOPs, con bytes y con operaciones, en tres conjuntos de medidas](figuras/fig3.svg)

**Figura 3.** Error al predecir la energía de algo que el ajuste no vio. En el LLM se usan tal cual los coeficientes ajustados con la atención y bert-mini, y ahí cobrar por operación empeora: de 32 a 49 %. Reajustado en las arquitecturas propias, baja a 7 %.

La barra de en medio de la figura 3 es la que más me importa enseñar. Usé esos mismos coeficientes, sin reajustar nada, para predecir un modelo de lenguaje, y ahí el término por operación estorba: con FLOPs y bytes el error es de 32 %, y al agregarlo sube a 49 %. La razón es que ese término no describe a la tarjeta. Es el tiempo que la GPU pasa encendida esperando a que el CPU le mande trabajo, y eso depende del software que esté en medio. Los bytes ayudaron las tres veces. El cobro por operación ayuda mucho cuando se reajusta para el software que se va a usar (en las arquitecturas de la sección 5.4 baja el error de 46 a 7 %), y no hay que llevárselo de un lugar a otro.

Los coeficientes tampoco deben leerse como la energía de una operación dentro del chip. Salieron 6 pJ por FLOP en 16 bits y 517 pJ por byte, que es unas 8 veces más por FLOP de lo que Horowitz (2014) reporta para la pura aritmética, porque aquí cada coeficiente carga con todo lo que gasta la tarjeta alrededor de esa operación.

Hay además un costo que ningún conteo ve. Bajarle el tope de potencia a la tarjeta, de 170 a 100 W, reduce la energía por predicción de 28 a 31 % a cambio de 13 a 21 % más de tiempo. Los FLOPs, los bytes, las operaciones y la salida son idénticos. Es el argumento más fuerte que tengo a favor de medir: el modelo físico sirve para descartar candidatos antes de probarlos y para explicar lo que se midió, y la decisión final debería apoyarse en la medición siempre que se pueda.

## 5. Resultados

### 5.1 JSP contra otras reglas, con los mismos candidatos

La primera pregunta es si JSP elige algo distinto de lo que ya se usa. Para contestarla tomé dos problemas de clasificación con 100 candidatos cada uno, encontrados con una búsqueda automática de hiperparámetros. El primero, *smoking*, predice si una persona fuma a partir de datos clínicos (55,692 registros) con regresiones logísticas y redes chicas. El segundo, *IMDb* (Maas et al., 2011), predice si una reseña de película es positiva, con regresiones y redes sobre conteos de palabras, y con Transformers preentrenados que se ajustan a la tarea. De cada candidato se midió la energía de entrenamiento, y aquí $N_{\inf}$ es cero, o sea que solo se cobra entrenar.

Todas las reglas ven los mismos candidatos y eligen con los datos de validación. Los modelos que se llevaron a prueba se reentrenaron y se evaluaron aparte. Los nombres indican la familia y el número de intento: *log* son regresiones logísticas, *mlp* redes y *tra* Transformers.

<!-- tabla-reglas: la escribe articulo/tabla.py -->

**smoking, B = 20 J** (μ = 0.00061 nats por J)

| Regla | Elige | r̂ | E_train (J) | ¿Cabe? | Accuracy | Accuracy en prueba |
|---|---|---|---|---|---|---|
| Menor riesgo | mlp0 | 0.452 | 187.3 | no | 0.765 | 0.766 |
| Mejor accuracy | mlp33 | 0.456 | 88.2 | no | 0.767 | 0.762 |
| AIC (solo logísticas) | log2 | 0.477 | 700.0 | no | 0.762 | 0.764 |
| BIC (solo logísticas) | log32 | 0.467 | 19.4 | sí | 0.754 | sin medir |
| Accuracy / log₁₀ C, en J | log31 | 0.474 | 4.1 | sí | 0.737 | sin medir |
| Accuracy / log₁₀ C, en mJ | log31 | 0.474 | 4.1 | sí | 0.737 | sin medir |
| Precio minimax de Ignatov | log31 | 0.474 | 4.1 | sí | 0.737 | sin medir |
| Menor riesgo que cabe en B | mlp51 | 0.463 | 17.7 | sí | 0.754 | 0.759 |
| JSP, con regla de empate | mlp52 | 0.465 | 9.4 | sí | 0.747 | 0.754 |
| JSP, mezcla del LP | 0.91 mlp26 + 0.09 mlp52 | 0.459 | 20.0 | sí | no aplica | no aplica |

**IMDb, B = 30 J** (μ = 0.0019 nats por J)

| Regla | Elige | r̂ | E_train (J) | ¿Cabe? | Accuracy | Accuracy en prueba |
|---|---|---|---|---|---|---|
| Menor riesgo | mlp16 | 0.228 | 106.3 | no | 0.910 | 0.905 |
| Mejor accuracy | tra10 | 0.241 | 27,813.9 | no | 0.917 | 0.911 |
| AIC (solo logísticas) | log3 | 0.373 | 201.3 | no | 0.861 | 0.866 |
| BIC (solo logísticas) | log26 | 0.353 | 34.6 | no | 0.864 | sin medir |
| Accuracy / log₁₀ C, en J | log21 | 0.693 | 6.1 | sí | 0.734 | sin medir |
| Accuracy / log₁₀ C, en mJ | mlp35 | 0.283 | 9.5 | sí | 0.878 | 0.885 |
| Precio minimax de Ignatov | mlp35 | 0.283 | 9.5 | sí | 0.878 | 0.885 |
| Menor riesgo que cabe en B | mlp13 | 0.282 | 14.9 | sí | 0.881 | 0.886 |
| JSP, con regla de empate | mlp35 | 0.283 | 9.5 | sí | 0.878 | 0.885 |
| JSP, mezcla del LP | 0.19 mlp35 + 0.81 mlp37 | 0.244 | 30.0 | sí | no aplica | no aplica |

<!-- fin tabla-reglas -->

AIC y BIC van solo con las logísticas porque necesitan los grados de libertad, que en una regresión con penalización L1 son los coeficientes distintos de cero (Zou et al., 2007) y en una red nadie sabe bien cuáles son. El precio de Ignatov lo calculé con una implementación propia de su definición, sin contrastarla con su paquete.

Contra la regla más común, quedarse con la mejor accuracy, la diferencia es grande. En smoking, JSP baja en prueba de 0.762 a 0.754 y gasta unas 9 veces menos energía. En IMDb baja de 0.911 a 0.885 con cerca de 2,700 veces menos, porque la mejor accuracy la tiene un Transformer y JSP se queda con una red sobre conteos de palabras. ¿Vale la pena perder dos puntos y medio por eso? No hay respuesta general, y es precisamente lo que el presupuesto obliga a declarar.

Contra las reglas que ya toman en cuenta la energía, la ventaja es mucho menor, y hay tres cosas que reconocer:

1. **El menor riesgo que cabe en B queda muy cerca.** JSP gasta 47 % menos en smoking y 36 % menos en IMDb por una diferencia de 0.001 a 0.002 nats, y ese ahorro lo consigue la regla de empate [sección 6], que elige el más barato entre los que no se distinguen. No lo consigue μ. Lo que μ agrega es información que la otra regla no da: el precio, la mezcla y la brecha, que es de 0.005 nats en smoking y de 0.038 en IMDb. En el segundo caso la brecha está diciendo que con un presupuesto apenas más grande (mlp37 cuesta 34.8 J) el riesgo bajaría bastante.
2. **En IMDb, Ignatov elige el mismo modelo sin pedir presupuesto.** En smoking no, su regla se va hasta 4.1 J y cede 0.009 nats más. Si de verdad nadie puede declarar un presupuesto, creo que su regla es una opción razonable.
3. **BIC cae dentro del presupuesto en smoking**, por castigar parámetros y no por ver la energía. AIC, en el mismo problema, elige un modelo de 700 J.

La tabla también muestra la falla de las unidades. La razón entre accuracy y logaritmo del costo escoge log21 en IMDb si el costo va en Joules, y mlp35 si va en milijoules. Es el mismo modelo, la misma medición y otro ganador.

Hay un resultado de IMDb que conviene contar completo, porque va en contra de JSP. En validación, tres versiones de DistilBERT (Sanh et al., 2019) empatan con la mejor red sobre conteos de palabras (mlp16) gastando 130 veces más energía, y la regla elige la red. En prueba, la versión de DistilBERT que se llevó hasta ahí sí resultó mejor, 0.912 contra 0.905 de accuracy. Los 5,000 ejemplos de validación no alcanzaban a separarlos. Si esos siete puntos por cada mil justifican 130 veces la energía es otra pregunta que el criterio regresa en forma de precio.

### 5.2 La misma red, corrida de otra forma

Un modelo ya entrenado todavía se puede correr de muchas maneras. Tomé bert-mini (Turc et al., 2019), un clasificador de 11 millones de parámetros ajustado a IMDb, y probé tres precisiones, dos implementaciones de la atención, tres tamaños de lote y tres topes de potencia. Son 54 combinaciones con los mismos pesos.

El riesgo se mueve menos de 0.0001 nats entre todas. La energía por predicción va de 15 a 284 mJ, que son 19 veces. Con lotes de 256, pasar de 32 a 16 bits la divide entre tres, y la atención fusionada quita de 14 a 32 % adicional. Procesar las reseñas de una en una, en vez de 256, la multiplica entre 4 y 10 veces, porque la tarjeta se queda esperando al CPU. El tope de potencia ya se comentó [sección 4.3]. McDonald et al. (2022) vieron algo parecido al entrenar, 15 % menos energía con poco tiempo extra.

Para JSP no hay que hacer nada especial: cada combinación es un candidato con su riesgo y su costo. Con un millón de predicciones, los vértices de la envolvente son las tres precisiones con atención fusionada, lote de 256 y tope de 100 W, y cualquiera de las dos de 16 bits cuesta 15 veces menos que correr el modelo de la manera ingenua (32 bits, un ejemplo a la vez, sin tope).

¿Desde cuándo importa? Con pocas predicciones domina el entrenamiento, que es igual para las 54. El punto donde la inferencia lo alcanza es $E_{\text{train}}/e_{\inf}$, unas 300 mil predicciones con la mejor combinación y apenas 15 mil con la ingenua. Pasado eso, la forma de correr el modelo pesa más que haberlo entrenado.

### 5.3 Modelos de lenguaje: tamaño, ajuste fino, cuantización y dispositivo

Con modelos de lenguaje la fórmula se queda igual y cambian las unidades. El riesgo va en nats por token, y el uso en tokens. Usé Qwen2.5 (Qwen et al., 2024) de 0.5 y 1.5 mil millones de parámetros, sin ajustar o ajustados con LoRA (Hu et al., 2021) a 1,000 y 8,000 reseñas de IMDb, y en tres formatos: 16 bits (bf16), 8 bits (int8; Dettmers et al., 2022) y 4 bits (nf4; Dettmers et al., 2023), estos dos con bitsandbytes. El preentrenamiento no se cobra porque quien descarga un modelo ya no puede decidir sobre ese gasto.

Lo primero que salta es que la energía por token depende más de cómo se usa el modelo que de cuál modelo es. Generar texto de una conversación a la vez cuesta entre 140 y 380 veces lo que cuesta leerlo, por token y contando solo la GPU. Atender 16 conversaciones juntas baja el costo de generar de 11 a 14 veces. Chkir et al. (2026) miden lo mismo en dirección, de 80 a 87 % menos al pasar de 1 a 8. Decir "voy a generar un millón de tokens" no basta entonces para declarar el uso, hace falta decir también cómo se van a servir.

![Joules por token de un LLM al leer y al escribir, separando GPU y CPU, en cinco configuraciones](figuras/fig4.svg)

**Figura 4.** Joules por token de Qwen2.5, con el gasto en reposo incluido. Cada panel tiene su propia escala: entre leer y escribir uno a la vez hay cientos de veces. Al escribir en GPU, el CPU pone cerca de la mitad del gasto o más.

Lo segundo fue una corrección a mi propio experimento. La primera medición solo veía la GPU, como casi todos los trabajos citados. Cuando agregué el CPU resultó que pone de 46 a 76 % de la energía al generar, y que lo medido antes se quedaba corto de 2 a 4.5 veces. Creo que esto cambia cómo hay que leer las cifras publicadas (incluidas las mías): qué se midió importa más que qué tan fino es el modelo que lo predice.

Con eso, estos son los hallazgos:

- **El tamaño se paga con el uso.** Si no se va a generar nada, el modelo grande sin ajustar es gratis y le gana a toda la familia chica. El chico entra a la envolvente cuando el uso crece, desde unas decenas de miles de tokens con lotes de 16.
- **El ajuste fino tarda en amortizarse.** Su energía equivale a la de generar entre 77 mil y 920 mil tokens en lotes de 16, según el tamaño del modelo y cuántas reseñas vio (contando solo GPU).
- **El CPU compite.** Generando de uno en uno, el modelo chico gasta 4.76 J por token en el CPU y 4.89 en la GPU, una diferencia que cabe en el ruido. Con 16 a la vez, la GPU gasta cuatro veces menos, y al leer, 19 veces menos. Con los mismos pesos no hay un número de tokens en que convenga cambiar de uno a otro, lo que decide es la forma de servir.
- **int8 no entra nunca a la envolvente** si se cuenta la energía total. Al generar gasta en la GPU de 2 a 2.8 veces lo que bf16, y se equivoca un poco más. nf4 solo ahorra con el modelo grande y generando de uno en uno.

El resultado de int8 choca con Basta (2026), que pone esa misma librería entre lo más eficiente. Su punto de comparación es el modelo en 32 bits, el mío es en 16, y sus modelos son más grandes, hasta 14 mil millones de parámetros. Eso explica una parte, no sé si toda. Lo que puedo sostener es más angosto: contra 16 bits, con modelos chicos y en esta tarjeta, int8 de bitsandbytes no conviene. También aquí cuenta la contabilidad, porque si solo se mira la energía dinámica de la GPU, al generar de uno en uno int8 sí entra a la envolvente: gasta poco por encima del reposo, pero durante cinco veces más tiempo.

Con los LLMs la mezcla del programa lineal deja de ser una abstracción. Entre el modelo de 0.5 y el de 1.5 hay un hueco grande, y con un presupuesto que cae en medio la brecha llega a 0.118 nats por token, contando solo la GPU. Mandar 52 % de los tokens al chico y 48 % al grande la cierra casi entera, y cuesta 3.3 % más que el presupuesto porque hay que pagar los dos ajustes. Eso es un enrutador, y la brecha dice por adelantado si vale la pena construirlo.

### 5.4 Elegir arquitectura sin entrenarla

Hasta aquí cada candidato se entrenó y se midió. Al diseñar un modelo de lenguaje desde cero eso no se puede, entrenar a todos los candidatos para escoger al más barato es gastarse el presupuesto varias veces. La idea de esta sección es predecir el riesgo y la energía de arquitecturas que no existen, elegir con JSP, y entonces sí entrenar lo elegido.

Entrené 15 modelos tipo Llama, de 0.8 a 25 millones de parámetros, con 25, 75 y 200 millones de tokens de TinyStories (Eldan y Li, 2023; cuentos infantiles sintéticos), y cuatro más con cabezas de atención compartidas (GQA). Con ellos ajusté dos cosas. Una es una ley de escala con la forma de Hoffmann et al. (2022), que predice el riesgo a partir del número de parámetros N y de tokens D:

$$\hat r(N, D) = 0.554 + \frac{4.63}{N^{0.102}} + \frac{1.32\times10^5}{D^{0.706}}.$$

La otra son los modelos de energía de la sección 4.3, con un término por paso y por capa para el entrenamiento. En corridas que el ajuste no vio, el riesgo se predice con 0.031 nats de error, la energía de entrenar con 3.7 % y la de usar con 5 a 8 %. Los FLOPs solos se equivocan 30 % al entrenar y 66 % al usar.

Con eso se puede simular la elección. Para 45 combinaciones de uso, régimen y presupuesto comparé lo que JSP elige con valores predichos contra lo que elige con los medidos, y coinciden en 31. De los 14 fallos, la mitad escogió algo que cabía y era peor, por 0.03 a 0.23 nats, y la otra mitad se pasó del presupuesto, a lo más por 10 %.

Después vino la prueba que me interesaba. JSP pidió corridas que nadie había hecho, y entrené seis, la mayor con 85 millones de parámetros, 3.4 veces el máximo con que se ajustó la ley.

![Riesgo y energía de entrenamiento predichos contra medidos en seis arquitecturas](figuras/fig5.svg)

**Figura 5.** Seis arquitecturas predichas antes de entrenarlas. En r̂, casi todos los puntos quedan un poco arriba de la diagonal: la ley es algo pesimista. En energía, contar solo FLOPs se pasa 56 % en el modelo de 85M.

El riesgo se predijo con 0.023 nats de error medio y la energía de entrenamiento con 5.7 %. Con FLOPs solos el error de energía es de 20 %, y al modelo más grande le cobran 56 % de más, así que una elección basada en ellos lo habría descartado por un gasto que no tiene. La energía de uso de cuatro arquitecturas nuevas se predijo con 3.6 a 7.1 % de error, según el régimen. Medir dos veces las mismas arquitecturas en noches distintas da una variación de 5.8 %, de modo que un modelo más fino ya no se podría distinguir de este.

¿Acertó entonces la elección? A medias. De las dos que se pueden comprobar, la de 91 kJ resultó ser un vértice de la envolvente medida, pero gastó 91.6, y con el presupuesto estricto no cabe por 0.7 %. La de 186 kJ quedó empatada con su rival (0.001 nats de diferencia), las dos se pasaron y la rival era más barata. Lo que saco de ahí es que con un error de energía de 4 a 7 % no se puede elegir justo en el borde del presupuesto, hay que dejar margen, y que la salida útil es el grupo de arquitecturas empatadas más que un nombre.

**Cabezas compartidas.** GQA (Ainslie et al., 2023) es un buen caso para ver qué tan lejos llega cada conteo. Al generar con contexto largo (960 tokens) baja los FLOPs de 7 a 10 % y los bytes de 62 a 85 %, y la energía medida en dos noches baja de 11 a 41 % en los modelos de 8 capas (en uno de 4 capas casi no hay ahorro). Los FLOPs casi no lo ven y los bytes lo exageran, porque el número de operaciones y el trabajo del CPU se quedan iguales. Con contexto corto el signo cambia de una noche a otra y no hay efecto que reportar. En riesgo cuesta entre nada y 0.009 nats. Chkir et al. (2026) encuentran lo mismo por otro lado: al pasar de 128 a 1,800 tokens, la energía por token sube 17 a 18 % en dos modelos sin cabezas compartidas y 3.6 % en uno que las comparte. Chen et al. (2025), contando FLOPs y memoria, también recomiendan menos atención cuando el contexto es largo.

**Lo que esta ley no ve.** Depende solo del número de parámetros y de tokens, y a igual tamaño no distingue un modelo ancho de uno profundo. La energía sí cobra cada capa, así que si se deja elegir con libertad, JSP se va siempre a lo menos profundo posible. Tuve que limitar la proporción entre ancho y profundidad a lo que se había medido. Bian et al. y Sun et al. resuelven eso con leyes que sí incluyen la forma, y es lo primero que habría que tomarles.

## 6. Qué tanto creerle a la elección

Todo lo anterior compara números que tienen ruido. El riesgo depende de qué ejemplos cayeron en validación y de la semilla con que se entrenó, la energía cambia entre mediciones, y el uso futuro es una suposición. Si el segundo lugar queda a una diezmilésima del primero, anunciar un ganador es engañoso.

**Empates.** Todos los modelos se evalúan en los mismos ejemplos, así que la diferencia entre dos se puede estimar ejemplo por ejemplo, y su error es de 3 a 5 veces menor que el de cada riesgo por separado. Considero que un candidato empata con el ganador cuando su JSP queda a no más de un error estándar de esa diferencia, y entre los que empatan me quedo con el más barato. Es la regla modificada de Yates et al. (2021), aplicada al riesgo más el precio de la energía. Cede un poco de riesgo a propósito, y Chen y Yang (2021) muestran que este tipo de regla suele predecir peor que tomar el mínimo. Lo acepto porque esa es la postura del criterio: si la diferencia no se distingue del ruido, que decida la energía.

Un error estándar es una tolerancia y no una garantía. Para medir la distancia calculé el conjunto de confianza de Hansen et al. (2011), que contiene al mejor modelo con 95 % de confianza. Sin cobrar energía, en IMDb las dos cosas coinciden, cuatro modelos empatan y son los mismos cuatro que no se pueden descartar. En smoking empatan dos, pero no se pueden descartar quince.

**Repetir la elección.** Remuestreé los datos de validación mil veces, junto con el ruido de la energía, y resolví el problema completo en cada una.

![Porcentaje de remuestras en que cada modelo es el mejor que cabe en el presupuesto, en smoking y en IMDb](figuras/fig6.svg)

**Figura 6.** Con qué frecuencia es cada modelo el de menor riesgo que cabe en B, en 1,000 remuestras. También se mueve la energía, dentro de lo que varió al repetir la medición: por eso ganan a veces modelos de 21 J con B = 20 J. Se omiten los que ganan menos del 2 %.

En smoking, el modelo único que cabía en el presupuesto vuelve a ganar solo 28 % de las veces. μ también se mueve, entre 0.00009 y 0.00078 nats por J en el intervalo de 90 %, porque la frontera es casi plana y la pendiente depende de qué vecinos tocaron. En IMDb, con una frontera más curva, μ va de 0.0016 a 0.0022. La envolvente aguanta mejor que el ganador: mlp52, el que elige JSP en smoking, aparece en ella 86 % de las veces, y el modelo único que cabía, menos de 1 %.

Entrenar con otra semilla mueve el riesgo más o menos lo mismo que cambiar la muestra de validación, y en estos datos no alteró ningún empate.

**El uso futuro.** Bian et al. (2026) critican que Sardana et al. pidan estimar cuántos tokens va a generar un modelo en toda su vida, y lo llaman impráctico. La crítica me toca igual. Mi respuesta es que no hace falta conocer $N_{\inf}$, basta con declarar qué se sabe de él y qué tan grave es pasarse. Como el costo crece en línea recta con el uso, las tres maneras usuales de tratar la incertidumbre se reducen al mismo programa lineal con otro número adentro [apéndice B]: la media, si el presupuesto es blando; un cuantil alto, si es duro; o un máximo, si existe un tope de verdad. La diferencia no es menor. En smoking, con un presupuesto de 300 J y el uso incierto, planear con la media se pasó del presupuesto entre 7 y 23 % de las veces, y cambiar a un cuantil de 95 % costó, en el caso que revisé a detalle, 0.003 nats.

## 7. Límites

**Una sola máquina.** Es una tarjeta de consumo, en una computadora de escritorio, con un sistema operativo encima. Las razones entre implementaciones pueden cambiar en un centro de datos, y los coeficientes no se trasladan.

**Los modelos de lenguaje son chicos.** Los preentrenados llegan a 1.5 mil millones de parámetros, y los que entrené, a 85 millones, con un corpus sintético y fácil y una semilla por corrida. Optimizar modelos grandes es a donde quiero llegar con esto, y nada de lo que hay aquí demuestra que funcione a esa escala. Diferencias menores a 0.01 nats en la sección 5.4 no están resueltas.

**Lo que no se midió.** La memoria RAM quedó fuera, la potencia del CPU es una estimación del propio procesador y no pasó por un medidor eléctrico, y la energía de los ajustes con LoRA solo cuenta la GPU. Las mediciones de la sección 5.1 se hicieron con otros programas abiertos, y la misma red llegó a gastar 40 % más en otra sesión. Las comparaciones valen dentro de una misma sesión.

**Lo que se le pide a quien lo usa.** B y $N_{\inf}$ los declara cada quien, y el criterio no protege contra un presupuesto mal puesto. También supongo que el uso no depende de qué tan bueno sea el modelo, aunque es razonable pensar que uno mejor se usaría más (D'Ambrosia et al. sí lo modelan).

**El costo de buscar no se descuenta.** Entrenar 100 candidatos para ahorrar unos Joules en el elegido puede salir carísimo si el modelo se va a usar poco. Para los modelos de lenguaje la sección 5.4 ayuda, aunque ajustar la ley también costó 19 corridas.

**Riesgo no es calidad.** Los nats miden qué tan bien predice un modelo, y un modelo de lenguaje puede mejorar en nats sin que nadie note la diferencia al leerlo. Ponerle precio a eso queda fuera de lo que hice.

## 8. Conclusión

Con un presupuesto de energía declarado se puede elegir modelo, forma de correrlo y arquitectura con una misma cuenta, y el precio de cada Joule sale de ese presupuesto. La cuenta cambia de resultado cuando la energía se mide, porque los FLOPs no ven la memoria, ni el lote, ni el tope de potencia, ni al CPU que está del otro lado.

A quien quiera usar el criterio le pediría que reporte, junto con el modelo elegido, el presupuesto y el uso que supuso (con su régimen, no solo el número), qué partes de la máquina midió y si contó el reposo, el intervalo del precio, los candidatos que empataron y la brecha. Con eso, alguien con otro presupuesto puede rehacer la elección sin volver a medir.

Lo siguiente que quiero probar es una ley de escala que distinga la forma del modelo, y arquitecturas en las que el costo del contexto crezca de otra manera. Falta también repetir una parte de esto en una tarjeta de otra generación, porque con una sola no puedo separar lo que es propio del criterio de lo que es propio de esta computadora.

---

## Apéndice A. De FIC a JSP

El criterio empezó en 2025 como FIC (*FLOPs Information Criterion*). La idea era imitar a AIC y castigar, además de los parámetros k, los FLOPs F:

$$\mathrm{FIC} = -2\log L + 5\Big[0.3\log F + 0.7\,\frac{F}{10^6}\Big] + 0.5\,k.$$

Al auditarlo aparecieron tres problemas. El primero fue el nombre, porque FIC ya es el *Focused Information Criterion* de Claeskens y Hjort (2003). El segundo fue el 10⁶, una constante arbitraria. Ese divisor hace que el peso del cómputo dependa de la unidad, y el ganador también:

| | −2 log L | F | FIC con F en FLOPs | FIC con F en MFLOPs |
|---|---|---|---|---|
| A | 1000 | 10⁸ | 1377.6 | **1006.9** |
| B | 1300 | 10⁶ | **1324.2** | 1300.0 |

Gana B si los FLOPs se cuentan de uno en uno, y A si se cuentan en millones. El tercero fue el término de parámetros: una red de un millón sumaba medio millón al criterio, contra un error de miles, así que FIC terminaba ordenando los modelos por tamaño.

La primera versión de JSP quitó los pesos arbitrarios y puso el precio sombra, pero todavía arrastraba el 2k de AIC (que sobra en validación) y un logaritmo de los FLOPs (que no pesaba nada). La versión de este artículo sale completa del problema de presupuesto. FIC sigue ahí como caso límite: es lo que queda si se supone que la energía es proporcional a los FLOPs, y es la suposición que peor funciona de las que probé.

Durante unos meses el criterio se llamó JIC (*Joule Information Criterion*). Lo cambié porque JIC ya es el *jump information criterion* (Xia y Qiu, 2015) y porque la versión actual dejó de ser un criterio de información: no penaliza parámetros, le pone precio a la energía. JSP también abrevia *job-shop scheduling problem*, que es un problema de optimización y no una regla para elegir modelos, y por eso me pareció un choque aceptable.

## Apéndice B. Pruebas

Hay un conjunto finito de candidatos con riesgo $\hat r_i$ y costo $C_i > 0$, y al menos uno cumple $C_i \le B$.

**Proposición 1 (el precio es el mismo con mezcla o sin ella).** Sea $P = \min\{\hat r_i : C_i \le B\}$ y sea LP el valor del programa lineal. La función dual de ambos problemas es $g(\mu) = \min_i\{\hat r_i + \mu C_i\} - \mu B$, y $\max_{\mu \ge 0} g(\mu) = \mathrm{LP} \le P$.

*Prueba.* El dual del programa lineal es $\max_{\mu\ge0,\nu}\ \nu - \mu B$ sujeto a $\nu \le \hat r_i + \mu C_i$ para todo i. En el óptimo $\nu = \min_i(\hat r_i + \mu C_i)$, lo que da $g(\mu)$. Como el problema es factible y acotado hay dualidad fuerte, y la desigualdad con P es dualidad débil. ∎

La brecha es $P - \mathrm{LP} \ge 0$. Vale cero cuando alguna solución del programa lineal pone todo el peso en un solo candidato, lo que pasa si B coincide con el costo de un vértice de la envolvente o si la restricción no se activa.

**Proposición 2 (rango de precios).** Sean $h_1,\dots,h_H$ los vértices de la envolvente convexa inferior, ordenados por costo creciente y riesgo decreciente, y $s_j = (\hat r_{h_j} - \hat r_{h_{j+1}})/(C_{h_{j+1}} - C_{h_j})$ las pendientes entre vecinos, en valor absoluto, con $s_0 = \infty$ y $s_H = 0$. El vértice $h_j$ minimiza JSP si y solo si $s_j \le \mu \le s_{j-1}$. Un candidato fuera de la envolvente nunca es el único minimizador.

*Prueba.* Ganarle a $h_{j+1}$ equivale a $\mu \ge s_j$, y ganarle a $h_{j-1}$ equivale a $\mu \le s_{j-1}$. Las $s_j$ decrecen por convexidad, así que ganarle a los dos vecinos basta para ganarles a todos los vértices. Un punto que no es vértice queda, para cualquier μ, a la altura de alguno o por encima. ∎

**Proposición 3 (precio y presupuesto).** Si $C_{h_j} < B < C_{h_{j+1}}$, entonces $\mu = s_j$, y los dos vecinos tienen el mismo JSP. Si $B > C_{h_H}$, $\mu = 0$.

*Prueba.* El valor V(B) del programa lineal es convexo, no creciente y lineal por tramos, con pendientes $-s_j$, y el multiplicador óptimo cumple $-\mu \in \partial V(B)$ (Boyd y Vandenberghe, 2004, sección 5.6). El empate sale de la proposición 2 con $\mu = s_j$. ∎

**Proposición 4 (cruce de uso).** Si $e_a \ne e_b$, dos candidatos cuestan lo mismo en $N^* = (E_b - E_a)/(e_a - e_b)$, y con μ fijo y positivo tienen el mismo JSP en $N^*_\mu = \big[(E_b - E_a) + (\hat r_b - \hat r_a)/\mu\big]/(e_a - e_b)$. Si el valor no es positivo, uno de los dos gana para todo $N_{\inf} > 0$.

*Prueba.* Se igualan los costos, o los JSP, y se despeja $N$. ∎

**Proposición 5 (unidades).** Si la unidad de energía cambia por un factor c, de modo que $C \to cC$ y $B \to cB$, μ se divide entre c, y los valores de JSP, el orden, los pesos de la mezcla y la brecha no cambian. Si la unidad de riesgo cambia por un factor, μ, JSP y la brecha se multiplican por él, y el orden y los pesos no cambian.

*Prueba.* $\hat r + (\mu/c)(cC) = \hat r + \mu C$, y la restricción $\sum w_i\,cC_i \le cB$ es la misma. Multiplicar el objetivo por una constante positiva multiplica el dual por ella y conserva los minimizadores. ∎

**Proposición 6 (uso incierto).** Sea N aleatorio e independiente de la elección, y $C_w(N) = \sum_i w_i(E_i + N e_i)$ con $e_i \ge 0$. (a) Pedir $\mathbb E[C_w(N)] \le B$ es el programa lineal evaluado en la media de N. (b) Pedir $P(C_w(N) \le B) \ge 1 - \alpha$ es el programa lineal evaluado en el cuantil $q_{1-\alpha}$. (c) Pedir $C_w(N) \le B$ para todo valor posible es el programa lineal evaluado en el máximo de N, si existe.

*Prueba.* (a) $C_w$ es lineal en N. (b) Si $\sum w_i e_i = 0$ el costo no depende de N. Si es positivo, $C_w(N) \le B$ equivale a $N \le N_w := (B - \sum w_i E_i)/\sum w_i e_i$, y $P(N \le N_w) \ge 1-\alpha$ equivale a $N_w \ge q_{1-\alpha}$, es decir, a $C_w(q_{1-\alpha}) \le B$. (c) $C_w$ no decrece en N. ∎

## Apéndice C. Datos, código y cómo repetir cada resultado

La librería está en Python y se instala desde el repositorio, con licencia AGPL v3. Las tablas y figuras se rehacen sin GPU a partir de los datos que vienen incluidos. Los documentos de cada experimento traen el montaje completo, las limitaciones y los comandos para medir de nuevo.

| Sección | Documento | Datos | Script |
|---|---|---|---|
| 3 y apéndices A y B | `docs/i3_marco.md` | no aplica | `jsp/tests/` |
| 4.2 | `docs/i1_e3.md` | `pixilate/resultados/e3_*.csv` | `pixilate/e3_resumen.py` |
| 4.3 y 5.2 | `docs/i2_ejecucion.md` | `pixilate/resultados/i2_*` | `pixilate/i2_resumen.py` |
| 5.1 | `tutorial.ipynb` | `tutorial/eo/` | `articulo/tabla.py` |
| 5.3 | `docs/i5_llms.md`, `docs/i5b_cpu.md` | `pixilate/resultados/i5/`, `i5b/` | `pixilate/i5_resumen.py`, `i5b_resumen.py` |
| 5.4 | `docs/i6_arquitectura.md` | `pixilate/resultados/i6/` | `pixilate/i6_resumen.py`, `i6_eleccion.py` |
| 6 | `docs/i4_incertidumbre.md` | `pixilate/resultados/i4/` | `pixilate/i4_resumen.py` |
| Figuras | este texto | los anteriores | `articulo/figuras.py` |

En este texto el riesgo va siempre en nats de entropía cruzada. Los documentos I2, I3 e I4 y los datos de `tutorial/eo/` usan deviance, que es el doble, de modo que ahí los riesgos, μ y las brechas valen dos veces lo que aparece aquí. La búsqueda de literatura, con sus consultas y lo que quedó sin revisar, está en `docs/literatura.md`.


## Referencias

- Agarwal, A., Bartlett, P. L. y Duchi, J. C. (2012). Oracle inequalities for computationally adaptive model selection. arXiv:1208.0129.
- Ainslie, J., Lee-Thorp, J., de Jong, M. et al. (2023). GQA: training generalized multi-query Transformer models from multi-head checkpoints. arXiv:2305.13245.
- Akaike, H. (1974). A new look at the statistical model identification. *IEEE Transactions on Automatic Control*, 19(6), 716-723. doi:10.1109/TAC.1974.1100705
- Basta, P. (2026). Towards green AI: evaluating energy efficiency for quantized LLM inference. Tesis. arXiv:2610.17531.
- Bian, S., Yan, M. y Venkataraman, S. (2025). Scaling inference-efficient language models. *ICML*, PMLR 267. arXiv:2501.18107.
- Bian, S., Yu, T., Venkataraman, S. y Park, Y. (2026). Scaling laws meet model architecture: toward inference-efficient LLMs. *ICLR*. arXiv:2510.18245.
- Blier, L. y Ollivier, Y. (2018). The description length of deep learning models. *NeurIPS*. arXiv:1802.07044.
- Bornschein, J., Li, Y. y Hutter, M. (2022). Sequential learning of neural networks for prequential MDL. arXiv:2210.07931.
- Bornschein, J., Visin, F. y Osindero, S. (2020). Small data, big decisions: model selection in the small-data regime. arXiv:2009.12583.
- Boyd, S. y Vandenberghe, L. (2004). *Convex Optimization*. Cambridge University Press. doi:10.1017/CBO9780511804441
- Chen, Y., Wu, Y., Song, C. et al. (2025). Cost-optimal grouped-query attention for long-context modeling. *EMNLP*. doi:10.18653/v1/2025.emnlp-main.272
- Chen, Y. y Yang, Y. (2021). The one standard error rule for model selection: does it work? *Stats*, 4(4), 868-892. doi:10.3390/stats4040051
- Chkir, M., Danish, S. M., Höll, J. et al. (2026). Understanding the energy scaling of large language model inference across context lengths and attention architectures. arXiv:2608.25096 (preprint).
- Chung, J.-W., Wu, R., Ma, J. J. y Chowdhury, M. (2026). Where do the Joules go? Diagnosing inference energy consumption. arXiv:2601.22076 (preprint).
- Claeskens, G. y Hjort, N. L. (2003). The focused information criterion. *Journal of the American Statistical Association*, 98(464), 900-916. doi:10.1198/016214503000000819
- D'Ambrosia, S. H., Daniels, S. M., DeWeese, M. R. y Sahai, A. (2026). The thermodynamic costs of simple linear regression. *IEEE Journal on Selected Areas in Information Theory*. doi:10.1109/jsait.2026.3732971
- Dao, T., Fu, D. Y., Ermon, S., Rudra, A. et al. (2022). FlashAttention: fast and memory-efficient exact attention with IO-awareness. arXiv:2205.14135.
- Dawid, A. P. (1984). Present position and potential developments: some personal views. Statistical theory, the prequential approach. *Journal of the Royal Statistical Society A*, 147(2), 278. doi:10.2307/2981683
- Dettmers, T., Lewis, M., Belkada, Y. y Zettlemoyer, L. (2022). LLM.int8(): 8-bit matrix multiplication for Transformers at scale. arXiv:2208.07339.
- Dettmers, T., Pagnoni, A., Holtzman, A. y Zettlemoyer, L. (2023). QLoRA: efficient finetuning of quantized LLMs. arXiv:2305.14314.
- Eldan, R. y Li, Y. (2023). TinyStories: how small can language models be and still speak coherent English? arXiv:2305.07759.
- Finzi, M., Qiu, S., Jiang, Y. et al. (2026). From entropy to epiplexity: rethinking information for computationally bounded intelligence. arXiv:2601.03220 (preprint).
- Hansen, P. R., Lunde, A. y Nason, J. M. (2011). The model confidence set. *Econometrica*, 79(2), 453-497. doi:10.3982/ECTA5771
- Hoffmann, J., Borgeaud, S., Mensch, A. et al. (2022). Training compute-optimal large language models. arXiv:2203.15556.
- Horowitz, M. (2014). Computing's energy problem (and what we can do about it). *IEEE ISSCC Digest of Technical Papers*, 10-14. doi:10.1109/ISSCC.2014.6757323
- Hu, E. J., Shen, Y., Wallis, P. et al. (2021). LoRA: low-rank adaptation of large language models. arXiv:2106.09685.
- Hu, Q. J. et al. (2024). RouterBench: a benchmark for multi-LLM routing system. arXiv:2403.12031.
- Ignatov, D. (2026). A differential theory of quality-resource trade-offs for AI model selection: the multiresource frontier and its minimax price. arXiv:2611.23324 (preprint).
- Khosravi, H. y Huo, X. (2026). Which LLM for which work? Budgeted model allocation under uncertain evaluation. arXiv:2608.29560 (preprint).
- Kohyarnejadfard, I. y Reavie, V. (2026). Cost-aware benchmarking of local, global, and foundation models for time series forecasting. arXiv:2612.08361 (preprint).
- Levin, L. A. (1984). Randomness conservation inequalities; information and independence in mathematical theories. *Information and Control*, 61, 15-37. doi:10.1016/S0019-9958(84)80060-1
- Maas, A. L., Daly, R. E., Pham, P. T. et al. (2011). Learning word vectors for sentiment analysis. *ACL-HLT*, 142-150. <https://aclanthology.org/P11-1015>
- McDonald, J. et al. (2022). Great power, great responsibility: recommendations for reducing energy for training language models. arXiv:2205.09646.
- Moussa, J. E. (2023). Model selection in atomistic simulation. *The Journal of Chemical Physics*, 158(13), 134103. doi:10.1063/5.0142248
- Niu, C., Sencer, B., Zhang, W. et al. (2026). The token-energy law of LLM decode. arXiv:2610.28576 (preprint).
- Pizzini Cavagna, H., Proia, A., Cesarini, D. et al. (2026). The SIMPLE law for energy cost of LLM inference. arXiv:2611.03330 (preprint).
- Provost, F. y Fawcett, T. (2001). Robust classification for imprecise environments. *Machine Learning*, 42(3), 203-231. doi:10.1023/A:1007601015854
- Qwen, Yang, A., Yang, B. et al. (2024). Qwen2.5 technical report. arXiv:2412.15115.
- Rissanen, J. (1984). Universal coding, information, prediction, and estimation. *IEEE Transactions on Information Theory*, 30(4), 629-636. doi:10.1109/TIT.1984.1056936
- Sanh, V., Debut, L., Chaumond, J. y Wolf, T. (2019). DistilBERT, a distilled version of BERT: smaller, faster, cheaper and lighter. arXiv:1910.01108.
- Sardana, N., Portes, J., Doubov, S. et al. (2024). Beyond Chinchilla-optimal: accounting for inference in language model scaling laws. *ICML*, PMLR 235. arXiv:2401.00448.
- Sun, L., Jiang, J., Ding, Y. et al. (2026). Hardware co-design scaling laws via roofline modelling for on-device LLMs. arXiv:2602.10377 (preprint).
- Tian, Z., Krishna Kumar, A. P., Krishnakumar, H. et al. (2025). Attentions under the microscope: a comparative study of resource utilization for variants of self-attention. arXiv:2507.07247 (preprint).
- Turc, I., Chang, M.-W., Lee, K. y Toutanova, K. (2019). Well-read students learn better: on the importance of pre-training compact models. arXiv:1908.08962.
- Vartziotis, T., Kosteli, R., Vartziotis, E. et al. (2026). From tokens to watt-hours: analytical energy estimation for LLM inference on modern GPUs. arXiv:2607.26571 (preprint).
- Wan, X., Zhu, S., Cai, J. et al. (2026). The shadow price of reasoning: economic perspective on optimal budget allocation for LLMs. *ICML*, PMLR 306. arXiv:2606.03092.
- Xia, Z. y Qiu, P. (2015). Jump information criterion for statistical inference in estimating discontinuous curves. *Biometrika*, 102(2), 397-408. doi:10.1093/biomet/asv018
- Yang, H., Zhu, Y. y Liu, J. (2019). ECC: platform-independent energy-constrained deep neural network compression via a bilinear regression model. *CVPR*, 11198-11207. doi:10.1109/CVPR.2019.01146
- Yates, L. A., Richards, S. A. y Brook, B. W. (2021). Parsimonious model selection using information theory: a modified selection rule. *Ecology*, 102(10), e03475. doi:10.1002/ecy.3475
- Yun, L., Zhuang, Y., Fu, Y. et al. (2024). Toward inference-optimal mixture-of-expert large language models. arXiv:2404.02852.
- Zou, H., Hastie, T. y Tibshirani, R. (2007). On the "degrees of freedom" of the lasso. *The Annals of Statistics*, 35(5), 2173-2192. doi:10.1214/009053607000000127
- Zoubeirou a Mayaki, M. (2026). The energy consumption of Transformer fine-tuning: a roofline-inspired scaling model. arXiv:2606.23546 (preprint).
