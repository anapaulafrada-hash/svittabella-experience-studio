export const SIGNATURE_EFFECTS = {
  /** Max 3D tilt of framed photos, in degrees. */
  maxTilt: 6,
  /** Max distance a magnetic button follows the cursor, in px. */
  magnetPull: 8,
  /** Petals drifting over the hero: few on phones, more on wide screens. */
  petalsMobile: 10,
  petalsDesktop: 20,
  heroLineDuration: 1100,
  heroLineStagger: 180,
  curtainDuration: 1100,
} as const;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Pointer position inside a box mapped to -1..1 on each axis. */
export function pointerRatio(
  x: number,
  y: number,
  rect: { left: number; top: number; width: number; height: number },
) {
  if (!rect.width || !rect.height) return { rx: 0, ry: 0 };
  return {
    rx: clamp(((x - rect.left) / rect.width) * 2 - 1, -1, 1),
    ry: clamp(((y - rect.top) / rect.height) * 2 - 1, -1, 1),
  };
}

/** Tilt angles: the side under the cursor leans away from the viewer. */
export function tiltAt(rx: number, ry: number, max: number = SIGNATURE_EFFECTS.maxTilt) {
  return { rotateX: clamp(-ry, -1, 1) * max, rotateY: clamp(rx, -1, 1) * max };
}

export function magnetAt(rx: number, ry: number, pull: number = SIGNATURE_EFFECTS.magnetPull) {
  return { x: clamp(rx, -1, 1) * pull, y: clamp(ry, -1, 1) * pull };
}

/** Share of the page already scrolled, 0..1. */
export function scrollProgress(scrollY: number, scrollHeight: number, viewport: number) {
  const range = scrollHeight - viewport;
  return range > 0 ? clamp(scrollY / range, 0, 1) : 0;
}

/** How far a section has been read: 0 when its top reaches 75% of the viewport, 1 when its bottom does. */
export function sectionProgress(top: number, height: number, viewport: number) {
  const start = viewport * 0.75;
  return height > 0 ? clamp((start - top) / height, 0, 1) : 0;
}

export function petalCount(width: number) {
  return width < 768 ? SIGNATURE_EFFECTS.petalsMobile : SIGNATURE_EFFECTS.petalsDesktop;
}
