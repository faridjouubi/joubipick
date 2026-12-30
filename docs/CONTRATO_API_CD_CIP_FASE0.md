# Contrato de API · Centro de Datos CIP (`CD CIP`) — Fase 0

- **Worker Base URL:** `https://joubipick-ufi-index.centro-integrado-pensamiento.workers.dev`
- **Versión API CIP:** `cip-v2-multitier`
- **Presupuesto:** `$0/mes` (Cloudflare Workers + KV Free Tier, 0 bases de datos externas, 0 Auth0/Firebase)
- **Módulo compartido puro:** `src/domain/cipAccessPolicy.js`
- **Serialización canónica para firmas ECDSA P-256:** claves ordenadas alfabéticamente, omitiendo propiedades con valor `undefined` (idéntica a `canonicalStringify` de `src/domain/ownerGovernance.js`).

---

## 1. Esquema de Licencia de Patrocinante (`cip-sponsor-license-v1`)

Emitida y firmada offline/RAM por `OWNER` con su llave ECDSA P-256 (`KEY-c82569283d6dc2`):

```json
{
  "schema": "cip-sponsor-license-v1",
  "subscriptionId": "SUB-PRO-2026-001",
  "orgName": "Organización Patrocinante",
  "plan": "SPONSOR_PRO",
  "ownerKeyId": "KEY-c82569283d6dc2",
  "allowedRegions": ["*"],
  "allowedScopes": ["observatory", "trends", "dossiers"],
  "exportQuotaMonth": 30,
  "issuedAt": "2026-12-30T00:00:00.000Z",
  "expiresAt": "2027-12-30T00:00:00.000Z",
  "signature": "<base64 ECDSA P-256 SHA-256>"
}
```

- Planes válidos: `SPONSOR_PRO` (`observatory`, `trends`, `dossiers`), `ENTERPRISE` (+ `ai_exports` + `idu` citable en registros K-anónimos).
- `allowedRegions`: `["*"]` para global o lista de países/regiones/ciudades/cellKeys.
- Revocación instantánea en KV: clave `__cip_revoked_subs_v1__`.

---

## 2. Métodos de Autenticación (`verifyCipAccessAuth`)

1. **`OWNER`:** `{ envelope: { ..., signerKeyId, issuedAt }, signature }` firmado con la llave privada del propietario (skew máximo ±15 min).
2. **`ADMIN` / `AUDITOR` (delegados):** mismo formato firmado con una llave registrada en `policy.params.delegates` de `__platform_policy_v1__`.
3. **`SPONSOR_PRO` / `ENTERPRISE`:** `{ sponsorLicense: <cip-sponsor-license-v1> }`.

---

## 3. Endpoints Fase 0

| Método | Ruta | Roles Permitidos | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/ufi/health` | Público | Incluye `version: "v7"`, `paymentsVersion: "pay-v1"`, `cipVersion: "cip-v2-multitier"`. |
| `GET` | `/api/ufi/policy` | Público | Devuelve `{ success, policy, source: "signed"\|"default", version }` desde `__platform_policy_v1__`. |
| `POST` | `/api/governance/policy/publish` | `OWNER` (`policyDoc` firmado) | Verifica firma `OWNER` y monotonicidad (`409 policy_version_rollback`). Publica en `__platform_policy_v1__`. |
| `POST` | `/api/analytics/cip/corpus` | `OWNER`, `ADMIN`, `AUDITOR`, `SPONSOR_PRO`, `ENTERPRISE` | Devuelve corpus ligero sin miniaturas (`geoExact: null`). En `OWNER/ADMIN/AUDITOR` acepta `previewAs: "SPONSOR_PRO"\|"ENTERPRISE"` para vista previa exacta. |
| `POST` | `/api/analytics/cip/history` | `OWNER`, `ADMIN`, `AUDITOR`, `SPONSOR_PRO`, `ENTERPRISE` | Serie histórica diaria `__analytics_daily_v1__` + `liveEstimate`. En modo patrocinante sanea campos internos (`snapshotFichasBytes`, `opondBlockedCount`, `payPendingQueueCount`, `billboardsCount`). |
| `POST` | `/api/analytics/cip/snapshot` | `OWNER`, `ADMIN` | Sella/actualiza el corte diario UTC (`403` para `AUDITOR` y `SPONSOR_*`). |
| `POST` | `/api/analytics/cip/licenses/revoked` | `OWNER` | Lista suscripciones revocadas (`__cip_revoked_subs_v1__`). |
| `POST` | `/api/analytics/cip/licenses/revoke` | `OWNER` | `{ action: "revoke_sponsor_license" \| "restore_sponsor_license", subscriptionId, reason? }`. |

---

## 4. Diferencias de Proyección en `POST /api/analytics/cip/corpus`

### `corpusMode: "master"` (`OWNER` / `ADMIN` / `AUDITOR`)
- **Exclusiones duras:** `isExplicitOrGraphic`, `safetyBlocked`, `isSensitiveDocument`, `containsMinor`, `hasThirdPartyWatermark`, `blockedForThirdParties`, `opond > 0.5`, `available === false`, `omega <= 0`, `geoExact != null`.
- **Opcional:** `includeUnverified: true` para incluir UF sin `aiAnalyzedAt` (por defecto excluidas; reportadas en `summary.unverifiedCount`).
- **Incluye:** `records[]` (`idu`, `title`, `issuedAt`, `capturedDate`, `nodeId`, `omega`, `vfUsd`, `frame`, `quality`, `dimensions`, `tags`, `atomicTagsByDimension`, `industries`, `containsPeople`, `aiVerified`, `cellKey`, `macro`, `geoExact: null`), `macroCells[]`, `summary` (incl. `snapshotFichasBytes`, `payPendingQueueCount`, `excludedPrivacyCount`), `atlasMeta` ligero sin imágenes, `governance: { policyVersion, revokedLicensesCount }`.

### `corpusMode: "sponsor_kanon"` (`SPONSOR_PRO` / `ENTERPRISE` / vista previa)
- **Fail-Closed estricto:** exige `aiAnalyzedAt`, aplica `allowedRegions` y K-anonimato obligatorio en servidor (**`k >= 5` UF y `>= 3` nodos distintos** por celda macro).
- **Celdas suprimidas:** se omiten de `records[]` y se agrupan en una sola entrada `cellKey: "__other__"` (`suppressed: true`, `uniqueNodesCount: null`).
- **Eliminado siempre:** `nodeId`, `title`, `aiDescription`, `thumbnailUrl`, `dimensions.control/opond/otra`, `governance`, `snapshotFichasBytes`, `opondBlockedCount`, `payPendingQueueCount`, `excludedPrivacyCount`, `billboards`.
- **Diferencia `ENTERPRISE` vs `SPONSOR_PRO`:** `ENTERPRISE` incluye `idu` público citable en registros K-anónimos; `SPONSOR_PRO` usa únicamente `obsId` (`OBS-0001`...).
- **Anti-escalada:** un patrocinante enviando `previewAs: "master"` permanece forzado en `sponsor_kanon`.
