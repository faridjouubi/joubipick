# Diccionario Canónico de Datos · JoubiPick (C.I.P.)

> **Versión:** `jp-dict-v1.0` · **Reglas OPOND:** `opond-v1.0` · **Privacidad:** `geoExact: null`  
> **Nota:** Este documento es público y seguro para el repositorio. No contiene credenciales, llaves privadas ni IDs operativos internos.

---

## 1. Entidades Canónicas

| Código | Nombre (ES / EN / PT) | Definición oficial |
| :--- | :--- | :--- |
| **`UF`** | Unidad Fotográfica / Photographic Unit / Unidade Fotográfica | Registro fotográfico indexado con metadatos 6D, procedencia verificada y miniatura optimizada. |
| **`IDU`** | Identificador Digital Único / Unique Digital Identifier / Identificador Digital Único | Identidad criptográfica portable de cada UF firmada con ECDSA P-256 para trazabilidad de autor. |
| **`UFI`** | Universo Fotográfico Infinito / Infinite Photographic Universe / Universo Fotográfico Infinito | Índice global federado y mosaico navegable de UF públicas bajo `geoExact: null`. |
| **`PI`** | Perfil Inicial / Initial Profile / Perfil Inicial | Nivel base para explorar el UFI, subir UF propias y construir reputación verificable. |
| **`PE`** | Perfil Estándar / Standard Profile / Perfil Padrão | Nivel verificado que habilita convocatorias, colecciones y participación comercial supervisada. |
| **`PP`** | Perfil Profesional / Professional Profile / Perfil Profissional | Nivel comercial verificado con vallas globales, certificados, colecciones comerciales y pagos. |
| **`CP`** | **Colección Personal** / Personal Collection / Coleção Pessoal | **Conjunto de UF con un mismo propietario o autor.** |
| **`CC`** | **Colección Colectiva** / Collective Collection / Coleção Coletiva | **Conjunto de UF de múltiples autores.** |
| **`OPOND`** | Módulo de Privacidad y Tolerancia Cero | Filtro estricto para documentos sensibles (`> 0.50`), menores identificables y protección biométrica. |
| **`geoExact`** | Privacidad Espacial Estricta | Siempre `null` en todo payload público, snapshot UFI y reporte analítico. |
| **`Ω`** | Índice de Singularidad y Oportunidad | Valor relativo de rareza temática y calidad verificada dentro del UFI observable. |

---

## 2. Ponderaciones 6D Canónicas

| Dimensión | Peso |
| :--- | ---: |
| `social` | `0.15` (15 %) |
| `tecnica` | `0.25` (25 %) |
| `artistica` | `0.25` (25 %) |
| `comercial` | `0.15` (15 %) |
| `cultural` | `0.20` (20 %) |
| `opondPenalty` | `-2.00` |

Cada corte diario y exportación analítica incluye `weightsHash`, `dictionaryVersion` (`jp-dict-v1.0`) y `opondRuleVersion` (`opond-v1.0`) para garantizar reproducibilidad científica.

---

## 3. Formalización Matemática del Centro de Analítica CIP

### 3.1 Doble tasa de crecimiento (`TC`)
En bases pequeñas se reportan siempre ambas tasas para evitar explosiones porcentuales engañosas:
- **Discreta:** `TC_disc = (X_t - X_{t-1}) / max(X_{t-1}, 1)`
- **Logarítmica:** `TC_log = ln((X_t + δ) / (X_{t-1} + δ))`, con `δ = 1` por defecto.

### 3.2 Analítica `pick-UFI` en 2 ejes independientes (corrección metodológica)
Multiplicar prevalencia por `(1 - H_g / ln|G|)` anularía los términos verdaderamente globales (donde la entropía geográfica `H_g` tiende a `ln|G|`). Por rigor científico, se separan dos ejes independientes:
1. **Prevalencia global:** `w(τ, t) / Σ w(τ', t)` — mide cuánto domina el término en el universo observable.
2. **Concentración territorial:** `|G| > 1 ? 1 - H_g(τ, t) / ln(|G|) : 0` — mide si el fenómeno es global (`→ 0`) o está concentrado en una región (`→ 1`).
3. **Índice de Localización (`LQ`):** `LQ(g, τ) = (c_{g,τ} / c_g) / (c_τ / c_total)` calculado únicamente sobre macro-celdas que cumplan `k`-anonimato.

### 3.3 Privacidad espacial (`geoExact: null` + K-anonimato)
- Nunca se persisten ni agregan coordenadas exactas en el almacén analítico.
- Umbrales obligatorios por macro-celda: **`k ≥ 5` UF** y **`≥ 3` nodos distintos**.
- Toda celda bajo umbral se suprime y agrupa en `__other__` (*Otras zonas* / *Other zones* / *Outras zonas*).

---

## 4. Política de Tolerancia Cero OPOND en Servidor
- **Prohibición absoluta de retención binaria:** ningún binario ilícito o que involucre menores se almacena en Cloudflare KV, D1 ni R2 (ni siquiera cifrado).
- El bloqueo opera en cliente y en borde; el Centro de Datos CIP registra exclusivamente **contadores agregados anonimizados** (`opondBlockedCount`, `opondRuleVersion`, estado de revisión) sin exponer contenido, identidades ni términos oscuros en bruto.

---

## 5. Etiquetado de Procedencia de Datos
| Etiqueta | Significado |
| :--- | :--- |
| `LIVE` | Calculado en tiempo real sobre el snapshot sincronizado actual. |
| `SNAPSHOT_N` | Serie histórica de cortes diarios inmutables en horizonte `N ∈ {7, 30, 90, 365}` días. |
| `LOCAL` | Métricas locales del dispositivo actual (aún sin beacon global en D1). |
| `SIMULADO` | Proyección o escenario de simulador, nunca mezclado con contabilidad real. |
| `PENDIENTE_DEFINICION` | Campo reservado pendiente de especificación formal. |

---

## 6. Índice Canónico Único e Internacionalización (`ES / EN / PT`)
Las etiquetas atómicas se indexan en un **espacio canónico único** para no fragmentar métricas `pick-UFI`, `H_g` ni `LQ`. La traducción a **español (`es`)**, **inglés (`en`)** y **portugués (`pt`)** ocurre en la capa de entrada (consulta) y salida (interfaz, chips y reportes).
