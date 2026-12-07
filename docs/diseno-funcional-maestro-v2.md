# JoubiPick: Documento de Diseño Funcional Maestro (v2.0)

Este documento sintetiza y formaliza la reevaluación integral de la arquitectura funcional, el modelo de crecimiento exponencial, la taxonomía 6D, la política de no vacíos y la valorización algorítmica objetiva de **JoubiPick**.

---

## 1. Declaración de Principios y Razones Fundamentales

JoubiPick no es una red social de vanidad ni un banco de micro-stock tradicional; es un **ecosistema universal de preservación, exploración asociativa y monetización justa de la fotografía real**.

* **Anónimo:** Privacidad estricta por diseño. El usuario participa sin revelar identidad forzada. Su presencia en la red se basa en llaves criptográficas/IDU.
* **Universal:** Accesible globalmente mediante estándares PWA, operable en cualquier dispositivo sin intermediación de tiendas ni pasarelas cerradas.
* **Real:** Foco exclusivo en la captura empírica del mundo real, excluyendo saturación sintética o generación artificial engañosa.
* **No Manipulado:** Eliminación de algoritmos conductuales basados en "likes" o dopamina. El posicionamiento se rige por coocurrencia léxica, afinidad espacial y dimensiones objetivas.

### Los 9 Pilares de Aporte y Trascendencia
1. **Trascendencia:** Construcción de una memoria fotográfica histórica universal preservada en el tiempo (Cápsulas de Tiempo).
2. **Aporte:** Democratización del acceso al patrimonio visual global sin barreras comerciales arbitrarias.
3. **Aseguramiento:** Criptografía y trazabilidad de autoría (IDU inmutable) y respaldo distribuido local/nube.
4. **Comercio:** Reparto de ingresos descentralizado, transparente y dinámico en stablecoins.
5. **Diversión:** Gamificación asociativa explorando relaciones semánticas en el lienzo omnidireccional.
6. **Recreación:** Deambulación visual estética fluida y libre de publicidad invasiva.
7. **Conocimiento:** Cartografía demográfica georreferenciada de la actividad humana para investigadores y colectivos (Atlas Fotográfico).
8. **Información:** Documentación testimonial de eventos, oficios, realidades gremiales y cambios geográficos.
9. **Educación:** Fomento de la apreciación técnica, artística y contextual del hecho fotográfico.

---

## 2. Niveles de Perfil y Modelo de Cuentas

```
[ P0 · Perfil Madre / Nube Madre ]
  │
  ├── PI (Perfil de usuario Inicial): Anónimo, Gratuito, GP, CP y participación en CJT/CC
  ├── PE (Perfil de usuario Especial): Identidad Verificada, licencias comerciales, CC curadas
  ├── PP (Perfil de usuario Profesional): Suscripción, tokenización, subastas y patrocinio
  ├── ADM (Perfil Administrado): administración, moderación y estado de control (&)
  └── AUD (Perfil Auditor): consulta de audit_log y evidencia, solo lectura
```

> Definición normativa de cada perfil: `docs/glosario-canonico.md`.

### A. PI (Perfil de usuario Inicial - Acceso Universal Gratuito)
* **Ingreso:** Gratuito, sin registro invasivo, cuenta anónima con Identificación Única (IDU/DID).
* **Funcionalidad:**
  * Crea y categoriza su propia **GP (Galería Personal)** y sus **CP (Colecciones Personales, "colper")**.
  * Comparte CP privadas con contactos seleccionados mediante enlace criptográfico seguro.
  * Explora la **UFI (Universo Fotográfico Infinito)** y visualiza la ficha de ponderaciones (5 POND + OPOND) de cualquier UF.
  * Participa de forma anónima en CJT y CC generales.

### B. PE (Perfil de usuario Especial - Curador / Coleccionista / Aficionado Verificado)
* **Ingreso:** Validación de datos mínimos y reputación en el ecosistema.
* **Funcionalidad:**
  * Capacidad de **adquirir licencias comerciales** (modalidad compartida o exclusiva).
  * Solicitar y comisionar temáticas fotográficas a la comunidad para fines comerciales o de investigación.
  * Exponer obras como aficionado con respaldo de un PP o vía auto-patrocinio.
  * Fundar concursos temáticos, investigaciones colaborativas y **CC** avanzadas.

### C. PP (Perfil de usuario Profesional - Operador Económico Pleno)
* **Ingreso:** Suscripción anual o eventual / acreditación profesional.
* **Funcionalidad:**
  * Comercialización de alto volumen y emisión de licencias profesionales.
  * **Tokenización:** Capacidad de acuñar y gestionar tokens fotográficos para obras excepcionales.
  * Creación y patrocinio de exposiciones y colecciones colectivas propias o de terceros.
  * Gestión de subastas fotográficas y campañas de visibilidad y mercadeo en la red.

