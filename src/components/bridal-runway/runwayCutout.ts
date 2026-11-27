export interface CutoutResult {
  url: string;
  footOffset: number;
}

const cutoutCache = new Map<string, Promise<CutoutResult>>();

/**
 * Removes the flat studio backdrop from a full-body bridal lookbook JPG using an
 * outer-edge BFS flood-fill with soft 2px anti-aliased edge feathering, and
 * detects the bottom-most opaque pixel row for runway floor alignment.
 */
export function getRunwayCutout(src: string): Promise<CutoutResult> {
  const cached = cutoutCache.get(src);
  if (cached) return cached;

  const task = new Promise<CutoutResult>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      try {
        const maxW = 680;
        const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve({ url: src, footOffset: 0 });
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;

        // Sample border studio background color using median of corner & top/side probes
        const sampleCoords: [number, number][] = [
          [4, 4],
          [w - 5, 4],
          [Math.floor(w * 0.25), 4],
          [Math.floor(w * 0.75), 4],
          [4, Math.floor(h * 0.25)],
          [w - 5, Math.floor(h * 0.25)],
          [4, Math.floor(h * 0.55)],
          [w - 5, Math.floor(h * 0.55)],
        ];

        const rs: number[] = [];
        const gs: number[] = [];
        const bs: number[] = [];
        for (const [sx, sy] of sampleCoords) {
          const idx = (sy * w + sx) * 4;
          rs.push(data[idx]);
          gs.push(data[idx + 1]);
          bs.push(data[idx + 2]);
        }
        rs.sort((a, b) => a - b);
        gs.sort((a, b) => a - b);
        bs.sort((a, b) => a - b);
        const mid = Math.floor(rs.length / 2);
        const bgR = rs[mid];
        const bgG = gs[mid];
        const bgB = bs[mid];

        const total = w * h;
        const visited = new Uint8Array(total);
        const isBg = new Uint8Array(total);
        const queue = new Int32Array(total);
        let head = 0;
        let tail = 0;

        // Threshold calibrated for flat studio backdrop + gentle floor shadow below hem
        const HARD_DIST = 26;
        const FLOOR_SHADOW_DIST = 34;

        const colorDist = (pixelIdx: number): number => {
          const o = pixelIdx * 4;
          const dr = data[o] - bgR;
          const dg = data[o + 1] - bgG;
          const db = data[o + 2] - bgB;
          return Math.sqrt(dr * dr + dg * dg + db * db);
        };

        const enqueueIfBg = (x: number, y: number) => {
          const p = y * w + x;
          if (visited[p]) return;
          const d = colorDist(p);
          const limit = y > h * 0.87 ? FLOOR_SHADOW_DIST : HARD_DIST;
          if (d <= limit) {
            visited[p] = 1;
            isBg[p] = 1;
            queue[tail++] = p;
          }
        };

        // Seed all 4 borders
        for (let x = 0; x < w; x++) {
          enqueueIfBg(x, 0);
          enqueueIfBg(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueueIfBg(0, y);
          enqueueIfBg(w - 1, y);
        }

        // Outer-connected BFS flood fill
        while (head < tail) {
          const p = queue[head++];
          const x = p % w;
          const y = (p - x) / w;

          if (x > 0) enqueueIfBg(x - 1, y);
          if (x < w - 1) enqueueIfBg(x + 1, y);
          if (y > 0) enqueueIfBg(x, y - 1);
          if (y < h - 1) enqueueIfBg(x, y + 1);
        }

        // Apply transparency to background + 2px soft feather around boundary
        const FEATHER_LOW = 14;
        const FEATHER_HIGH = 42;

        for (let p = 0; p < total; p++) {
          if (isBg[p]) {
            data[p * 4 + 3] = 0;
          }
        }

        // Feather immediate 2-pixel foreground border that sits next to background
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const p = y * w + x;
            if (isBg[p]) continue;
            const touchesBg =
              isBg[p - 1] ||
              isBg[p + 1] ||
              isBg[p - w] ||
              isBg[p + w] ||
              (x > 1 && isBg[p - 2]) ||
              (x < w - 2 && isBg[p + 2]) ||
              (y > 1 && isBg[p - 2 * w]) ||
              (y < h - 2 && isBg[p + 2 * w]);

            if (touchesBg) {
              const d = colorDist(p);
              if (d < FEATHER_HIGH) {
                const alpha = Math.max(
                  0,
                  Math.min(1, (d - FEATHER_LOW) / (FEATHER_HIGH - FEATHER_LOW))
                );
                data[p * 4 + 3] = Math.round(alpha * 255);
              }
            }
          }
        }

        // Detect lowest opaque row (soles / lehenga hem) for runway floor alignment
        let lastRow = h - 1;
        outer: for (let y = h - 1; y >= 0; y--) {
          const rowStart = y * w;
          for (let x = 0; x < w; x++) {
            if (data[(rowStart + x) * 4 + 3] > 60) {
              lastRow = y;
              break outer;
            }
          }
        }

        const footOffset = Math.max(0, Math.min(0.4, (h - 1 - lastRow) / h));

        ctx.putImageData(imageData, 0, 0);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve({ url: URL.createObjectURL(blob), footOffset });
            } else {
              resolve({ url: src, footOffset: 0 });
            }
          },
          'image/png'
        );
      } catch {
        resolve({ url: src, footOffset: 0 });
      }
    };

    img.onerror = () => resolve({ url: src, footOffset: 0 });
    img.src = src;
  });

  cutoutCache.set(src, task);
  return task;
}
