# Mapa de Navegación JoubiPick (Editable)

## 1. Árbol desplegado

# [IMPLEMENTADO] **JoubiPick App (Línea oficial src/ + server/)** — *PWA Material Design 3 + Servidor soberano v3.1*
  - [IMPLEMENTADO] **1. Apertura y Sesión (index.html + main.js)** — *Primera interacción al abrir en el teléfono*
    - [IMPLEMENTADO] **Splash blanco con logotipo JoubiPick (Outfit OFL 1.1)** — *Se desvanece (~380ms) dando paso a barras y mosaico*
    - [IMPLEMENTADO] **Restauración de última sesión (cámara, filtros, perfil)** — *Guardado automático en localStorage; si es 1ra vez abre vista inicial*
    - [IMPLEMENTADO] **Deep Links compartidos (?idu= / /idu/ y ?cp= / /cp/)** — *Centra automáticamente la UF o abre la CP compartida; botones Compartir UF y Compartir GP/CP*
  - [IMPLEMENTADO] **2. Barra Superior (top-bar-container)** — *Visible sobre el mosaico tras la transición inicial*
    - [IMPLEMENTADO] **Botón Hamburguesa / Atrás** — *Cierra capa flotante abierta o abre menú principal*
    - [IMPLEMENTADO] **Logotipo JoubiPick** — *Tocar restablece la vista inicial del UFI*
    - [IMPLEMENTADO] **Tecla "entrada" (despliegue de entrada)** — *4 puertas de entrada al mosaico*
      - [IMPLEMENTADO] **Texto: búsqueda por título o etiqueta atómica** — *Filtra el lienzo UFI en tiempo real*
      - [PENDIENTE] **Audio: búsqueda por voz** — *aplicas servicio gratuito de reconocimiento de voz para pasar a texto las palabras para la busqueda*
      - [IMPLEMENTADO] **Imagen / UF: subir y evaluar foto del dispositivo** — *Envía a POST /api/ingest/evaluate en el servidor*
      - [PENDIENTE] **Ubicación macro: filtro por ciudad** — *Solo nivel macro; geoExact permanece en null, cuando el usuario selecciona una entrada por ubicación cambia el fondo de mosaico fotografico y aparece un mapa para navegar en el y selecionar mas nombres de lugares para su busqueda junto con las palabras con entrada de texto para una busqueda mas precisa*
    - [IMPLEMENTADO] **Botón Cuadrícula 3×3 (Accesos rápidos)** — *Conteo activo + atajos a cuenta, subida, GP y restablecer*
    - [PARCIAL] **Avatar de Perfil (PI / PE / PP) → Vista Cuenta y Almacenamiento** — *Diseño Material Design 3 implementado; falta backend de cuentas reales*
      - [PARCIAL] **Tarjeta Plan Actual + botón "Actualizar"** — *Cambia perfil en sesión; falta verificación real PE y suscripción PP*
      - [PARCIAL] **Tarjeta Almacenamiento (% uso y UF en GP / CP)** — *Lee conteo local GP; falta cuota real en nube privada*
      - [PARCIAL] **Tarjeta Copia de Seguridad** — *Indica estado de conexión; falta respaldo cifrado real en servidor/nube*
      - [PARCIAL] **Tarjeta Liberar Espacio** — *Restablece filtros/vista; falta limpieza selectiva de caché SW e imágenes*
  - [IMPLEMENTADO] **3. Lienzo Omnidireccional UFI (src/ui/canvas.js)** — *Área central fotográfica con efecto lente e inercia*
    - [IMPLEMENTADO] **Carga desde servidor (GET /api/feed) y malla sin huecos** — *Si el servidor no responde, usa SEED_DATA de respaldo*
    - [PENDIENTE] **Miniaturas propias optimizadas (WebP <= 8 KB en CDN/R2)** — *Falta reemplazar URLs externas de Unsplash por activos propios ligeros*
    - [IMPLEMENTADO] **Tocar cualquier UF → Ficha flotante 5 POND + OPOND** — *Despliega las 6 tarjetas sobre el mosaico*
      - [IMPLEMENTADO] **Tarjetas POND* / POND/ / POND+ / POND$ / POND# + OPOND (UVF)** — *Incluye IDU, AD, geo macro protegida y alerta si OPOND > 0.50*
      - [IMPLEMENTADO] **Métricas Ω (UVF), Clúster Kc, JPK y VF (USDT) v3.1** — *Calculado en servidor con singularidad relativa y dilución ordinaria*
      - [PARCIAL] **Botón "Guardar UF en GP / CP"** — *Guarda en localStorage; falta crear múltiples CP con título y descripción*
      - [IMPLEMENTADO] **Botones de Licencia (Total / Parcial / Contemplativa)** — *Cotiza en /api/licenses/quote y confirma en /api/payments/confirm*
      - [PENDIENTE] **Saldo prepagado JPK + Pasarela real USDT/USDC** — *Falta monedero interno en JPK para micropagos y pasarela Web3 real*
  - [IMPLEMENTADO] **4. Barra Inferior (bottom-bar-container)** — *Controles principales de navegación y curaduría*
    - [IMPLEMENTADO] **Tecla Menú (≡) — Despliegue de secciones** — *Cajas flotantes organizadas por perfil*
      - [PARCIAL] **Principal · Almacenamiento y GP (GP, CP, CC)** — *GP/CP local funciona; falta módulo real de Colecciones Colectivas (CC)*
      - [IMPLEMENTADO] **Administrar selección (UFI / GFU)** — *Explorar todo, subir UF/AD y filtro por ubicación macro*
      - [IMPLEMENTADO] **Ponderaciones (5 POND + OPOND)** — *Inspección del foco central y referencia de símbolos*
      - [PARCIAL] **Beneficios y mercado (JPK / VF)** — *Cotiza en vivo; falta panel de ventas, subastas, crear CP/CC y certificados IDU*
      - [PARCIAL] **Joubi AI · Taxonomía atómica** — *Falta conectar API multimodal real usando docs/system-prompt-ingesta.md*
      - [PARCIAL] **Configuración y perfil (PI / PE / PP)** — *Selector funcional en sesión; falta login/autenticación y gestión de claves*
      - [PARCIAL] **Pie: Ayuda · Política de Privacidad · Condiciones** — *Muestra avisos cortos; faltan vistas informativas completas*
    - [IMPLEMENTADO] **Tecla "pick" — Selección multidimensional** — *Filtra UFI combinando múltiples etiquetas por categoría*
      - [IMPLEMENTADO] **Categorías (Vehículos, Naturaleza, Arquitectura/Arte, Otros)** — *Chips activos en pill azul suave y contador en vivo*
      - [PENDIENTE] **Vista de CJT (Conjuntos >= 5 etiquetas) y creador de CP** — *Falta interfaz para agrupar resultados de Pick en una nueva CP titulada*
    - [IMPLEMENTADO] **Tecla Inicio (⌂)** — *Cierra capas, limpia filtros y centra el mosaico UFI*
  - [PARCIAL] **5. Servidor Soberano y Módulos sin Pantalla aún (server/)** — *Lógica matemática lista y probada (3/3 suites); faltan BD y paneles admin*
    - [IMPLEMENTADO] **Motor Económico v3.1 (economics.js + economics.json)** — *5 POND + OPOND, singularidad relativa, dilución ordinaria y tramos 15%→3%*
    - [PENDIENTE] **Piso de costo intrínseco parametrizado (C_rep) en licencia Total** — *Falta definir tabla por nivel de producción y añadirla a economics.json*
    - [PENDIENTE] **Persistencia en Base de Datos real (SQLite / PostgreSQL)** — *Hoy vive en memoria RAM; al reiniciar servidor se pierden ingestas y recibos*
    - [PARCIAL] **Panel de Control (&) y Moderación (ADM / AUD)** — *Endpoint /api/control/transition listo; falta pantalla para ADM y AUD*
    - [PARCIAL] **Enterprise & Research Studio (k-anonimato >= 5)** — *Endpoint /api/enterprise/research-studio listo; falta interfaz web para PE/PP/AUD*
    - [PENDIENTE] **Consola P0 (Perfil Madre / Nube Madre)** — *Falta herramienta para sembrar y administrar el catálogo inicial en producción*


