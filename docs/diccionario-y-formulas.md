# Diccionario Canónico y Fórmulas Normativas JoubiPick (Estándar v3.1)

Este documento es la **única fuente de verdad matemática** del proyecto. Sustituye las versiones v1.x y v2.x. Cualquier otra fórmula del repositorio es histórica y no debe usarse.

---

## 1. Ponderaciones: 5 POND + OPOND

Cada UF se evalúa con cinco ponderaciones positivas en `[0.0, 1.0]` y una penalización:

| Sigla | Dimensión | Peso (`w`) | Qué mide |
| :--- | :--- | :--- | :--- |
| `POND*` | Social | `0.15` | Objetos, personas, contexto, testimonio social. |
| `POND/` | Técnica | `0.25` | Calidad de captura, nitidez, rango dinámico, composición. |
| `POND+` | Artística | `0.25` | Estética, originalidad, narrativa visual. |
| `POND$` | Comercial | `0.15` | Utilidad publicitaria, valor editorial, mercado. |
| `POND#` | Cultural | `0.20` | Tradición, memoria colectiva, patrimonio. |
| `OPOND` | Negativa, inapropiada, ilícita | `λ = 2.0` | Riesgo ético/legal. **Resta.** |

```
POND = 0.15·POND* + 0.25·POND/ + 0.25·POND+ + 0.15·POND$ + 0.20·POND#
Ω    = max(0, POND − 2.0·OPOND)
```

- `POND_i = n / K`, con `K` = 42, 30, 24, 22 y 20 respectivamente (ver `data/joubipick-master-schema-v1.0.0.ndjson`).
- Si `OPOND > 0.50`, la UF queda **No disponible**, aunque su POND sea alto.
- Los pesos son los que ejecuta `server/config/economics.json`.

---

## 2. UVF, JPK y VF (valor de la obra)

**UVF (Unidad de Valor Fotográfico)** es la unidad en que se miden las ponderaciones. No es dinero.

**JPK (JoubiPick Unidad de Valoración Fotográfica)** es la unidad propia en que se expresa el valor de una UF. Parte del valor base dimensional (`Ω`), escala positivamente cuando la UF es escasa frente al universo `N`, y se diluye por debajo del valor base en fotos ordinarias conforme crece el universo.

### 2.1 Valor base dimensional (`JPK_base`)

```
JPK_base = 500 · Ω^1.5
VF_base  = JPK_base · 0.05 USDT
```

### 2.2 Singularidad relativa (`E`) y crecimiento (`G`)

```
E = N / ((Kc + 3) · 1.000)
q = max(0, (Ω − 0.50) / 0.50)^1.4
M_u = 1 + 0.35 · U / (U + 50.000)
G = min(25, 3.1 · q · (E^0.28 − 1) · M_u)    si E > 1;  0 si E ≤ 1
```

`Kc` = número de UF similares en el universo; `N` = total de IDU/AD en la GFU; `U` = usuarios activos.
- Si una UF carece de singularidad (`E ≤ 1`) o de calidad (`Ω ≤ 0.50`), **su crecimiento `G` es cero exacto**.
- Ser `4` entre `2.000.000` (`E = 285.71`) otorga mayor crecimiento que ser `4` entre `500.000` (`E = 71.43`).

### 2.3 Dilución ordinaria conforme crece el universo (`F_dil`)

```
falta_escasez = 1                 si E ≤ 1;  exp(−0.25 · (E − 1)) si E > 1
L = min(1, max(falta_escasez, 1 − q))
D_univ = 0.25 + 0.75 / (1 + (N / 450.000)^0.65)
F_dil  = 1 − L · (1 − D_univ)
```

Cuando falta singularidad (`L → 1`), una foto ordinaria **reduce su valor por debajo del `VF_base`** conforme crece el universo `N`, hasta un piso operativo de `0.25 · VF_base`.

### 2.4 Valor final en JPK y conversión a USDT

```
JPK = JPK_base · (1 + G) · F_dil
VF (USDT) = JPK · 0.05
```

La conversión es un **parámetro de política** (`jpkToUsdt`), no un tipo de cambio flotante. Cambiarlo es una decisión de gobierno, no un efecto del mercado. Esto evita que el JPK funcione como instrumento especulativo.

