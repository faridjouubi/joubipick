# Gobernanza del Propietario — JoubiPick

Esta guía resume cómo activar y operar el control criptográfico del propietario (`farid.joubi@gmail.com`) sobre los parámetros de la plataforma JoubiPick, sin depender de servidores externos ni de servicios con restricción de país.

---

## 1. Generar la llave de propietario (una sola vez)

1. Abre la aplicación y recarga con `Ctrl + F5` (en móvil, cierra y abre la app).
2. Ve a **Menú → Configuración → Gobernanza y acceso de propietario**.
3. Pulsa **Generar llave de propietario**.
4. La app descargará automáticamente el archivo **`joubipick-llave-propietario-PRIVADA.json`** y mostrará en pantalla un recuadro con tu **llave pública** (`keyId` + `{ kty, crv, x, y }`).

## 2. Resguardar el archivo privado (obligatorio)

- Guarda una copia de `joubipick-llave-propietario-PRIVADA.json` en tu carpeta **`G:\Mi unidad\JoubiPick\`**.
- Guarda una **segunda copia fuera de línea** en una memoria USB o resguardo físico.
- **Nunca compartas ni subas a GitHub** el archivo privado (`PRIVADA`). Quien posea ese archivo podrá firmar cambios como propietario.

## 3. Enviar únicamente la llave pública (Fase B)

1. Pulsa **Copiar llave pública**.
2. Pega ese JSON en el chat de desarrollo para incrustarlo en `OWNER_PUBLIC_KEY_JWK` dentro de `src/domain/ownerGovernance.js`.
3. Una vez publicado ese registro, **solo tu archivo privado** podrá abrir la sesión `OWNER` y firmar políticas oficiales. En producción nadie podrá declararse `Administrador`, `Auditor` ni activar el modo prueba de perfiles.

## 4. Editar parámetros, delegar roles y publicar `policy.json`

1. En **Menú → Configuración → Gobernanza y acceso de propietario**, selecciona tu archivo `joubipick-llave-propietario-PRIVADA.json` y pulsa **Cargar mi llave**.
   - La sesión vive **únicamente en memoria**: la llave privada nunca se guarda en el navegador.
2. Ajusta los parámetros regulables (por defecto: Inactivo `30` días, Reposo `90` días, `50` UF válidas para PE, `80` UF válidas para PP, `3` invitados activos de `5` UF, retiro mínimo `20` USDT, piso protegido `20%–80%`, valla `5 s`, y reserva solo en premios en dinero activa).
3. Para delegar roles (`ADMIN` o `AUDITOR`), pide a la persona que genere su propia llave con **Generar llave de delegado (Admin / Auditor)** y te envíe solo su **llave pública**. Agrégala en la sección **Delegados autorizados** (para revocar un delegado, quítalo de la lista y firma una nueva versión).
4. Pulsa **Firmar y aplicar (vN)**. Se aplicará en tu navegador y se descargará el archivo **`policy.json`**.
5. Coloca ese archivo en `public/policy.json` del repositorio y publícalo en `main` para que todos los terminales verifiquen la firma ECDSA y adopten la nueva versión automáticamente (con protección anti-retroceso).

## 5. Seguridad adicional del repositorio

- Activa la **verificación en dos pasos (2FA)** en la cuenta de GitHub `faridjouubi` (preferiblemente con app autenticadora o llave física), ya que es el canal que publica el código y `policy.json`.

---

*Centro Integrado de Pensamiento · C.I.P.*
