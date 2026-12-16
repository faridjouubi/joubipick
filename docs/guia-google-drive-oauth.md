# Guía de Continuidad en Google Drive (`/JoubiPick/`) · Costo Cero ($0/mes)

Esta guía explica cómo habilitar el conector soberano **Google Drive (`/JoubiPick/`) ↔ UFI** en **JoubiPick** usando únicamente la capa gratuita de Google Cloud Console (sin tarjetas de pago ni servidores intermedios).

> *Un desarrollo del Centro Integrado de Pensamiento · C.I.P.*

---

## ¿Qué crea y cómo protege tu privacidad?

- **Permiso mínimo (`https://www.googleapis.com/auth/drive.file`):** alcance no sensible; la aplicación **únicamente** puede leer y administrar las carpetas y archivos creados por la propia app JoubiPick, jamás el resto de tu Google Drive.
- **`/JoubiPick/originales/`:** resguarda cada fotografía HD original con el formato `<IDU>__<nombreArchivo>`. Así, aunque cambies de teléfono o borres el caché del navegador, el original sigue disponible para su entrega ante la venta de una licencia.
- **`/JoubiPick/indice_ad_idu.json`:** respaldo incremental automático de tus fichas **AD/IDU**, favoritos **GP** y colecciones comerciales **CP/CC**.
- **Privacidad estricta (`geoExact: null`):** antes de exportar al índice en Drive o publicar fichas livianas hacia un nodo **UFI**, todas las coordenadas exactas se aíslan en `null`.

---

## Configuración gratuita en Google Cloud Console (4 pasos)

1. **Crear proyecto ($0/mes):**
   - Ingresa a [Google Cloud Console](https://console.cloud.google.com/) con tu cuenta de Google.
   - Crea un proyecto nuevo (por ejemplo, `JoubiPick-Continuidad`). No requiere cuenta de facturación.

2. **Habilitar Google Drive API:**
   - Ve a **API y servicios → Biblioteca**, busca **Google Drive API** y pulsa **Habilitar**.

3. **Pantalla de consentimiento OAuth (`drive.file`):**
   - Ve a **API y servicios → Pantalla de consentimiento de OAuth** (tipo **Externo**).
   - Completa nombre de la app (`JoubiPick`) y correo de soporte.
   - En **Permisos (Scopes)** agrega **únicamente**:
     - `https://www.googleapis.com/auth/drive.file`
   - Este permiso está clasificado como **no sensible**, por lo que no requiere auditoría pagada CASA. Mientras estés en modo prueba puedes añadir tu correo en *Usuarios de prueba* (o publicar la app cuando desees abrirla a todos los usuarios).

4. **Crear ID de cliente OAuth 2.0 (Aplicación web):**
   - Ve a **API y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth**.
   - Elige **Aplicación web**.
   - En **Orígenes autorizados de JavaScript**, agrega:
     - `https://faridjouubi.github.io`
     - `http://localhost:5173` (para desarrollo local)
     - `https://localhost` y `http://localhost` (para el APK Android compilado con Capacitor)
   - Copia el **ID de cliente** (`1234567890-xxxx.apps.googleusercontent.com`).

---

## Activar en JoubiPick

### Opción A — Directamente dentro de la app
1. Abre **Menú → Principal · Almacenamiento y GP** (carpeta **Galeria JoubiPick**).
2. En la tarjeta **Continuidad · Google Drive (`/JoubiPick/`)**, abre **Configurar OAuth gratuito ($0) y Puente UFI**.
3. Pega tu **Client ID** y pulsa **Guardar configuración nube**.
4. Pulsa **Conectar Google Drive (`/JoubiPick/`)** para autorizar tu carpeta `/JoubiPick/` e iniciar la sincronización automática.

### Opción B — Preconfigurado en el build de producción (GitHub Pages / APK)
Define la variable de entorno antes de compilar con Vite:

```bash
VITE_GOOGLE_DRIVE_CLIENT_ID="1234567890-xxxx.apps.googleusercontent.com" npm run build
```

Con ello, cualquier usuario que abra la web o instale el APK tendrá el conector listo con un solo toque en **Conectar Google Drive (`/JoubiPick/`)**.