## 2. Diagrama Mermaid

```mermaid
flowchart LR
  root["JoubiPick App (Línea oficial src/ + server/)"]:::done
  root --> open
  open["1. Apertura y Sesión (index.html + main.js)"]:::done
  open --> open-splash
  open-splash["Splash blanco con logotipo JoubiPick (Outfit OFL 1.1)"]:::done
  open --> open-session
  open-session["Restauración de última sesión (cámara, filtros, perfil)"]:::done
  open --> open-deeplink
  open-deeplink["Deep Links compartidos (?idu= / /idu/ y ?cp= / /cp/)"]:::done
  root --> topbar
  topbar["2. Barra Superior (top-bar-container)"]:::done
  topbar --> top-burger
  top-burger["Botón Hamburguesa / Atrás"]:::done
  topbar --> top-logo
  top-logo["Logotipo JoubiPick"]:::done
  topbar --> top-entrada
  top-entrada["Tecla 'entrada' (despliegue de entrada)"]:::done
  top-entrada --> ent-texto
  ent-texto["Texto: búsqueda por título o etiqueta atómica"]:::done
  top-entrada --> ent-audio
  ent-audio["Audio: búsqueda por voz"]:::todo
  top-entrada --> ent-img
  ent-img["Imagen / UF: subir y evaluar foto del dispositivo"]:::done
  top-entrada --> ent-geo
  ent-geo["Ubicación macro: filtro por ciudad"]:::todo
  topbar --> top-grid
  top-grid["Botón Cuadrícula 3×3 (Accesos rápidos)"]:::done
  topbar --> top-avatar
  top-avatar["Avatar de Perfil (PI / PE / PP) → Vista Cuenta y Almacenamiento"]:::partial
  top-avatar --> acc-plan
  acc-plan["Tarjeta Plan Actual + botón 'Actualizar'"]:::partial
  top-avatar --> acc-storage
  acc-storage["Tarjeta Almacenamiento (% uso y UF en GP / CP)"]:::partial
  top-avatar --> acc-backup
  acc-backup["Tarjeta Copia de Seguridad"]:::partial
  top-avatar --> acc-clean
  acc-clean["Tarjeta Liberar Espacio"]:::partial
  root --> canvas
  canvas["3. Lienzo Omnidireccional UFI (src/ui/canvas.js)"]:::done
  canvas --> can-feed
  can-feed["Carga desde servidor (GET /api/feed) y malla sin huecos"]:::done
  canvas --> can-media
  can-media["Miniaturas propias optimizadas (WebP <= 8 KB en CDN/R2)"]:::todo
  canvas --> can-foco
  can-foco["Tocar cualquier UF → Ficha flotante 5 POND + OPOND"]:::done
  can-foco --> ficha-dims
  ficha-dims["Tarjetas POND* / POND/ / POND+ / POND$ / POND# + OPOND (UVF)"]:::done
  can-foco --> ficha-metrics
  ficha-metrics["Métricas Ω (UVF), Clúster Kc, JPK y VF (USDT) v3.1"]:::done
  can-foco --> ficha-gp
  ficha-gp["Botón 'Guardar UF en GP / CP'"]:::partial
  can-foco --> ficha-lic
  ficha-lic["Botones de Licencia (Total / Parcial / Contemplativa)"]:::done
  can-foco --> ficha-wallet
  ficha-wallet["Saldo prepagado JPK + Pasarela real USDT/USDC"]:::todo
  root --> bottombar
  bottombar["4. Barra Inferior (bottom-bar-container)"]:::done
  bottombar --> bot-menu
  bot-menu["Tecla Menú (≡) — Despliegue de secciones"]:::done
  bot-menu --> menu-principal
  menu-principal["Principal · Almacenamiento y GP (GP, CP, CC)"]:::partial
  bot-menu --> menu-admin
  menu-admin["Administrar selección (UFI / GFU)"]:::done
  bot-menu --> menu-pond
  menu-pond["Ponderaciones (5 POND + OPOND)"]:::done
  bot-menu --> menu-mercado
  menu-mercado["Beneficios y mercado (JPK / VF)"]:::partial
  bot-menu --> menu-ai
  menu-ai["Joubi AI · Taxonomía atómica"]:::partial
  bot-menu --> menu-config
  menu-config["Configuración y perfil (PI / PE / PP)"]:::partial
  bot-menu --> menu-legal
  menu-legal["Pie: Ayuda · Política de Privacidad · Condiciones"]:::partial
  bottombar --> bot-pick
  bot-pick["Tecla 'pick' — Selección multidimensional"]:::done
  bot-pick --> pick-cats
  pick-cats["Categorías (Vehículos, Naturaleza, Arquitectura/Arte, Otros)"]:::done
  bot-pick --> pick-cjt
  pick-cjt["Vista de CJT (Conjuntos >= 5 etiquetas) y creador de CP"]:::todo
  bottombar --> bot-home
  bot-home["Tecla Inicio (⌂)"]:::done
  root --> backend
  backend["5. Servidor Soberano y Módulos sin Pantalla aún (server/)"]:::partial
  backend --> srv-econ
  srv-econ["Motor Económico v3.1 (economics.js + economics.json)"]:::done
  backend --> srv-crep
  srv-crep["Piso de costo intrínseco parametrizado (C_rep) en licencia Total"]:::todo
  backend --> srv-db
  srv-db["Persistencia en Base de Datos real (SQLite / PostgreSQL)"]:::todo
  backend --> srv-control
  srv-control["Panel de Control (&) y Moderación (ADM / AUD)"]:::partial
  backend --> srv-studio
  srv-studio["Enterprise & Research Studio (k-anonimato >= 5)"]:::partial
  backend --> srv-p0
  srv-p0["Consola P0 (Perfil Madre / Nube Madre)"]:::todo
  classDef done fill:#e6f4ea,stroke:#1e8e3e,color:#0d652d
  classDef partial fill:#fef7e0,stroke:#e37400,color:#713f12
  classDef todo fill:#fce8e6,stroke:#d93025,color:#a50e0e
```
