# Manual de Arquitectura y Estándar de Código JoubiPick

Este documento describe la estructura modular del proyecto, diseñada bajo estándares de ingeniería de software profesional: **Separación de Responsabilidades (SoC)**, **Principio DRY (Don't Repeat Yourself - No Repetir Código)**, **Inmutabilidad de Reglas de Negocio en Servidor** y **Escalabilidad por Componentes**.

---

## 1. El Principio Fundamental: Separación en 3 Capas Desacopladas

El código nunca debe mezclar en un solo archivo la lógica matemática, las llamadas a base de datos y los elementos visuales. JoubiPick se organiza en tres capas estrictas:

```
                      +------------------------------------------+
                      |   1. CAPA DE PRESENTACIÓN (UI / PWA)     |
                      |   - Canvas / Renderizado de Malla        |
                      |   - Controladores de Modales y Temas     |
                      |   - Captura de eventos táctiles y clics  |
                      +------------------------------------------+
                                           │
                                           │  JSON / REST API
                                           ▼
                      +------------------------------------------+
                      |   2. CAPA DE DOMINIO Y LÓGICA (Backend)  |
                      |   - Modelos inmutables (IDU, CP)     |
                      |   - Validador y normalizador léxico      |
                      |   - Función de Comisión Dinámica F(P, N) |
                      |   - Algoritmo de puntuación Omega (Ω)    |
                      +------------------------------------------+
                                           │
                                           │  Drivers / S3 API
                                           ▼
                      +------------------------------------------+
                      |   3. CAPA DE PERSISTENCIA Y SERVICIOS    |
                      |   - Base de datos (Usuarios, IDUs, Tx)   |
                      |   - Almacenamiento de Miniaturas / CDN   |
                      |   - Pasarela Web3 / Billeteras           |
                      +------------------------------------------+
```

---

## 2. Mapa de Carpetas y Responsabilidad de Cada Archivo

Toda la base de código reside en `c:\joubipick`:

```
c:\joubipick\
├── docs/                                                 # Especificaciones canónicas vigentes
│   ├── glosario-canonico.md                              # Fuente única de siglas y definiciones
│   ├── diccionario-y-formulas.md                         # Estándar matemático v3.1 (UVF, JPK, VF)
│   ├── modelo-economico-dinamico.md                      # Comisión dinámica por tramos marginales
│   ├── diseno-funcional-maestro-v2.md                    # Diseño funcional maestro de flujos
│   ├── especificaci_n_de_cumplimiento_y_research_studio_joubipick.md  # Cumplimiento (&) y Research Studio
│   ├── schema-ingesta.json                               # JSON Schema draft 2020-12 estricto
│   ├── system-prompt-ingesta.md                          # Prompt operativo de ingesta IA
│   └── arquitectura-del-codigo.md                        # Mapa modular del código
│
├── public/                           # Assets estáticos y manifiesto PWA
│   ├── manifest.json                 # Configuración de instalación PWA en móviles
│   ├── sw.js                         # Service Worker para caché offline y rendimiento
│   └── icons/                        # Iconografía vectorial
│
├── index.html                        # Entrada HTML única de la PWA oficial
├── vite.config.js                    # Servidor de desarrollo (:8080) y proxy /api → :3000
│
├── src/                              # Código fuente de la aplicación cliente (Frontend)
│   ├── main.js                       # Orquestador principal: une UI con ApiService y GP/CP
│   ├── domain/                       # Modelos de datos del cliente
│   │   ├── idu.js                    # Clase IDU (Identificación Única)
│   │   ├── colper.js                 # Clase CP (Colección Personal)
│   │   ├── filters.js                # Lógica de filtrado multidimensional
│   │   └── seed.js                   # Banco semilla de respaldo si no hay conexión
│   │
│   ├── ui/                           # Componentes visuales desacoplados
│   │   ├── canvas.js                 # Motor único de lienzo UFI con efecto lente
│   │   ├── modals.js                 # Gestor unificado de cajas flotantes y ficha 5 POND + OPOND
│   │   ├── layout.css                # Estructura móvil y barras superior/inferior
│   │   ├── themes.css                # Tokens CSS de color y paleta pastel
│   │   └── modals.css                # Estilos de cajas flotantes y tarjetas dimensionales
│   │
│   └── services/                     # Conectores hacia el exterior
│       ├── api.js                    # Cliente REST único hacia server/index.js
│       ├── storage.js                # Resolución de URLs y calidades de imagen (LOD)
│       ├── auth.js                   # Gestión de identidad anónima / perfiles
│       └── payments.js               # Conector cliente para pasarelas USDT/USDC
│
├── server/                           # Núcleo Soberano y Seguro (Backend Node.js :3000)
│   ├── index.js                      # API HTTP REST con endpoints protegidos
│   ├── validator.js                  # Normalizador atómico, privacidad y cálculo soberano
│   ├── economics.js                  # Núcleo económico v3.1 (UVF, JPK, VF y comisión)
│   ├── compliance.js                 # Controles de integridad (&), k-anonimato y Research Studio
│   └── config/economics.json         # Parámetros económicos editables del servidor
│
└── tests/                            # Pruebas automatizadas de calidad
    └── protocol_v1_1.test.js         # Test unitario de términos atómicos, GPS y fórmulas
```

---

## 3. Criterios de Calidad Profesional Aplicados

### A. Principio DRY (Don't Repeat Yourself - No Repetir Código)
* **El problema a evitar:** Si la fórmula de cobro o la normalización de etiquetas se escribe en el cliente y se vuelve a escribir en el servidor, cualquier cambio futuro exige editar dos lugares distintos, generando inconsistencias y bugs.
* **Nuestra solución:** 
  - La **verdad matemática reside exclusivamente en `server/validator.js`**. 
  - El frontend solo invoca funciones o consume las respuestas del backend; no recalcula por su cuenta valores críticos.
  - Los modales utilizan un **único gestor genérico (`ModalManager`)** que inyecta plantillas dinámicas, en vez de tener 10 modales HTML duplicados con código casi idéntico.

### B. Robustez y Código Defensivo
* **Validación de tipos y rangos:** Cada entrada pasa por filtros de sanitización (`clampWeight`, `normalizeAtomicTerm`). Si un usuario o una IA devuelve un peso de `1.8` o `-0.5`, el sistema lo acota automáticamente a `[0.0, 1.0]` sin caerse.
* **Manejo de errores centralizado:** Todos los endpoints del servidor envuelven su procesamiento en bloques `try / catch` que devuelven respuestas HTTP estandarizadas (`{ success: false, error: "mensaje" }`).

### C. Seguridad y Anti-Manipulación
* **El cliente no es confiable:** Cualquier usuario avanzado puede abrir la consola de su navegador y alterar variables de JavaScript. Por esa razón, **los precios, liquidaciones y particiones de fondos jamás se reciben del frontend**. El cliente solo envía el `iduId` y el backend recalcula y firma la transacción.
* **Protección de Datos Privados:** El servidor filtra metadatos EXIF sensibles antes de registrar coordenadas públicas.

### D. Modificabilidad y Escalabilidad
* **Modularidad ES Modules (`import / export`):** Cada archivo tiene un único propósito claro (*Single Responsibility Principle*). Si mañana se decide cambiar el diseño del lienzo de Canvas a WebGL, **únicamente se modifica `src/ui/canvas.js`**, sin tocar la lógica de negocio, ni los modales, ni la base de datos.
