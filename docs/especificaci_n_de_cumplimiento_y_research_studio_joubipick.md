# Especificación Técnica de Cumplimiento Normativo, Alcance Territorial y Research Studio (`v1.0.0`)

Este documento consolida la arquitectura funcional, legal y analítica de **JoubiPick** para su integración directa en **Antigravity**, complementando `JOUBIPICK_BLUEPRINT_ARQUITECTURA`, `PROTOCOLO_ANALISIS_IMAGENES_JOUBIPICK` y el archivo maestro `data/joubipick-master-schema-v1.0.0.ndjson`.

---

## 1. Gobernanza Económica y Propiedad de Activos

* **Costo inicial:** `$0.00` para exploración y configuración básica.
* **Propiedad de activos:** Las imágenes originales pertenecen exclusivamente al usuario que las publica; la data estructurada generada (fichas `IDU`, etiquetas atómicas, ponderaciones `POND`, `CJT`, `CP` y `CC`, y analítica agregada) pertenece a **JoubiPick**.
* **Mediación exclusiva:** No se permiten ventas directas externas fuera de la plataforma. Toda transacción, licencia (`Contemplativa`, `Parcial`, `Total`), estudio o colección patrocinada (`PP`) se liquida mediante mediación interna en la app, expresada en **centavos** y su equivalencia operativa en **USDT**.

---

## 2. Calibración Dimensional, Etiquetado Atómico y Singularidad

* **Etiquetas atómicas simples:** Palabras individuales normalizadas en minúsculas (`a-z`), sin tildes, sin guiones ni frases compuestas, con un **tope máximo de `180` etiquetas únicas por ficha `IDU`**.
* **Ponderaciones (`POND_i = n / K`) y penalización:**
  1. **Social (`POND*`):** $K = 42$
  2. **Técnica (`POND/`):** $K = 30$
  3. **Artística (`POND+`):** $K = 24$
  4. **Comercial (`POND$`):** $K = 22$
  5. **Cultural (`POND#`):** $K = 20$
  6. **OPOND (`&`):** penalización negativa, inapropiada o ilícita; `λ = 2.0` y bloqueo si supera `0.50`.
* **CJT y CP/CC:** Las coincidencias de al menos `5` etiquetas atómicas entre fichas forman **CJT (Conjuntos Fotográficos)**; uno o varios CJT integran una **CP (Colección Personal, "colper")** o una **CC (Colección Colectiva)**.
* **Singularidad:** Se determina por el grado de diferenciación de etiquetas y la pertenencia a conjuntos. Cuando una ficha no pertenece a ningún conjunto (`belongsToAnySet === false`), activa el indicador de **alta Singularidad** (`highSingularityByUnsetStatus: true`), operando de manera totalmente independiente del estado de **Control / Integridad (`&`)**.

---

## 3. Cumplimiento Normativo, Tolerancia Cero y Cuarentena (`&`)

**JoubiPick** opera bajo tolerancia cero frente a cualquier actividad ilícita (tráfico de personas, explotación sexual infantil o delitos graves), exigiendo confirmación expresa de mayoría de edad y consentimiento legal (`adultLegalConsentConfirmed: true`).

### Flujo de Moderación y Retención
1. **Compuerta Previa a la Ingesta (`pre_ingest_gate`):** Verificación de consentimiento adulto, validación de hash criptográfico/perceptual (`SHA-256`) y clasificación de seguridad antes de cualquier indexación pública.
2. **Estados de Control / Integridad (`&`):**
   * `verificado`: Registro lícito apto para exploración, conjuntos y analítica agregada.
   * `retirado_anonimizado`: Imagen binaria eliminada por reclamo de derechos de autor o solicitud de privacidad; se purgan el `userId` y `reservedData.geoExact`. La ficha `IDU` residual puede conservarse únicamente en agregados estadísticos anónimos bajo *k*-anonimato ($N \ge 5$).
   * `cuarentena_judicial`: Ante detección de delitos graves, la imagen se bloquea inmediatamente y se retira de todo acceso comercial o público. Se preserva únicamente la evidencia criptográfica mínima requerida por ley en aislamiento estricto para `AUD` o autoridad judicial competente, bloqueando cualquier monetización o inclusión en estudios comerciales.
