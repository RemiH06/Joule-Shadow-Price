# Joule Shadow Price: elegir modelos con un precio por la energía que gastan

> **Esqueleto, 2026-12-12.** Cada sección trae lo que afirma, con qué se sostiene, contra quién se
> compara y qué no puede decir. Solo la sección 1 tiene un párrafo redactado, como muestra de voz.
> Las cifras salen de `docs/i1` a `i6` y de los CSV. Meta: 8,000 a 10,000 palabras; los docs
> de cada iteración quedan como material suplementario.

## La tesis en una oración

Con un presupuesto de energía declarado, el dual de ese presupuesto da un precio por Joule con el que
se puede elegir modelo, forma de correrlo y arquitectura, y esa elección cambia cuando la energía se
mide en vez de deducirse de los FLOPs.

**Qué se reclama como propio** (con la reserva de que la búsqueda fue de alcance, no exhaustiva):

1. μ calculado como dual de un presupuesto en Joules medidos, con su rango por vértice y su brecha.
2. Modelo y ejecución (precisión, lote, tope de potencia, dispositivo) como candidatos del mismo
   criterio.
3. Arquitectura elegida en Joules de ciclo de vida sin entrenarla, y entrenada después para comprobar.

**Qué no se reclama:** la forma `r̂ + μ·C` (Moussa 2023), sumar entrenamiento y uso (Sardana et al.
2024), el MDL con cómputo acotado (Finzi et al. 2026), la regla de empate (Yates et al. 2021) ni que
los FLOPs no sean energía (ya es consenso).

---

## Resumen (200 palabras, se escribe al final)

Problema, criterio, tres resultados con cifra y el límite principal (una sola máquina).

## 1. Introducción (900 palabras)

**Afirma:** contar FLOPs puede ordenar al revés, y hace falta un costo medido con un precio que no sea
inventado.

**Evidencia:** al entrenar, FlashAttention cuenta 16.7 % más FLOPs que la atención sin fusionar y gasta
de 3 a 4 veces menos energía dinámica (I1).

**Orden:** el caso de FlashAttention, por qué contar no basta, la pregunta, la propuesta en un
párrafo, las tres contribuciones y lo que no es nuevo.

**Muestra de voz:**

> Elegir un modelo suele empezar por la pregunta de cuál se equivoca menos, y casi siempre termina
> ahí también. Cuando alguien sí voltea a ver el costo (porque el presupuesto ya se acabó, o porque
> el modelo de plano no cabe en la tarjeta), lo común es contar parámetros o FLOPs, que son números
> cómodos: salen de la arquitectura, no dependen de la máquina y nadie tiene que medir nada. Creo
> que esa comodidad sale cara. En la tarjeta con la que hice este trabajo, una RTX 3060 de
> escritorio, FlashAttention cuenta 16.7 % más FLOPs que la atención sin fusionar durante el
> entrenamiento y gasta de tres a cuatro veces menos energía, así que un criterio basado en FLOPs no
> solamente se queda corto, sino que ordena las dos implementaciones al revés. Yo misma empecé por
> ahí: la primera versión de este criterio castigaba FLOPs, y su ganador podía cambiar según si los
> contaba de uno en uno o en millones [apéndice A]. ¿Qué debería pagar entonces un modelo? Lo que
> propongo es cobrarle los Joules que gasta al entrenarse y al usarse, a un precio que no elijo yo,
> sino que sale del presupuesto que cada quien declare.

## 2. Trabajo relacionado (1,200 palabras)

**Afirma:** las piezas existen por separado; la combinación con energía medida no apareció.

Va por pregunta, no artículo por artículo, y cierra con esta tabla:

| Trabajo | Qué comparte con JSP | Qué cambia |
|---|---|---|
| Moussa 2023 | criterio + multiplicador × cómputo, mezcla al azar, envolvente | tiempo de CPU en vez de energía medida; penaliza parámetros; no cobra entrenar |
| Ignatov 2026 (preprint) | solo ganan los vértices; exige invariancia de unidades; un precio por recurso | costo en logaritmo y precio deducido de la frontera, sin presupuesto |
| Yang et al. 2019 (ECC) | variable dual de un presupuesto de energía | comprime una red, no elige entre candidatos; solo inferencia |
| Sardana et al. 2024 | entrenamiento + uso | FLOPs y dólares, a calidad fija |
| Khosravi y Huo 2026 (preprint) | presupuesto de uso con evaluación incierta | asignación entera de LLMs a tareas; sin energía ni entrenamiento |
| RouterBench, Hu et al. 2024 | envolvente y mezcla de modelos | solo costo de uso |
| Finzi et al. 2026 (preprint) | código más corto con cómputo acotado | FLOPs; paga describir el modelo; no le pone precio a T |
| Bian et al. 2025, 2026; Sun et al. 2026 | eligen arquitectura con una ley que ve la forma | latencia o rendimiento, no energía de ciclo de vida |
| D'Ambrosia et al. 2026 | generalización y energía en la misma fórmula | regresión lineal, energía teórica, precio externo |
| SIMPLE 2026; Niu et al. 2026 (preprints) | modelo físico de la energía de inferencia | GPU de centro de datos; predicen, no eligen |

**Cuidado:** Moussa va primero y con todas sus letras. "The shadow price of reasoning" (Wan et al. 2026)
se menciona por el nombre parecido. De Niu et al. 2025 solo se leyó el resumen, y el antecedente de
Ignatov sigue sin leerse.

## 3. El criterio (1,400 palabras)

**Afirma:** el precio sale del presupuesto, la elección no depende de las unidades y solo la envolvente
convexa puede ganar.

```
JSP(m) = r̂(m) + μ·C(m),   C = E_train + N_inf·e_inf
μ      = dual de  min Σ wᵢ r̂ᵢ  s.a.  Σ wᵢ Cᵢ ≤ B, Σ wᵢ = 1, w ≥ 0
```

1. **Del presupuesto al precio:** Lagrangiano, LP y holgura complementaria (μ = 0 si sobra B).
2. **Por qué r̂ va sin término de parámetros:** lectura precuencial en un párrafo, afín a Finzi et al.
3. **Propiedades:** rango de μ por vértice, brecha de dualidad, cruces de N_inf e invariancia de
   escala. Se enuncian; las pruebas van al apéndice B.
4. **Cuando B cae entre dos vértices, JSP empata** y decide el presupuesto.
5. **Forma general** con K recursos, en un párrafo (antecedente de dos presupuestos: Yun et al. 2024).

**Evidencia:** figura 1 (envolvente de smoking, B, μ y brecha) y la proposición de invariancia.

**Cuidado:** la brecha es 0 si B cae en un vértice o no se agota; no basta con que la frontera sea
convexa.

## 4. Medir y predecir la energía (1,300 palabras)

**Afirma:** los FLOPs no alcanzan, los bytes mejoran la predicción y en esta máquina hace falta cobrar
por operación lanzada.

| Evidencia | Cifra | Fuente |
|---|---|---|
| Protocolo: contador de NVML, ventana de 2 s, calentamiento, orden rotado | CV de 0.1 a 4.6 % en I1 | I1 |
| Atención aislada, mismos FLOPs en forward | flash gasta 77 a 82 % menos | I1 |
| Error fuera de muestra: FLOPs, + bytes, + operaciones | 51, 25 y 17 % | I2 |
| El mismo modelo físico ante un LLM que no vio | 49 % (FLOPs solos, 68 %) | I5 |
| Reajustado en arquitecturas propias, e_inf de GPU | 6.7 % (FLOPs solos, 66 %) | I6 |
| Parte del CPU al decodificar un LLM en GPU | 46 a 76 % | I5b |

**Comparación:**

- **FlashAttention:** Tian et al. (2025) miden 23 y 40 % menos en modelos completos en una RTX 4090. No
  choca con I1, que aísla la operación. Sí queda abierta la diferencia en FLOPs: ellos reportan
  menos con flash.
- **Modelo físico:** SIMPLE reporta 12 % en 13 modelos y H100. Que FLOPs y memoria solos se queden
  cortos coincide con ellos. Los porcentajes no se comparan directo: otra GPU y otro software.
- **CPU:** SIMPLE, Niu et al. (2026) y Chkir et al. (2026) miden solo la GPU.

**Cuidado:** los coeficientes absorben el gasto de toda la tarjeta; no son energía por operación del
chip.

