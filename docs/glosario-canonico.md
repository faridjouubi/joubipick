# Glosario Canónico JoubiPick (v1.0.0)

**Estado:** fuente única de verdad para nombres, siglas y definiciones.
**Fecha:** 4 de diciembre de 2026.
**Regla:** si un documento, una pantalla o un comentario de código usa un término distinto al de este glosario, el término está mal y debe corregirse aquí o en el archivo que lo usa. No se admiten dos definiciones para la misma sigla.

---

## 1. Perfiles de usuario

| Sigla | Nombre canónico | Definición | Qué puede hacer |
| :--- | :--- | :--- | :--- |
| **P0** | Perfil Madre | Cuenta raíz fundacional del ecosistema. Reúne simultáneamente los atributos de PI, PE y PP. Está conectada a la **Nube Madre**. | Sembrar y gobernar la red; aportar la galería semilla; operar como origen del *cold-start*. |
| **PI** | Perfil usuario Inicial | Persona que entra sin identidad verificada, de forma anónima y gratuita. | Crear su GP, sus CP, explorar la UFI, participar en CJT y CC, comprar licencias contemplativas. |
| **PE** | Perfil usuario Especial | Usuario verificado (curador, coleccionista o aficionado con identidad validada). | Adquirir licencias comerciales, comisionar búsquedas, fundar CC, concursos e investigaciones. |
| **PP** | Perfil usuario Profesional | Operador económico pleno, con suscripción y acreditación profesional. | Comercializar a escala, emitir licencias, tokenizar, subastar y patrocinar CC. |
| **ADM** | Perfil Administrado | Perfil de administración y operación de la plataforma (moderación, usuarios y configuración). | Gestionar cuentas, aplicar el estado de control `&` y supervisar la operación. |
| **AUD** | Perfil Auditor | Perfil de solo lectura para auditoría y autoridad competente. | Consultar `audit_log` y evidencia criptográfica aislada; nunca monetiza ni edita obras. |

**Prohibido:** "Perfil Individual", "Perfil Emprendedor", "Perfil Especializado", "Perfil Partner", "Usuario Madre" (→ P0), "administradores" sin sigla (→ ADM).

---

## 2. Jerarquía del contenido fotográfico

De lo más amplio a lo más pequeño:

```
UFI  Universo Fotográfico Infinito      (el espacio navegable, sin límite)
 └── GFU  Galería Fotográfica Universal (todo lo publicado en la red)
      ├── GP  Galería Personal          (lo que cada usuario guarda en su dispositivo)
      │    ├── CP  Colección Personal   (nombre comercial: "colper")
      │    │    └── CJT  Conjunto Fotográfico (≥ 5 etiquetas atómicas en común)
      │    │         └── UF  Unidad Fotográfica (la fotografía como obra)
      │    │              ├── IDU  Identificación Única (su identificador)
      │    │              └── AD   Archivo Digital (el archivo binario)
      └── CC  Colección Colectiva       (obra de varios autores, curada)
```

| Sigla | Nombre canónico | Definición |
| :--- | :--- | :--- |
| **UFI** | Universo Fotográfico Infinito | El espacio visual total que el usuario recorre en el lienzo omnidireccional. No es una carpeta: es la experiencia de navegación sin bordes. |
| **GFU** | Galería Fotográfica Universal | El conjunto de todas las UF y AD publicados y compartidos en la red, más el banco de compensación inicial de la Nube Madre. |
| **GP** | Galería Personal | El conjunto de UF, AD, CJT y CP de un usuario en su dispositivo, con respaldo cifrado en su nube privada. |
| **CP** | Colección Personal | Agrupación curada, finita y con título propio, creada por un usuario. **Nombre comercial permitido: "colper".** |
| **CC** | Colección Colectiva | Agrupación temática finita donde convergen aportes de varios autores bajo un curador (PE o PP). |
| **CJT** | Conjunto Fotográfico | Grupo de UF que comparten al menos 5 etiquetas atómicas. Es la unidad de afinidad, no de curaduría. |
| **UF** | Unidad Fotográfica | La fotografía como obra individual. Es la unidad atómica del sistema. |
| **IDU** | Identificación Única | El identificador inmutable de una UF (y de su AD). **No es "Identificador Digital Único" ni "Identificador Único Universal".** |
| **AD** | Archivo Digital | El archivo binario (JPG, RAW, etc.) que contiene la imagen. Puede retirarse sin borrar la ficha IDU. |

