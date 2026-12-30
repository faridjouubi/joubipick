/**
 * Física pura de paneo, inercia y detección de toque para el lienzo JoubiPick (v76).
 * Sin dependencias de DOM ni estado global; garantiza fluidez idéntica en 60 Hz y 120 Hz
 * y evita saltos acelerados cuando el navegador entrega eventos en ráfaga o tras pausas.
 */

export const MOSAIC_MAX_VELOCITY_PX = 42;
export const MOSAIC_TAP_THRESHOLD_TOUCH_PX = 12;
export const MOSAIC_TAP_THRESHOLD_MOUSE_PX = 6;
export const MOSAIC_STALE_DRAG_MS = 75;
export const MOSAIC_INERTIA_DECAY_60FPS = 0.90;

const MIN_CAM_ZOOM = 0.35;

/**
 * Calcula una velocidad suavizada (EMA) en coordenadas de mundo por cuadro de 60 FPS,
 * con piso mínimo de `dt`, techo de `dt` y tope estricto de velocidad en píxeles de pantalla.
 */
export function computeSmoothedDragVelocity({
  prevVel = { x: 0, y: 0 },
  dxWorld = 0,
  dyWorld = 0,
  dtMs = 16.67,
  zoom = 1
} = {}) {
  const safeZoom = Math.max(MIN_CAM_ZOOM, Number(zoom) || 1);
  const safeDt = Math.max(8, Math.min(64, Number(dtMs) || 16.67));
  const instVx = ((Number(dxWorld) || 0) / safeDt) * 16.67;
  const instVy = ((Number(dyWorld) || 0) / safeDt) * 16.67;
  const prevVx = Number(prevVel?.x) || 0;
  const prevVy = Number(prevVel?.y) || 0;

  let vx = prevVx * 0.58 + instVx * 0.42;
  let vy = prevVy * 0.58 + instVy * 0.42;

  const speedPx = Math.hypot(vx, vy) * safeZoom;
  if (speedPx > MOSAIC_MAX_VELOCITY_PX) {
    const scale = MOSAIC_MAX_VELOCITY_PX / speedPx;
    vx *= scale;
    vy *= scale;
  }
  return { x: vx, y: vy };
}

/**
 * Valida y acota la velocidad de liberación al soltar el dedo o ratón.
 * Si el puntero estuvo detenido antes de soltar (`> MOSAIC_STALE_DRAG_MS`), anula la inercia.
 */
export function finalizeReleaseVelocity({
  vel = { x: 0, y: 0 },
  nowMs = 0,
  lastMoveMs = 0,
  zoom = 1
} = {}) {
  const elapsed = Number(nowMs) - Number(lastMoveMs);
  if (Number.isFinite(elapsed) && elapsed > MOSAIC_STALE_DRAG_MS) {
    return { x: 0, y: 0 };
  }
  const safeZoom = Math.max(MIN_CAM_ZOOM, Number(zoom) || 1);
  let vx = Number(vel?.x) || 0;
  let vy = Number(vel?.y) || 0;
  const maxWorldSpeed = MOSAIC_MAX_VELOCITY_PX / safeZoom;
  const speed = Math.hypot(vx, vy);
  if (speed > maxWorldSpeed && speed > 0) {
    const scale = maxWorldSpeed / speed;
    vx *= scale;
    vy *= scale;
  }
  return { x: vx, y: vy };
}

/**
 * Avanza un paso de inercia y seguimiento de cámara normalizado a `dtMs` (independiente de Hz).
 * Devuelve el nuevo estado sin mutar los objetos de entrada.
 */
export function stepCameraPhysics({
  camera = { x: 0, y: 0, zoom: 1 },
  targetCamera = { x: 0, y: 0, zoom: 1 },
  velocity = { x: 0, y: 0 },
  isDragging = false,
  dtMs = 16.67
} = {}) {
  const dtNorm = Math.max(0.25, Math.min(2.5, (Number(dtMs) || 16.67) / 16.67));
  let tx = Number(targetCamera?.x) || 0;
  let ty = Number(targetCamera?.y) || 0;
  const tz = Number(targetCamera?.zoom) || 1;
  let vx = Number(velocity?.x) || 0;
  let vy = Number(velocity?.y) || 0;

  if (!isDragging) {
    tx += vx * dtNorm;
    ty += vy * dtNorm;
    const decay = Math.pow(MOSAIC_INERTIA_DECAY_60FPS, dtNorm);
    vx *= decay;
    vy *= decay;
    if (Math.abs(vx) < 0.06) vx = 0;
    if (Math.abs(vy) < 0.06) vy = 0;
  }

  const baseFollow = isDragging ? 0.92 : 0.24;
  const follow = 1 - Math.pow(1 - baseFollow, dtNorm);

  let cx = (Number(camera?.x) || 0) + (tx - (Number(camera?.x) || 0)) * follow;
  let cy = (Number(camera?.y) || 0) + (ty - (Number(camera?.y) || 0)) * follow;
  let cz = (Number(camera?.zoom) || 1) + (tz - (Number(camera?.zoom) || 1)) * follow;

  const deltaX = Math.abs(tx - cx);
  const deltaY = Math.abs(ty - cy);
  const deltaZoom = Math.abs(tz - cz);
  const moving =
    Boolean(isDragging) ||
    vx !== 0 ||
    vy !== 0 ||
    deltaX > 0.2 ||
    deltaY > 0.2 ||
    deltaZoom > 0.001;

  if (!moving) {
    cx = tx;
    cy = ty;
    cz = tz;
  }

  return {
    camera: { x: cx, y: cy, zoom: cz },
    targetCamera: { x: tx, y: ty, zoom: tz },
    velocity: { x: vx, y: vy },
    moving
  };
}