## 5. Resultados (2,600 palabras)

### 5.1 JSP contra otras reglas, con los mismos candidatos

**Afirma:** con un presupuesto chico, JSP elige distinto que "el mejor" y que las reglas que ignoran o
deforman la energía.

Cálculo exploratorio sobre las búsquedas de EO (N_inf = 0, r̂ en deviance de validación):

| Regla | smoking, B = 20 J | IMDb, B = 30 J |
|---|---|---|
| Menor riesgo | mlp0: 0.904, 187 J | mlp16: 0.456, 106 J |
| Mejor accuracy | mlp33: 0.912, 88 J | distilbert 10: 0.481, 27,814 J |
| Menor riesgo que cabe en B | mlp51: 0.927, 17.7 J | mlp13: 0.564, 14.9 J |
| Accuracy / log₁₀ C, en J | log31: 0.948, 4.1 J | log21: 1.385, 6.1 J |
| Accuracy / log₁₀ C, en mJ | log31: 0.948, 4.1 J | **mlp35**: 0.566, 9.5 J |
| **JSP + regla de empate** | mlp52: 0.930, 9.4 J | mlp35: 0.566, 9.5 J |

- **En prueba, contra la mejor accuracy:** smoking, 0.754 contra 0.762 con 9 veces menos energía; IMDb,
  0.885 contra 0.911 con unas 2,700 veces menos.
- **La regla con logaritmo cambia de ganador en IMDb al pasar de J a mJ.** Es la falla que Ignatov
  encuentra en 94 de 96 fronteras, reproducida con datos propios.
- **Falta:** el precio minimax de Ignatov, y AIC y BIC bien hechos. Sumarles `2k` a la deviance de
  validación cuenta doble, así que no serían un rival justo.

### 5.2 La misma red, corrida de otra forma (I2)

**Afirma:** con los mismos pesos, e_inf de bert-mini va de 15 a 284 mJ (19 veces) y r̂ se mueve menos de
1e-4 nats. El tope de 100 W quita 28 a 31 % sin cambiar FLOPs ni bytes.
**Comparación:** McDonald et al. (2022), 15 % al entrenar con tope de potencia; misma dirección.

### 5.3 LLMs: ajuste fino, cuantización y dispositivo (I5, I5b)

**Afirma:** el criterio se usa sin cambios, y el régimen de servicio es parte del uso declarado.

- Decodificar con lote 1 cuesta 140 a 380 veces por token lo que leer (solo GPU).
- Con lote 1, CPU y GPU empatan en energía total en el modelo de 0.5B (4.76 contra 4.89 J por token);
  con lote 16 la GPU gasta 4 veces menos.
- Con B entre los dos tamaños, la brecha se cierra casi entera con un enrutador.

**Comparación:**
- **Lote:** Chkir et al. (2026) miden 80 a 87 % menos por token al pasar de lote 1 a 8; misma dirección.
- **int8, el resultado que choca:** Basta (2026) lo pone entre lo más eficiente y aquí nunca entra a la
  envolvente. Su línea base es fp32 y la nuestra bf16, con modelos más chicos. Se discute, no se esconde.

### 5.4 Elegir arquitectura sin entrenarla (I6)

**Afirma:** la ley de r̂ y los modelos de energía eligen lo mismo que lo medido en 31 de 45 casos, y
aguantan en seis corridas que no vieron.

- Predicho contra medido: 0.023 nats en r̂ y 5.7 % en E_train; con FLOPs solos, 20 %.
- GQA baja los FLOPs 7 a 10 % y la energía 11 a 41 % con contexto largo; con contexto corto no hay
  efecto medible.

**Comparación:**
- **Bian et al. y Sun et al.:** su ley ve la forma del modelo y la nuestra no. Es una ventaja de ellos.
- **Chkir et al. (2026):** de 128 a 1,800 tokens, la energía por token sube 17 a 18 % en MHA y 3.6 % en
  GQA. Coincide con I6, que además controla la arquitectura.
- **Chen et al. (2025):** con contexto largo conviene menos atención y más modelo; misma dirección.

**Cuidado:** de las dos elecciones comprobadas, una se pasa de B por 0.7 % y la otra es un empate que
también se pasa. Se cuenta tal cual.