**Regla de redacción:** nunca escribir "Foto / IDU" como si fueran lo mismo. La **UF** es la foto; el **IDU** es su identificación. Tampoco usar "galería universal infinita": son dos conceptos, **UFI** (espacio) y **GFU** (contenido).

---

## 3. Unidades de valor

| Sigla | Nombre canónico | Definición |
| :--- | :--- | :--- |
| **UVF** | Unidad de Valor Fotográfico | Unidad de medida del valor. Cada ponderación dimensional (`POND*`, `POND/`, etc.) se expresa en UVF dentro del rango `[0.0 – 1.0]`. |
| **JPK** | JoubiPick Unidad de Valoración Fotográfica | Unidad propia en la que se expresa el valor de una UF: parte de `JPK_base = 500·Ω^1.5`, crece según su singularidad relativa en la GFU (`Kc` frente a `N`) y baja por dilución en obras ordinarias al crecer `N`. Se convierte a USDT con `1 JPK = 0.05 USDT`. |

**Cadena de valor:** `UVF` (medida de las ponderaciones) → `POND` (suma ponderada) → `Ω` → `JPK` (valoración) → `VF` (valor en USDT) → precio de licencia (`VF × Φ`) → comisión dinámica → neto del autor.

---

## 4. Ponderaciones

Cinco dimensiones positivas y una penalización. No son seis dimensiones equivalentes.

| Sigla | Dimensión | Qué mide | Peso (`w`) |
| :--- | :--- | :--- | :--- |
| **POND\*** | Social | Objetos, personas, vestimenta, contexto, testimonio social. | `0.15` |
| **POND/** | Técnica | Calidad de captura, nitidez, rango dinámico, composición. | `0.25` |
| **POND+** | Artística | Estética, originalidad, narrativa visual, impacto emocional. | `0.25` |
| **POND$** | Comercial | Utilidad publicitaria, valor editorial, versatilidad de mercado. | `0.15` |
| **POND#** | Cultural | Tradición, memoria colectiva, patrimonio, relevancia geográfica. | `0.20` |
| **OPOND** | Negativa, inapropiada, ilícita | Riesgo ético/legal, contenido indebido, anomalía. **Resta**, no suma. | `λ = 2.0` |

### Fórmulas canónicas

```
POND = 0.15·POND* + 0.25·POND/ + 0.25·POND+ + 0.15·POND$ + 0.20·POND#
Ω (JPK) = POND − 2.0·OPOND            (nunca por debajo de 0)
```

- Si `OPOND > 0.50`, la UF queda **No disponible** (`&` no verificado), aunque su POND sea alto.
- Los pesos son los que ejecuta `server/config/economics.json`; cualquier cambio debe hacerse allí y replicarse en este glosario.

**Prohibido:** llamar "otra" o "control" a la sexta dimensión en documentos y pantallas. En código se admite `control` como nombre interno, pero `OPOND` es el nombre canónico.

---

## 5. Términos retirados y su reemplazo

| Término retirado | Usar en su lugar |
| :--- | :--- |
| Perfil Individual / Inicial | **PI** (Perfil usuario Inicial) |
| Perfil Emprendedor / Especializado | **PE** (Perfil usuario Especial) |
| Perfil Profesional / Partner | **PP** (Perfil usuario Profesional) |
| Usuario Madre / Nube Madre | **P0** (Perfil Madre) / Nube Madre |
| Identificador Digital Único / Identificador Único Universal | **IDU** (Identificación Única) |
| Foto individual | **UF** (Unidad Fotográfica) |
| conjunto / set | **CJT** (Conjunto Fotográfico) |
| colper (como concepto) | **CP** (Colección Personal), con "colper" como alias comercial |
| colección colectiva | **CC** (Colección Colectiva) |
| galería universal infinita | **UFI** y **GFU**, según corresponda |
| sexta dimensión "otra" | **OPOND** |
| POND (como puntaje único de una dimensión) | `POND*`, `POND/`, `POND+`, `POND$`, `POND#` según la dimensión |

---

## 6. Reglas de uso

1. **Primera mención:** sigla + nombre completo, por ejemplo "PI (Perfil usuario Inicial)". Después, solo la sigla.
2. **Documentos:** español, sin anglicismos innecesarios. `P_pick` y `Ω` se mantienen como notación matemática.
3. **Código:** las claves internas pueden conservar nombres históricos (`control`, `otra`, `colper`), pero deben aceptar y documentar el término canónico.
4. **Pantallas:** el usuario final ve el nombre completo o la sigla con su símbolo (`POND*`), nunca "otra".
5. **Cambio de definición:** se edita este archivo primero y luego se propaga; nunca al revés.