### 2.5 Ejemplos (calculados con `server/economics.js`)

| Caso | Ω | Kc | U | N | G | F_dil | JPK | VF (USDT) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Arranque sin universo (`N=0`) | 0.7125 | 2 | 50.000 | 0 | 0.000 | 1.000 | 300.71 | **$15.04** |
| Ordinaria en universo chico | 0.55 | 100 | 5.000 | 50.000 | 0.000 | 0.855 | 174.37 | **$8.72** |
| Ordinaria en universo grande | 0.55 | 4.000 | 100.000 | 2.000.000 | 0.000 | 0.456 | 93.04 | **$4.65** |
| Mala foto única (anti-trampa) | 0.25 | 1 | 100.000 | 2.000.000 | 0.000 | 0.456 | 28.51 | **$1.43** |
| Excelente: 4 entre 500 mil | 0.92 | 4 | 100.000 | 500.000 | 6.902 | 0.916 | 3.193.57 | **$159.68** |
| Excelente: 4 entre 2 millones | 0.92 | 4 | 100.000 | 2.000.000 | 11.596 | 0.882 | 4.902.93 | **$245.15** |
| Única excepcional (1 en 2M) | 0.98 | 1 | 200.000 | 2.000.000 | 17.606 | 0.970 | 8.752.50 | **$437.63** |

---

## 3. Licencias: fracciones del VF

El VF es el valor de la obra completa. Las demás modalidades son **fracciones** del VF, no precios independientes:

| Licencia | Factor `Φ` | Para qué sirve |
| :--- | ---: | :--- |
| Contemplativa | `0.005` | Visualización y colección personal (micropago). |
| Parcial | `0.10` | Uso editorial/publicitario no exclusivo. |
| Total | `1.00` | Cesión exclusiva de derechos y retiro de disponibilidad. |

```
Precio de licencia = VF · Φ
```

Ejemplo con VF `$21.25`: contemplativa `$0.11`, parcial `$2.13`, total `$21.25`.

---

## 4. Comisión dinámica (sin 85/15)

El reparto fijo 85/15 **queda suprimido**. La comisión se calcula por **tramos marginales**: cada tramo del monto paga su propia tasa, y el porcentaje efectivo baja a medida que sube el ticket. Así una obra excepcional de alto valor no queda sobrecargada, pero el protocolo nunca cobra cero.

| Tramo del monto (USDT) | Tasa marginal |
| :--- | ---: |
| Hasta 5 | 15% |
| 5 – 25 | 10% |
| 25 – 100 | 7% |
| 100 – 1.000 | 5% |
| Más de 1.000 | 3% |

```
F(P) = Σ (porción del monto dentro de cada tramo × tasa del tramo)
F(P) = max(comisión_mínima, F(P))
F(P) = min(F(P), 50% del monto)     ← nunca confisca la venta
comisión_mínima = 0.01 USDT
```

### Ejemplos

| Precio `P` | Comisión `F` | % efectivo | Autor recibe |
| ---: | ---: | ---: | ---: |
| $0.05 | $0.01 | 20.0% | $0.04 |
| $1.00 | $0.15 | 15.0% | $0.85 |
| $21.25 | $2.38 | 11.2% | $18.87 |
| $100.00 | $8.00 | 8.0% | $92.00 |
| $1,000.00 | $53.00 | 5.3% | $947.00 |
| $10,000.00 | $323.00 | 3.2% | $9,677.00 |

**Liquidación:** `Neto autor = P − F(P)`. No existe ningún otro reparto.

---

## 5. Política Canónica de Privacidad Geográfica

- **En la API pública:** solo datos macro (`pais`, `region`, `ciudad`, `sector`).
- **Coordenadas exactas:** prohibidas en el feed público. Todo espacio no verificado como público sufre ofuscación forzada a nivel de sector (`~1 km`) antes de ser accesible.

---

## 6. Implementación

| Pieza | Archivo |
| :--- | :--- |
| Núcleo de cálculo (funciones puras) | `server/economics.js` |
| Parámetros | `server/config/economics.json` |
| API de valoración y comisión | `server/validator.js` |
| Pruebas con valores dorados | `tests/protocol_v1_1.test.js` |

Si un documento, una pantalla o un comentario contradice este archivo, **manda este archivo**.