## 6. Incertidumbre de la elección (1,000 palabras)

**Afirma:** el ganador único es frágil; conviene reportar empates, rango de μ y regla para N_inf.

- El modelo único que cabe en smoking gana en 24 % de las remuestras. μ tiene un intervalo de 90 % de
  un orden de magnitud.
- Con z = 1 empatan 2 modelos en smoking, pero 15 de 100 no se pueden descartar al 95 %. En IMDb
  coinciden (4 y 4).
- N_inf incierto: las reglas esperada, probabilística y robusta son el mismo LP en otro N.

**Comparación:** Yates et al. (2021) para la regla; Kohyarnejadfard y Reavie (2026), que ya desempatan por
costo en segundos; Hansen et al. (2011) para el conjunto de confianza. Aquí se responde a Bian et al.
(2026), que llaman impráctico pedir el uso de toda la vida del modelo.

## 7. Límites y discusión (700 palabras)

1. Una sola GPU de consumo; los coeficientes no se trasladan.
2. LLMs de 0.5B y 1.5B, y arquitecturas propias de hasta 85M. El punto final son los LLMs, y este
   trabajo llega a los chicos.
3. Un corpus sintético y una semilla por corrida en I6.
4. DRAM sin medir y potencia del CPU estimada por el propio procesador. E_train de los LoRA es solo de GPU.
5. B y N_inf los declara quien usa el criterio, y N_inf no depende de r̂.
6. El costo de la búsqueda no se descuenta de B.
7. La regla de empate cede riesgo a propósito (Chen y Yang 2021). Es una postura, no un teorema.

## 8. Conclusión (300 palabras)

Qué reportar al usar JSP: B, N_inf y su régimen, qué frontera se midió (GPU, CPU, reposo), μ con su
rango, los empatados y la brecha. Cierra en el último argumento, sin frase de póster.

## Apéndices

- **A. De FIC a JSP** (400 palabras): las tres fallas, el ejemplo de FLOPs contra MFLOPs y por qué cambió
  el nombre.
- **B. Pruebas** (de I3 e I4).
- **C. Datos, código y cómo repetir cada tabla.**

---

## Figuras (máximo 6)

| | Muestra | Datos |
|---|---|---|
| 1 | Envolvente, B, μ y brecha en smoking | `tutorial/eo/` |
| 2 | Energía contra FLOPs en cuatro kernels de atención | `e3_*.csv` |
| 3 | Error fuera de muestra al sumar bytes y operaciones | I2 e I6 |
| 4 | e_inf de un LLM por régimen, separando GPU y CPU | `i5b/` |
| 5 | Predicho contra medido en las seis corridas | `i6/` |
| 6 | Frecuencia con que gana cada modelo en el bootstrap | `i4/bootstrap-*.csv` |

## Antes de redactar

**Por corregir o unificar**

- [ ] **Unidades de r̂.** EO usa deviance (2 × entropía cruzada) y los LLMs, entropía cruzada por token;
  los docs llaman "nats" a las dos. I2 e I4 heredan la deviance; I5 e I6, la entropía. Propuesta: nats de
  entropía cruzada en todo el artículo, es decir, r̂, μ y brechas de EO entre 2. No cambia ninguna elección.
- [ ] **Brecha de I5.** `i5_llms.md` compara 0.118 contra "0.009 en EO". Mezcla unidades y omite que en IMDb
  fue 0.076. En nats de entropía cruzada: 0.118 contra 0.005 y 0.038.
- [ ] **int8 en I5.** "2 a 2.8× la energía de bf16" vale al decodificar; en prefill es 1.4 a 2.1×.

**Por calcular, sin GPU**

- [ ] Tabla 5.1 definitiva en un script del repo, con el precio de Ignatov y AIC/BIC donde apliquen.
- [ ] Las seis figuras.

**Por decidir (Remi)**

- [ ] Con qué nombre se firma.
- [ ] Si la historia de FIC se queda en el apéndice A o sube a la sección 3.
- [ ] Si la muestra de voz suena a ti: qué sobra, qué falta.

**Por leer:** Ignatov 2026a y Niu et al. 2025, completos.

## Referencias

Las de `docs/literatura.md`; se copian las citadas al cerrar la redacción.
