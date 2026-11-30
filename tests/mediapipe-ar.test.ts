import { describe, expect, it } from "vitest";
import {
  computeGarmentPlacement,
  smoothPlacement,
  stripExteriorBackground,
  type NormalizedLandmarkLike,
} from "@/lib/garment-canvas";

function createTestPoseLandmarks(): NormalizedLandmarkLike[] {
  const lms: NormalizedLandmarkLike[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 0.95,
  }));

  // Head: eyes (2, 5) & ears (7, 8)
  lms[2] = { x: 0.54, y: 0.22, visibility: 0.95 }; // left eye
  lms[5] = { x: 0.46, y: 0.22, visibility: 0.95 }; // right eye
  lms[7] = { x: 0.59, y: 0.23, visibility: 0.95 }; // left ear
  lms[8] = { x: 0.41, y: 0.23, visibility: 0.95 }; // right ear

  // Shoulders (11 = left, 12 = right) & hips (23 = left, 24 = right)
  lms[11] = { x: 0.65, y: 0.38, visibility: 0.95 };
  lms[12] = { x: 0.35, y: 0.38, visibility: 0.95 };
  lms[23] = { x: 0.6, y: 0.68, visibility: 0.95 };
  lms[24] = { x: 0.4, y: 0.68, visibility: 0.95 };

  return lms;
}

describe("MediaPipe AR garment cutout & geometry", () => {
  it("stripExteriorBackground removes studio white border while preserving enclosed white chest logo and pastel pink fabric", () => {
    const w = 12;
    const h = 12;
    const data = new Uint8ClampedArray(w * h * 4);

    // Fill entire canvas with near-white studio background (#FAFAFC)
    for (let i = 0; i < w * h; i++) {
      data[i * 4] = 250;
      data[i * 4 + 1] = 250;
      data[i * 4 + 2] = 252;
      data[i * 4 + 3] = 255;
    }

    // Paint navy shirt block from (3,3) to (8,8)
    for (let y = 3; y <= 8; y++) {
      for (let x = 3; x <= 8; x++) {
        const off = (y * w + x) * 4;
        data[off] = 24;
        data[off + 1] = 48;
        data[off + 2] = 104;
      }
    }

    // Paint enclosed pure-white chest logo at (5,5)-(6,6)
    for (let y = 5; y <= 6; y++) {
      for (let x = 5; x <= 6; x++) {
        const off = (y * w + x) * 4;
        data[off] = 255;
        data[off + 1] = 255;
        data[off + 2] = 255;
      }
    }

    const bounds = stripExteriorBackground(data, w, h);

    // Exterior corner must be transparent
    expect(data[3]).toBe(0);
    // Enclosed white chest logo must remain opaque!
    expect(data[(5 * w + 5) * 4 + 3]).toBe(255);
    // Tight bounds must match the navy shirt exactly
    expect(bounds).toEqual({ minX: 3, minY: 3, maxX: 8, maxY: 8 });

    // Pastel pink baby-tee pixel must not be eroded by white background BFS
    const pinkData = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      pinkData[i * 4] = 252;
      pinkData[i * 4 + 1] = 252;
      pinkData[i * 4 + 2] = 252;
      pinkData[i * 4 + 3] = 255;
    }
    for (let y = 4; y <= 7; y++) {
      for (let x = 4; x <= 7; x++) {
        const off = (y * w + x) * 4;
        pinkData[off] = 245;
        pinkData[off + 1] = 205;
        pinkData[off + 2] = 218;
      }
    }
    const pinkBounds = stripExteriorBackground(pinkData, w, h);
    expect(pinkBounds).toEqual({ minX: 4, minY: 4, maxX: 7, maxY: 7 });
    expect(pinkData[(5 * w + 5) * 4 + 3]).toBe(255);
  });

  it("computeGarmentPlacement aligns tops upright on both front & back cameras and headwear above eyes", () => {
    const landmarks = createTestPoseLandmarks();

    const frontTop = computeGarmentPlacement({
      landmarks,
      videoWidth: 720,
      videoHeight: 1280,
      viewportWidth: 360,
      viewportHeight: 640,
      facingMode: "user",
      category: "atasan",
      slug: "kaos-polo-biru",
      garmentAspect: 1.15,
    });
    const backTop = computeGarmentPlacement({
      landmarks,
      videoWidth: 720,
      videoHeight: 1280,
      viewportWidth: 360,
      viewportHeight: 640,
      facingMode: "environment",
      category: "atasan",
      slug: "kaos-polo-biru",
      garmentAspect: 1.15,
    });

    expect(frontTop).not.toBeNull();
    expect(backTop).not.toBeNull();
    expect(Math.abs(frontTop!.angleRad)).toBeLessThan(0.05);
    expect(Math.abs(backTop!.angleRad)).toBeLessThan(0.05);
    expect(frontTop!.centerX).toBeCloseTo(180, 1);
    expect(frontTop!.centerY).toBeGreaterThan(0.38 * 640);
    expect(frontTop!.width).toBeGreaterThan(150);

    // Headwear sits above eye level (y = 0.22 * 640 = 140.8)
    const beanie = computeGarmentPlacement({
      landmarks,
      videoWidth: 720,
      videoHeight: 1280,
      viewportWidth: 360,
      viewportHeight: 640,
      facingMode: "user",
      category: "topi",
      slug: "beanie-biru",
      garmentAspect: 1.0,
    });
    expect(beanie).not.toBeNull();
    expect(beanie!.centerY).toBeLessThan(0.22 * 640);
    expect(Math.abs(beanie!.angleRad)).toBeLessThan(0.05);

    // Low visibility returns null cleanly
    const hidden = createTestPoseLandmarks();
    hidden[11].visibility = 0.1;
    expect(
      computeGarmentPlacement({
        landmarks: hidden,
        videoWidth: 720,
        videoHeight: 1280,
        viewportWidth: 360,
        viewportHeight: 640,
        facingMode: "user",
        category: "atasan",
        slug: "kaos-biru",
        garmentAspect: 1.1,
      })
    ).toBeNull();
  });

  it("smoothPlacement applies EMA for small motion and snaps immediately on big jumps", () => {
    const prev = { centerX: 100, centerY: 200, width: 200, height: 220, angleRad: 0 };
    const smallMove = { centerX: 110, centerY: 210, width: 200, height: 220, angleRad: 0.1 };
    const smoothed = smoothPlacement(prev, smallMove, 0.4);
    expect(smoothed.centerX).toBeCloseTo(104, 5);
    expect(smoothed.centerY).toBeCloseTo(204, 5);
    expect(smoothed.angleRad).toBeCloseTo(0.04, 5);

    const bigJump = { centerX: 250, centerY: 200, width: 200, height: 220, angleRad: 0 };
    expect(smoothPlacement(prev, bigJump, 0.4)).toEqual(bigJump);
  });
});