---

## 3. Jerarquía y Mecánica de Contenido

La jerarquía completa se define en `docs/glosario-canonico.md`: `UFI ⊃ GFU ⊃ GP ⊃ CP ⊃ CJT ⊃ UF ⊃ (IDU, AD)`.

1. **UF (Unidad Fotográfica) y su IDU (Identificación Única):** La UF es la fotografía como obra individual; el IDU es su identificador inmutable:
   $$\text{IDU} = \text{Hash}(\text{Usuario} \parallel \text{GP} \parallel \text{Ubicación Macro} \parallel \text{Timestamp})$$
2. **CJT (Conjunto Fotográfico):** Grupo de UF que comparten al menos 5 etiquetas atómicas; es la unidad de afinidad.
3. **CP (Colección Personal, "colper"):** Conjunto finito, curado y con título propio creado por un usuario a partir de sus UF o selecciones.
4. **GP (Galería Personal):** El repositorio completo que contiene múltiples CP, CJT, UF y AD de un usuario en su dispositivo, con respaldo cifrado en su nube privada compartida.
5. **CC (Colección Colectiva):** Conjunto temático finito patrocinado por un curador (PE o PP) donde convergen aportes de múltiples autores.
6. **GFU (Galería Fotográfica Universal) y UFI (Universo Fotográfico Infinito):** La GFU es todo lo publicado en la red; la UFI es el espacio navegable infinito que la recorre.
7. **Difusión Externa (Estrategia Viral del Periodista):**
   * Un curador o periodista puede generar un enlace público hacia su colección.
   * En web abierta o redes se muestra una **previsualización de la colección finita**.
   * Al interactuar, se invita al usuario a ingresar a JoubiPick para disfrutar de la experiencia omnidireccional completa de la UFI (Universo Fotográfico Infinito) y explorar la GFU (Galería Fotográfica Universal).

---

## 4. Política de Pantalla Plena y Mosaico Infinito sin Vacíos

El mosaico fotográfico omnidireccional **nunca puede presentar pantallas blancas o huecos desiertos**, independientemente del nivel de zoom o de la etapa de adopción:

1. **Compensación de Red Inicial (Cold-Start Madre):**
   * El sistema arranca con la **Nube Madre**, suplementada con repositorios de imágenes públicas abiertas de alta calidad categorizadas bajo el estándar JoubiPick.
2. **Repetición Armónica de Patrones:**
   * Al navegar en un espacio infinito, si una búsqueda específica arroja un número limitado de resultados, el motor espacial reubica y replica armónicamente las imágenes relacionadas a lo largo de la cuadrícula, combinándolas con nodos conectores semánticos para preservar la densidad visual.
3. **Control de Zoom y Densidad Dinámica:**
   * **Zoom-In:** Se revelan detalles y se magnifica la obra focal bajo el efecto lente.
   * **Zoom-Out:** La cuadrícula se densifica exponencialmente, agrupando miles de imágenes en mosaicos continuos sin pérdida de rendimiento.

---

## 5. Dinámica de Búsqueda Asociativa en el Lienzo ("Pick")

```
[ Búsqueda Inicial ] ──> [ Mosaico Relacionado ] ──> [ Pick: Selección Etiquetas ] ──> [ Reorganización Dinámica ]
   (Palabras Clave)          (Fotos Cercanas)            (Refinamiento de Búsqueda)           (Navegación Omnidireccional)
```

1. **Inyección de Entrada:** El usuario ingresa un término inicial (por texto, voz, foto o coordenadas).
2. **Despliegue del Mosaico:** Se presentan las imágenes con mayor afinidad inicial.
3. **Perfilado por Pick:** El sistema extrae y suma las etiquetas atómicas ponderadas presentes en las fotos más cercanas.
4. **Desplazamiento Omnidireccional:** A medida que el usuario navega el lienzo, la cuadrícula va asimilando y mostrando nuevas fotos gobernadas por la coocurrencia de las etiquetas de las obras que van entrando al campo visual.

---

## 6. Escala y Curva de Crecimiento de Usuarios

JoubiPick proyecta su adopción a través de 8 fases estructuradas:

$$\begin{array}{rlr}
\text{Fase 0:} & \text{Origen / Nube Madre} & 1 \\
\text{Fase 1:} & \text{Círculo íntimo (Amigos)} & 7 \\
\text{Fase 2:} & \text{Conocidos y primeros creadores} & 75 \\
\text{Fase 3:} & \text{Referenciados de conocidos} & 750 \\
\text{Fase 4:} & \text{Promoción orgánica en redes} & 7.500 \\
\text{Fase 5:} & \text{Estrategia de mercadeo y prensa} & 75.000 \\
\text{Fase 6:} & \text{Alianzas estratégicas globales y festivales} & 750.000 \\
\text{Fase 7:} & \text{Crecimiento derivado exponencial} & 7.500.000 \\
\end{array}$$

---

## 7. Cadena única de valorización

El precio se calcula **exclusivamente en servidor** con una sola cadena, implementada en `server/economics.js`. La fuente normativa completa es `docs/diccionario-y-formulas.md`; aquí se resume.

### A. Ponderación y penalización
$$V = \langle POND^*, POND^{/}, POND^{+}, POND^{\$}, POND^{\#} \rangle$$
$$\text{POND} = 0.15 \cdot POND^* + 0.25 \cdot POND/ + 0.25 \cdot POND+ + 0.15 \cdot POND\$ + 0.20 \cdot POND\#$$
$$\Omega = \max(0,\; \text{POND} - 2.0 \cdot OPOND)$$
*(Si `OPOND > 0.50`, la UF queda No disponible.)*

### B–D. Singularidad relativa, JPK y VF (v3.1)
El cálculo oficial vigente (ponderación dimensional $\Omega$, singularidad relativa frente al universo $N$, dilución de obras ordinarias, conversión `JPK → VF`) se rige por `docs/diccionario-y-formulas.md` y se ejecuta exclusivamente en `server/economics.js`.

### E. Licencias y comisión
Precio de licencia = `VF × Φ`, con `Φ`: contemplativa `0.005`, parcial `0.10`, total `1.00`.

La comisión se aplica por **tramos marginales** (15% / 10% / 7% / 5% / 3%), con mínimo de `$0.01` y techo del 50% del monto. **No existe reparto fijo 85/15.** Ver `docs/modelo-economico-dinamico.md`.

---

## 8. Arquitectura de Almacenamiento Distribuido y Metadatos Globales

1. **Galería Local + Respaldo Cifrado:** Cada usuario conserva sus imágenes en su dispositivo local, respaldando miniaturas y metadatos en su nube personal segura cifrada con su propia llave.
2. **Metadata Universal Georreferenciada:** A nivel de protocolo se indexan únicamente metadatos anonimizados y normalizados que alimentan el **Atlas Fotográfico**, habilitando estudios sociológicos, demográficos y científicos a escala global sin vulnerar la identidad individual de ningún usuario.
3. **Módulo de Tokenización:** En el caso de obras excepcionales con valoración $\Omega \geq 0.90$ y `OPOND` bajo, los perfiles PP pueden solicitar el anclaje criptográfico para subasta internacional.

---

## 9. Sistema Visual Oficial (Material Design 3 / Google One)

Toda la plataforma —teclas, barras superior e inferior, menús, cajas flotantes sobre el mosaico, tarjetas **5 POND + OPOND** y vistas de cuenta— sigue estrictamente este lenguaje visual (definido en `src/ui/themes.css`, `src/ui/layout.css` y `src/ui/modals.css`):

1. **Superficies y aireación:** fondo claro `#F8F9FA` con grilla sutil `#E0E3E7`, superficies `#FFFFFF` y variantes `#F1F3F4`, con bordes finos `1px solid #DADCE0`.
2. **Tipografía y jerarquía:** fuentes libres bajo licencia SIL Open Font License 1.1 (**Outfit** para logotipo/títulos geométricos y **Plus Jakarta Sans** para cuerpo/interfaz, empaquetadas localmente sin fuentes propietarias); texto principal `#202124`, secundario `#5F6368` e iconografía lineal `#3C4043`.
3. **Logotipo:** `Joubi` en cuatricolor (`#1A73E8`, `#EA4335`, `#FBBC05`, `#1A73E8`, `#34A853`) seguido de `Pick` en `#202124`.
4. **Teclas, pills y estados activos:**
   * Botón de acción principal (`pick`, `"Actualizar"`, `"Guardar"`, `"Filtrar UFI"`): pill redondeado en azul profundo `#0B57D0` con texto blanco.
   * Elemento activo de menú, chips seleccionados y etiqueta *"Foco Central"*: contenedor pill `#D3E3FD` con texto `#041E49`.
   * Cajas flotantes y tarjetas de contenido: radios de `16px` a `24px`, elevación suave (`rgba(60, 64, 67, 0.14)`), y enlace de acción en `#0B57D0`.
