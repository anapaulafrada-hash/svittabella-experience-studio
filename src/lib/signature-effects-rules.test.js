import { describe, expect, test } from "bun:test";
import {
  magnetAt,
  petalCount,
  pointerRatio,
  scrollProgress,
  sectionProgress,
  SIGNATURE_EFFECTS,
  tiltAt,
} from "./signature-effects-rules.ts";

describe("Signature effects rules", () => {
  const box = { left: 100, top: 100, width: 200, height: 100 };

  test("pointer in the centre is neutral, corners are ±1", () => {
    expect(pointerRatio(200, 150, box)).toEqual({ rx: 0, ry: 0 });
    expect(pointerRatio(100, 100, box)).toEqual({ rx: -1, ry: -1 });
    expect(pointerRatio(300, 200, box)).toEqual({ rx: 1, ry: 1 });
  });
  test("pointer outside the box is clamped and empty boxes are neutral", () => {
    expect(pointerRatio(9999, -9999, box)).toEqual({ rx: 1, ry: -1 });
    expect(pointerRatio(5, 5, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ rx: 0, ry: 0 });
  });
  test("tilt never exceeds the configured angle", () => {
    expect(tiltAt(5, -5)).toEqual({
      rotateX: SIGNATURE_EFFECTS.maxTilt,
      rotateY: SIGNATURE_EFFECTS.maxTilt,
    });
    expect(Math.abs(tiltAt(0, 0).rotateX)).toBe(0);
  });
  test("magnetic pull is limited", () => {
    expect(magnetAt(1, -1)).toEqual({
      x: SIGNATURE_EFFECTS.magnetPull,
      y: -SIGNATURE_EFFECTS.magnetPull,
    });
    expect(magnetAt(3, 0).x).toBe(SIGNATURE_EFFECTS.magnetPull);
  });
  test("scroll progress stays within 0..1", () => {
    expect(scrollProgress(0, 3000, 1000)).toBe(0);
    expect(scrollProgress(1000, 3000, 1000)).toBe(0.5);
    expect(scrollProgress(5000, 3000, 1000)).toBe(1);
    expect(scrollProgress(0, 800, 1000)).toBe(0);
  });
  test("section progress starts at 75% of the viewport", () => {
    expect(sectionProgress(750, 500, 1000)).toBe(0);
    expect(sectionProgress(500, 500, 1000)).toBe(0.5);
    expect(sectionProgress(-1000, 500, 1000)).toBe(1);
  });
  test("fewer petals on phones", () => {
    expect(petalCount(390)).toBeLessThan(petalCount(1440));
  });
});
