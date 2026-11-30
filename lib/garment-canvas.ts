import type { ProductCategory } from "@/db/schema";

export interface NormalizedLandmarkLike {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface GarmentPlacement {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  angleRad: number;
}

export interface CropBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Removes exterior white/light-grey studio background via border-seeded 4-connected BFS.
 * Preserves enclosed white chest logos, pastel fabrics (pink baby tee), and heather grey
 * fabrics (crewneck) while defringing the 1px outer silhouette and returning tight bounds.
 */
export function stripExteriorBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number
): CropBounds {
  const totalPixels = width * height;
  if (totalPixels <= 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }

  // Sample 4 inset corners to establish the studio backdrop color
  const insetX = Math.min(2, width - 1);
  const insetY = Math.min(2, height - 1);
  const sampleCoords: Array<[number, number]> = [
    [insetX, insetY],
    [Math.max(0, width - 1 - insetX), insetY],
    [insetX, Math.max(0, height - 1 - insetY)],
    [Math.max(0, width - 1 - insetX), Math.max(0, height - 1 - insetY)],
  ];

  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [sx, sy] of sampleCoords) {
    const off = (sy * width + sx) * 4;
    bgR += data[off];
    bgG += data[off + 1];
    bgB += data[off + 2];
  }
  bgR /= sampleCoords.length;
  bgG /= sampleCoords.length;
  bgB /= sampleCoords.length;

  const isStudioBackground = (idx: number): boolean => {
    const off = idx * 4;
    const a = data[off + 3];
    if (a <= 15) return true;

    const r = data[off];
    const g = data[off + 1];
    const b = data[off + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const bgDist = Math.max(
      Math.abs(r - bgR),
      Math.abs(g - bgG),
      Math.abs(b - bgB)
    );

    // Pure/near-white studio backdrop (rejects pastel pink chroma >= 25)
    if (bgDist <= 28 && chroma <= 18) return true;
    // Soft neutral studio drop-shadow (stays above heather grey fabric luma <= 212)
    if (luma >= 228 && chroma <= 14) return true;
    return false;
  };

  const getLuma = (idx: number): number => {
    const off = idx * 4;
    return 0.299 * data[off] + 0.587 * data[off + 1] + 0.114 * data[off + 2];
  };

  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    if (isStudioBackground(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;
    const curLuma = getLuma(idx);

    const neighbors: number[] = [];
    if (x > 0) neighbors.push(idx - 1);
    if (x < width - 1) neighbors.push(idx + 1);
    if (y > 0) neighbors.push(idx - width);
    if (y < height - 1) neighbors.push(idx + width);

    for (const nIdx of neighbors) {
      if (visited[nIdx]) continue;
      if (!isStudioBackground(nIdx)) continue;
      const nLuma = getLuma(nIdx);
      if (nLuma >= 242 || Math.abs(nLuma - curLuma) <= 18) {
        visited[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  // Clear exterior background pixels
  for (let i = 0; i < totalPixels; i++) {
    if (visited[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  // Feather 1px foreground edge & defringe residual white halos
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (visited[idx]) continue;

      const off = idx * 4;
      const touchesBg =
        (x > 0 && visited[idx - 1] === 1) ||
        (x < width - 1 && visited[idx + 1] === 1) ||
        (y > 0 && visited[idx - width] === 1) ||
        (y < height - 1 && visited[idx + width] === 1);

      if (touchesBg) {
        const r = data[off];
        const g = data[off + 1];
        const b = data[off + 2];
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const edgeAlpha = luma > 225 && chroma < 20 ? 100 : 180;
        if (data[off + 3] > edgeAlpha) {
          data[off + 3] = edgeAlpha;
        }
      }

      if (data[off + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (minX > maxX || minY > maxY) {
    return {
      minX: 0,
      minY: 0,
      maxX: Math.max(0, width - 1),
      maxY: Math.max(0, height - 1),
    };
  }

  return { minX, minY, maxX, maxY };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat gambar: ${src}`));
    img.src = src;
  });
}

/**
 * Loads a studio garment image, removes its exterior white backdrop,
 * and crops tightly to the garment's alpha bounding box for AR overlay drawing.
 */
export async function prepareTransparentGarmentCanvas(
  primaryUrl: string,
  fallbackUrl?: string
): Promise<HTMLCanvasElement> {
  let img: HTMLImageElement;
  try {
    img = await loadHtmlImage(primaryUrl);
  } catch (err) {
    if (fallbackUrl && fallbackUrl !== primaryUrl) {
      img = await loadHtmlImage(fallbackUrl);
    } else {
      throw err;
    }
  }

  const natW = img.naturalWidth || 512;
  const natH = img.naturalHeight || 512;
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const workW = Math.max(1, Math.round(natW * scale));
  const workH = Math.max(1, Math.round(natH * scale));

  const workCanvas = document.createElement("canvas");
  workCanvas.width = workW;
  workCanvas.height = workH;
  const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
  if (!workCtx) {
    throw new Error("Canvas 2D tidak tersedia di browser ini.");
  }

  workCtx.drawImage(img, 0, 0, workW, workH);
  const imageData = workCtx.getImageData(0, 0, workW, workH);
  const bounds = stripExteriorBackground(imageData.data, workW, workH);
  workCtx.putImageData(imageData, 0, 0);

  const cropW = Math.max(1, bounds.maxX - bounds.minX + 1);
  const cropH = Math.max(1, bounds.maxY - bounds.minY + 1);

  const outCanvas = document.createElement("canvas");
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) {
    return workCanvas;
  }

  outCtx.drawImage(
    workCanvas,
    bounds.minX,
    bounds.minY,
    cropW,
    cropH,
    0,
    0,
    cropW,
    cropH
  );

  return outCanvas;
}

export interface ComputePlacementParams {
  landmarks: NormalizedLandmarkLike[];
  videoWidth: number;
  videoHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  facingMode: "user" | "environment";
  category: ProductCategory;
  slug: string;
  garmentAspect: number;
}

/**
 * Projects MediaPipe 33-point pose landmarks onto the viewport (`object-cover`)
 * and calculates upright AR garment placement for tops/outers and headwear.
 * Orders screen anchor points left-to-right so front & back cameras never invert 180 deg.
 */
export function computeGarmentPlacement(
  params: ComputePlacementParams
): GarmentPlacement | null {
  const {
    landmarks,
    videoWidth,
    videoHeight,
    viewportWidth,
    viewportHeight,
    facingMode,
    category,
    slug,
    garmentAspect,
  } = params;

  if (
    landmarks.length < 25 ||
    videoWidth <= 0 ||
    videoHeight <= 0 ||
    viewportWidth <= 0 ||
    viewportHeight <= 0 ||
    garmentAspect <= 0
  ) {
    return null;
  }

  const coverScale = Math.max(
    viewportWidth / videoWidth,
    viewportHeight / videoHeight
  );
  const offsetX = (viewportWidth - videoWidth * coverScale) / 2;
  const offsetY = (viewportHeight - videoHeight * coverScale) / 2;

  const toScreen = (lm: NormalizedLandmarkLike) => {
    const normX = facingMode === "user" ? 1 - lm.x : lm.x;
    return {
      x: normX * videoWidth * coverScale + offsetX,
      y: lm.y * videoHeight * coverScale + offsetY,
      visibility: lm.visibility ?? 1,
    };
  };

  if (category === "topi") {
    const eyeA = toScreen(landmarks[2]);
    const eyeB = toScreen(landmarks[5]);
    if (eyeA.visibility < 0.35 || eyeB.visibility < 0.35) {
      return null;
    }

    const [leftEye, rightEye] = eyeA.x <= eyeB.x ? [eyeA, eyeB] : [eyeB, eyeA];
    const eyeDist = Math.hypot(
      rightEye.x - leftEye.x,
      rightEye.y - leftEye.y
    );
    if (eyeDist < 10) return null;

    const angleRad = clamp(
      Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x),
      -0.55,
      0.55
    );
    const eyeMidX = (leftEye.x + rightEye.x) / 2;
    const eyeMidY = (leftEye.y + rightEye.y) / 2;

    const earA = toScreen(landmarks[7]);
    const earB = toScreen(landmarks[8]);
    let headWidthPx = eyeDist * 2.2;
    if (earA.visibility >= 0.35 && earB.visibility >= 0.35) {
      const earDist = Math.hypot(earA.x - earB.x, earA.y - earB.y);
      if (earDist > eyeDist) {
        headWidthPx = earDist;
      }
    }

    // Unit vector pointing from eyes up toward the crown of the head
    const upX = Math.sin(angleRad);
    const upY = -Math.cos(angleRad);

    const isBeanie = slug === "beanie-biru";
    const width = headWidthPx * (isBeanie ? 1.52 : 1.82);
    const height = width * garmentAspect;

    const foreheadLift = headWidthPx * (isBeanie ? 0.18 : 0.14);
    const anchorX = eyeMidX + upX * foreheadLift;
    const anchorY = eyeMidY + upY * foreheadLift;

    const anchorRatioFromTop = isBeanie ? 0.84 : 0.78;
    const centerOffsetUp = (anchorRatioFromTop - 0.5) * height;

    return {
      centerX: anchorX + upX * centerOffsetUp,
      centerY: anchorY + upY * centerOffsetUp,
      width,
      height,
      angleRad,
    };
  }

  // Tops & Outers: track shoulders (11, 12) + optional hips (23, 24)
  const shA = toScreen(landmarks[11]);
  const shB = toScreen(landmarks[12]);
  if (shA.visibility < 0.35 || shB.visibility < 0.35) {
    return null;
  }

  const [leftSh, rightSh] = shA.x <= shB.x ? [shA, shB] : [shB, shA];
  const shoulderWidthPx = Math.hypot(
    rightSh.x - leftSh.x,
    rightSh.y - leftSh.y
  );
  if (shoulderWidthPx < 28) return null;

  const angleRad = clamp(
    Math.atan2(rightSh.y - leftSh.y, rightSh.x - leftSh.x),
    -0.5,
    0.5
  );
  const shoulderMidX = (leftSh.x + rightSh.x) / 2;
  const shoulderMidY = (leftSh.y + rightSh.y) / 2;

  const widthMult =
    category === "outer" || slug === "crewneck-abu"
      ? 2.18
      : slug === "baby-tee-pink"
        ? 1.92
        : 2.08;
  const width = shoulderWidthPx * widthMult;

  const shoulderAnchorRatioY =
    slug === "jas-hujan-kuning"
      ? 0.21
      : slug === "hoodie-hitam"
        ? 0.16
        : slug === "blazer-biru-dasi" ||
            slug === "kaos-polo-biru" ||
            slug === "kemeja-batik"
          ? 0.15
          : 0.12;

  const naturalH = width * garmentAspect;
  let height = naturalH;

  const hipA = toScreen(landmarks[23]);
  const hipB = toScreen(landmarks[24]);
  if (hipA.visibility >= 0.45 && hipB.visibility >= 0.45) {
    const hipMidX = (hipA.x + hipB.x) / 2;
    const hipMidY = (hipA.y + hipB.y) / 2;
    const torsoPx = Math.hypot(hipMidX - shoulderMidX, hipMidY - shoulderMidY);
    if (torsoPx > shoulderWidthPx * 0.45) {
      const torsoBasedH =
        slug === "baby-tee-pink"
          ? torsoPx / (0.82 - shoulderAnchorRatioY)
          : (torsoPx * 1.16) / (1 - shoulderAnchorRatioY);
      height = clamp(
        naturalH * 0.55 + torsoBasedH * 0.45,
        naturalH * 0.78,
        naturalH * 1.28
      );
    }
  }

  // Unit vector pointing down along the torso perpendicular to the shoulder line
  const downX = -Math.sin(angleRad);
  const downY = Math.cos(angleRad);
  const offsetDown = (0.5 - shoulderAnchorRatioY) * height;

  return {
    centerX: shoulderMidX + downX * offsetDown,
    centerY: shoulderMidY + downY * offsetDown,
    width,
    height,
    angleRad,
  };
}

/**
 * Exponential moving average smoothing to eliminate frame-to-frame pose jitter.
 * Snaps immediately if the user jumped rapidly across the frame.
 */
export function smoothPlacement(
  prev: GarmentPlacement | null,
  next: GarmentPlacement,
  alpha = 0.4
): GarmentPlacement {
  if (!prev) return next;
  const jump = Math.hypot(
    next.centerX - prev.centerX,
    next.centerY - prev.centerY
  );
  if (jump > next.width * 0.35) {
    return next;
  }

  return {
    centerX: prev.centerX + (next.centerX - prev.centerX) * alpha,
    centerY: prev.centerY + (next.centerY - prev.centerY) * alpha,
    width: prev.width + (next.width - prev.width) * alpha,
    height: prev.height + (next.height - prev.height) * alpha,
    angleRad: prev.angleRad + (next.angleRad - prev.angleRad) * alpha,
  };
}
