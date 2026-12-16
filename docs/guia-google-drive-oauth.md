# Guía de Continuidad Soberana `/JoubiPick/` ↔ UFI · Costo Cero (\$0/mes)

Esta guía explica las **dos rutas** para asegurar la continuidad total de tu bóveda fotográfica **JoubiPick** (`/originales/` + `indice_ad_idu.json` + puente al **UFI**, siempre con `geoExact: null`) a costo **\$0/mes**.

> *Un desarrollo del Centro Integrado de Pensamiento · C.I.P.*

---

## Opción A — Carpeta Local Sincronizada `/JoubiPick/` (Recomendada · Sin Google Cloud Console · Disponible en Venezuela y todo el mundo)

No requiere crear proyecto en Google Cloud Console, ni tarjeta de crédito, ni tokens OAuth que caduquen.

### En PC (Windows / Mac / Linux con Chrome o Edge)
1. Crea una carpeta llamada `JoubiPick` dentro de tu carpeta sincronizada por **Google Drive para escritorio**, **MEGA**, **Dropbox**, **OneDrive** o **Syncthing** (por ejemplo `C:\Users\TuUsuario\Mi unidad\JoubiPick`).
2. En **JoubiPick**, abre el menú izquierdo (**☰**) → **Principal · Almacenamiento y GP** (`Carpeta Galeria JoubiPick y Cámara`).
3. En la tarjeta **Continuidad · Carpeta `/JoubiPick/` (Sin OAuth · \$0)**, pulsa **Vincular carpeta `/JoubiPick/`** y elige esa carpeta.
4. La app creará automáticamente:
   - `/originales/`: respaldo de cada fotografía HD original con formato `<IDU>__<nombreArchivo>`.
   - `indice_ad_idu.json`: índice incremental con tus fichas **AD/IDU**, favoritos **GP** y colecciones **CP/CC** (`geoExact: null`).
5. Cada vez que subas fotos nuevas o Gemini Vision termine de analizarlas, JoubiPick actualizará la carpeta y tu cliente de nube la subirá automáticamente en segundo plano. Si hay nodo **UFI** configurado, también enviará las fichas livianas firmadas.

### En Android (APK nativo Capacitor)
- El APK mantiene automáticamente la carpeta `/Pictures/Galeria JoubiPick/originales/` y `/Pictures/Galeria JoubiPick/indice_ad_idu.json` en el almacenamiento público del teléfono.
- Solo configura la app de sincronización de archivos que prefieras (ej. DriveSync / FolderSync / Syncthing / MEGA) apuntando a `/Pictures/Galeria JoubiPick/`.

### En navegador móvil web (Android / iOS sin selector de carpetas)
- Pulsa **Guardar `indice_ad_idu.json`** para descargar tu índice actualizado a tu carpeta en la nube, y **Restaurar `indice_ad_idu.json`** si cambias de teléfono o limpias el navegador.

---

## Opción B — Conector API Google Drive OAuth Directo (`drive.file` · solo países habilitados en Google Cloud)

Si un colaborador u organización del proyecto opera desde un país habilitado en Google Cloud Console y desea habilitar el botón OAuth directo:

1. **Crear proyecto (\$0/mes):** en [Google Cloud Console](https://console.cloud.google.com/), crear proyecto (ej. `JoubiPick-Continuidad`).
2. **Habilitar Google Drive API:** **API y servicios → Biblioteca → Google Drive API → Habilitar**.
3. **Pantalla de consentimiento OAuth:** tipo **Externo**, alcance único no sensible `https://www.googleapis.com/auth/drive.file`.
4. **Credencial OAuth 2.0 (Aplicación web):**
   - Orígenes JavaScript autorizados: `https://faridjouubi.github.io`, `http://localhost:5173`, `https://localhost`, `http://localhost`.
   - Pegar el Client ID en la app (**Google Drive OAuth directo → Configurar OAuth Client ID**) o compilar con:
     ```bash
     VITE_GOOGLE_DRIVE_CLIENT_ID="1234567890-xxxx.apps.googleusercontent.com" npm run build
     ```
