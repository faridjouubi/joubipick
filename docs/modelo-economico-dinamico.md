# Modelo de Comisión Dinámica y Sostenibilidad (v3.0)

Este documento sustituye el reparto fijo 85/15 y la versión anterior basada en una tasa única decreciente. La comisión vigente se calcula por **tramos marginales** y vive en `server/config/economics.json`.

## 1. Los tres pilares

1. **Piso operativo:** ninguna operación queda sin comisión (mínimo `$0.01 USDT`), para cubrir costos de red, almacenamiento e inferencia.
2. **Escala por masa crítica:** el porcentaje efectivo baja a medida que crece el ticket, porque una obra de alto valor no debe pagar la misma tasa que un micropago.
3. **Justicia con el autor:** una obra excepcional no queda sobrecargada en porcentaje; el protocolo gana más en valor absoluto y menos en proporción.

## 2. Función de comisión

El monto `P` se divide en tramos. Cada tramo paga su propia tasa; **no** se aplica la tasa del último tramo al total.

| Tramo del monto (USDT) | Tasa marginal |
| :--- | ---: |
| Hasta 5 | 15% |
| 5 – 25 | 10% |
| 25 – 100 | 7% |
| 100 – 1.000 | 5% |
| Más de 1.000 | 3% |

```
F(P) = Σ (porción de P dentro de cada tramo × tasa del tramo)
F(P) = max(0.01, F(P))
F(P) = min(F(P), 0.50 · P)      ← la comisión nunca supera el 50% del monto
Neto autor = P − F(P)
```

## 3. Por qué tramos y no una tasa única

- Con una tasa única alta (15%), una obra de `$10.000` pagaría `$1.500`: inviable para el autor.
- Con un tope fijo (por ejemplo `$50`), una obra de `$10.000` pagaría `0.5%`: el protocolo no cubriría sus costos.
- Con tramos marginales, el porcentaje baja de forma **suave y predecible** (15% → 3%) y la comisión absoluta siempre crece con el ticket.

## 4. Matriz de comportamiento

| Escenario | Precio `P` | Comisión `F` | % efectivo | Neto autor | Diagnóstico |
| :--- | ---: | ---: | ---: | ---: | :--- |
| Micropago contemplativo | $0.05 | $0.01 | 20.0% | $0.04 | Cubre el costo mínimo sin confiscar la venta. |
| Licencia parcial baja | $1.00 | $0.15 | 15.0% | $0.85 | Tasa de entrada. |
| Licencia total media | $21.25 | $2.38 | 11.2% | $18.87 | Equilibrio autor/protocolo. |
| Obra destacada | $100.00 | $8.00 | 8.0% | $92.00 | El autor conserva la mayor parte. |
| Obra premium | $1,000.00 | $53.00 | 5.3% | $947.00 | Competitivo frente a agencias. |
| Obra excepcional (subasta) | $10,000.00 | $323.00 | 3.2% | $9,677.00 | No sobrecarga el ticket alto. |

## 5. Parámetros canónicos

| Parámetro | Valor | Archivo |
| :--- | ---: | :--- |
| Comisión mínima | `$0.01` | `commission.minimumFeeUsd` |
| Comisión máxima (fracción) | `50%` del monto | `commission.maxFeeShare` |
| Tramo 1 | 15% hasta `$5` | `commission.brackets[0]` |
| Tramo 2 | 10% hasta `$25` | `commission.brackets[1]` |
| Tramo 3 | 7% hasta `$100` | `commission.brackets[2]` |
| Tramo 4 | 5% hasta `$1.000` | `commission.brackets[3]` |
| Tramo 5 | 3% sin tope | `commission.brackets[4]` |

Cambiar un parámetro no exige tocar código: se edita el JSON y se vuelven a ejecutar las pruebas.

## 6. Sostenibilidad

La comisión cubre: almacenamiento y CDN, inferencia de análisis, mantenimiento de la aplicación y pasarela de pago. El equilibrio no depende de inflar el precio de las obras, sino de:

- volumen (muchas licencias parciales),
- micropagos contemplativos frecuentes,
- y un porcentaje decreciente pero nunca nulo en las obras de alto valor.

**No existe reparto 85/15 en ninguna parte del sistema.** Si aparece esa cifra en un documento o en una pantalla, es un error.
