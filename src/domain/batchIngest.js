/**
 * Utilidades puras de carga por lotes resiliente para móvil Android y escritorio.
 * - Materializa todos los archivos en memoria antes de llamadas lentas de red
 *   para evitar que Android revoque permisos temporales content:// en las fotos #2..#N.
 * - Procesa cada archivo con aislamiento try/catch para que 1 fallo nunca aborte el lote.
 */

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i;

export function isSupportedImageFile(file) {
  if (!file || typeof file !== 'object') return false;
  const mime = String(file.type || '').toLowerCase().trim();
  if (mime === 'image/svg+xml') return false;
  if (mime.startsWith('image/')) return true;
  const name = String(file.name || '').trim();
  return IMAGE_EXT_RE.test(name);
}

export async function snapshotFilesToMemory(
  files = [],
  { maxSingleFileBytes = 25 * 1024 * 1024 } = {}
) {
  const imageFiles = [];
  let ignoredNonImageCount = 0;
  let unreadableCount = 0;

  for (const file of Array.isArray(files) ? files : []) {
    if (!isSupportedImageFile(file)) {
      ignoredNonImageCount++;
      continue;
    }

    const size = Number(file.size || 0);
    if (typeof file.arrayBuffer === 'function' && size <= maxSingleFileBytes && typeof File === 'function') {
      try {
        const buf = await file.arrayBuffer();
        const cloned = new File([buf], file.name || `foto_${Date.now()}.jpg`, {
          type: file.type || 'image/jpeg',
          lastModified: Number(file.lastModified) || Date.now()
        });
        imageFiles.push(cloned);
      } catch {
        unreadableCount++;
      }
      continue;
    }

    imageFiles.push(file);
  }

  return { imageFiles, ignoredNonImageCount, unreadableCount };
}

export async function runResilientBatch(items = [], workerFn, { onProgress } = {}) {
  const list = Array.isArray(items) ? items : [];
  let processed = 0;
  let failed = 0;
  const errors = [];

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (typeof onProgress === 'function') {
      try {
        onProgress({ index: i, total: list.length, item });
      } catch {
        // Ignorar errores de UI en el callback de progreso
      }
    }
    try {
      await workerFn(item, i, list.length);
      processed++;
    } catch (err) {
      failed++;
      errors.push({
        index: i,
        name: String(item?.name || `#${i + 1}`),
        message: String(err?.message || err || 'Error desconocido')
      });
    }
  }

  return { processed, failed, errors };
}