3. **Auditoría Inmutable (`audit_log`):** Cada evento registra `incidentId`, `triggerSource`, `actionTaken`, `timestamp`, `ruleSetVersion` y firma de auditoría.

---

## 4. Control de Alcance Geográfico y Difusión en Perfil (`diffusionSettings`)

El usuario gestiona el alcance de sus publicaciones lícitas desde su perfil o selector de ubicación equivalente, manteniendo siempre aislada la ubicación exacta:

* **`reservedData.geoExact`:** Permanece estrictamente aislado (`null` en vistas públicas, comerciales y de investigación estándar).
* **`publicData.geoMacro`:** Ámbito territorial relativo confirmado por el usuario mediante dos vías:
  * **Mapa con ubicación actual GPS (`map_current_gps_macro`):** Convierte la referencia del dispositivo en una zona macro agregada sin exponer coordenadas precisas.
  * **Selector jerárquico e hitos públicos (`administrative_and_public_landmark`):** País, provincia/estado, ciudad, pueblo/localidad, sector o hitos referenciales públicos.
* **Modos de difusión (`visibilityScope`):**
  1. `global_out_of_locality` *(por defecto)*: Las publicaciones personales o familiares lícitas quedan disponibles para búsquedas y analítica agregada desde orígenes externos a su localidad geográfica sin revelar `geoExact`.
  2. `own_locality_only`: Restringe la visibilidad de publicaciones de vida privada al ámbito local o sector definido por el usuario.
  3. `local_commercial_promo`: Habilita la difusión orientada a productos, sitios, locales o comercios dentro de la propia localidad o hito público configurado, bajo mediación exclusiva dentro de la app.

---

## 5. Módulo Privado: Enterprise & Research Studio (`/enterprise/research-studio`)

Entorno restringido para grandes patrocinantes (`PP`), analistas (`PE` con `dataConfirmed === true`), administradores (`ADM`), auditores (`AUD`) y protocolos judiciales autorizados:

* **Trazabilidad Numérica Obligatoria:** Toda conclusión analítica cita el identificador de consulta (`queryId`), volumen exacto de `IDU` evaluados, conjuntos asociados, distribución dimensional (`* / + $ #`) y `ruleSetVersion`.
* **Privacidad por Diseño:** Aplica umbral mínimo de *k*-anonimato ($N \ge 5$ registros por zona `geoMacro`) y mantiene `exposeGeoExact: false`.
* **Presets Espaciales y Matrices de Coocurrencia:**
  * **Consumo y Cultura (`preset-cultura-gastronomia-01`):** Etiquetas como `arepa`, `desayuno`, `comida`, `familia`, segmentadas por franja horaria y sector/hito público.
  * **Seguridad y Peritaje (`preset-seguridad-riesgo-01`):** Etiquetas como `armas`, `alcohol`, `drogas`, `violencia`, `pelea`, `robo`, `accidente`, `llorar`, `dolor`, `miedo`, para análisis preventivo, territorial o pericial bajo control estricto de `audit_log`.

---

## 6. Lote de Prueba Incluido (`data/joubipick-master-schema-v1.0.0.ndjson`)

* **Colección:** `col-prueba-2-imagenes-01`
* **Conjunto:** `set-20261203-retrato-interior-01` (`13` etiquetas atómicas compartidas)
* **Fichas `IDU`:**
  * `IDU-20261203-WA0048` (`31` etiquetas atómicas únicas, `& = verificado`, `geoExact = null`)
  * `IDU-20261203-141935` (`19` etiquetas atómicas únicas adicionales, `& = verificado`, `geoExact = null`)