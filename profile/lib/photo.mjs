import sharp from 'sharp';

/**
 * Compute 7 accent shades for light and dark portraits.
 * Light mode: shade 1 = brightest skin tone, shade 7 = darkest hair/eyes.
 * Dark mode: shade 1 = darkest hair/eyes, shade 7 = brightest skin tone (flipped relative to bg).
 */
export const PORTRAIT_SHADES = {
  light: ['#F9D6D0', '#F5B5AC', '#EE8B82', '#E45C56', '#D4262A', '#A80E14', '#690609'],
  dark: ['#3D090C', '#620E13', '#8B1218', '#B8161D', '#E1141A', '#F44D51', '#FF8E91'],
};

/**
 * Crop photo around the face/portrait region and resample to a 40x40 grid.
 * Returns a 40x40 array of integers:
 * - 0 = plain background (connected to edges, bright & neutral)
 * - 1..7 = 7 tonal levels (1 = brightest foreground, 7 = darkest foreground)
 */
export async function photoTo40x40Grid(photoPath, manualCrop = null) {
  const image = sharp(photoPath).rotate();
  const meta = await image.metadata();
  const W = meta.width;
  const H = meta.height;

  let crop;
  if (manualCrop && manualCrop.size) {
    crop = manualCrop;
  } else {
    // Detect foreground bounding box on a downscaled proxy to locate the face automatically
    const proxyW = 120;
    const proxyH = Math.max(1, Math.round((H / W) * proxyW));
    const { data: proxy } = await sharp(photoPath)
      .rotate()
      .resize(proxyW, proxyH)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    // Estimate background color from top corners
    let bgR = 0, bgG = 0, bgB = 0, bgCount = 0;
    for (const [px, py] of [[1, 1], [proxyW - 2, 1], [1, 8], [proxyW - 2, 8]]) {
      const idx = (py * proxyW + px) * 3;
      bgR += proxy[idx];
      bgG += proxy[idx + 1];
      bgB += proxy[idx + 2];
      bgCount++;
    }
    bgR /= bgCount;
    bgG /= bgCount;
    bgB /= bgCount;

    let minX = proxyW, maxX = 0, minY = proxyH, maxY = 0;
    for (let y = 0; y < proxyH; y++) {
      for (let x = 0; x < proxyW; x++) {
        const idx = (y * proxyW + x) * 3;
        const dist = Math.hypot(proxy[idx] - bgR, proxy[idx + 1] - bgG, proxy[idx + 2] - bgB);
        if (dist > 28) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX > minX && maxY > minY) {
      // Find horizontal center of top-half subject (head)
      const headTopY = minY;
      const headBotY = Math.min(proxyH - 1, minY + Math.round((maxY - minY) * 0.45));
      let sumX = 0, countX = 0;
      for (let y = headTopY; y <= headBotY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const idx = (y * proxyW + x) * 3;
          const dist = Math.hypot(proxy[idx] - bgR, proxy[idx + 1] - bgG, proxy[idx + 2] - bgB);
          if (dist > 28) {
            sumX += x;
            countX++;
          }
        }
      }
      const centerX = countX > 0 ? (sumX / countX / proxyW) * W : W / 2;
      const topPx = Math.max(0, Math.round((minY / proxyH) * H - H * 0.04));
      const faceSpan = Math.min(W, Math.round(W * 0.88));
      const left = Math.max(0, Math.min(W - faceSpan, Math.round(centerX - faceSpan / 2)));
      const top = Math.max(0, Math.min(H - faceSpan, topPx));
      crop = { left, top, width: faceSpan, height: faceSpan };
    } else {
      const size = Math.min(W, H);
      crop = { left: Math.round((W - size) / 2), top: 0, width: size, height: size };
    }
  }

  const size = 40;
  const { data } = await sharp(photoPath)
    .rotate()
    .extract({
      left: crop.left,
      top: crop.top,
      width: crop.width || crop.size,
      height: crop.height || crop.size,
    })
    .resize(size, size, { fit: 'cover', kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Sample border reference color
  const borderPixels = [];
  for (let x = 0; x < size; x++) {
    borderPixels.push(x, (size - 1) * size + x);
  }
  for (let y = 1; y < size - 1; y++) {
    borderPixels.push(y * size, y * size + size - 1);
  }

  let refR = 0, refG = 0, refB = 0;
  for (const p of borderPixels) {
    refR += data[p * 3];
    refG += data[p * 3 + 1];
    refB += data[p * 3 + 2];
  }
  refR /= borderPixels.length;
  refG /= borderPixels.length;
  refB /= borderPixels.length;

  // Flood fill plain background from edges so interior white shirt/highlights are preserved
  const isBg = new Uint8Array(size * size);
  const queue = [];
  const tryEnqueue = (x, y) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const p = y * size + x;
    if (isBg[p]) return;
    const r = data[p * 3];
    const g = data[p * 3 + 1];
    const b = data[p * 3 + 2];
    const dist = Math.hypot(r - refR, g - refG, b - refB);
    const maxCh = Math.max(r, g, b);
    const minCh = Math.min(r, g, b);
    const sat = maxCh - minCh;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (dist < 38 || (lum > 228 && sat < 24)) {
      isBg[p] = 1;
      queue.push(x, y);
    }
  };

  for (let x = 0; x < size; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, size - 1);
  }
  for (let y = 0; y < size; y++) {
    tryEnqueue(0, y);
    tryEnqueue(size - 1, y);
  }

  let head = 0;
  while (head < queue.length) {
    const x = queue[head++];
    const y = queue[head++];
    tryEnqueue(x + 1, y);
    tryEnqueue(x - 1, y);
    tryEnqueue(x, y + 1);
    tryEnqueue(x, y - 1);
  }

  // Compute luminance on foreground pixels and normalize contrast across 7 shades
  const fgLums = [];
  const pixelLum = new Float32Array(size * size);
  for (let p = 0; p < size * size; p++) {
    const r = data[p * 3];
    const g = data[p * 3 + 1];
    const b = data[p * 3 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    pixelLum[p] = lum;
    if (!isBg[p]) fgLums.push(lum);
  }

  fgLums.sort((a, b) => a - b);
  const lowLum = fgLums[Math.floor(fgLums.length * 0.03)] ?? 20;
  const highLum = fgLums[Math.floor(fgLums.length * 0.97)] ?? 235;
  const span = Math.max(40, highLum - lowLum);

  const grid = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      const p = y * size + x;
      if (isBg[p]) {
        row.push(0);
      } else {
        // 1 = brightest skin/shirt highlight, 7 = darkest hair/eyes
        const t = Math.max(0, Math.min(1, (pixelLum[p] - lowLum) / span));
        const shade = Math.min(7, Math.max(1, Math.round((1 - t) * 6) + 1));
        row.push(shade);
      }
    }
    grid.push(row);
  }

  return grid;
}
