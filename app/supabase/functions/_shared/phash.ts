// 64-bit perceptual hash (pHash) for check 7, edited reuse. Pure TypeScript so tests run it in
// Node. Shrink to 32×32 gray, take the 8×8 lowest DCT frequencies, and set a bit for each one
// above their median. Photos of the same receipt land a few bits apart even after re-shooting
// or editing a number; different photos land about 32 apart.

const N = 32;
const K = 8;
const COS: number[][] = Array.from({ length: K }, (_, u) =>
  Array.from({ length: N }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N))),
);

/** Area-average a pixel buffer down to N×N luminance. */
function shrink(pixels: ArrayLike<number>, width: number, height: number, channels: number): Float64Array {
  const out = new Float64Array(N * N);
  const count = new Float64Array(N * N);
  for (let y = 0; y < height; y++) {
    const row = Math.min(N - 1, Math.floor((y * N) / height)) * N;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * channels;
      const cell = row + Math.min(N - 1, Math.floor((x * N) / width));
      out[cell] += channels >= 3 ? 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2] : pixels[i];
      count[cell]++;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= count[i] || 1;
  return out;
}

/** The hash as a signed 64-bit integer (Postgres bigint). */
export function phash(pixels: ArrayLike<number>, width: number, height: number, channels = 4): bigint {
  const g = shrink(pixels, width, height, channels);
  const coef: number[] = [];
  for (let u = 0; u < K; u++) {
    for (let v = 0; v < K; v++) {
      let sum = 0;
      for (let y = 0; y < N; y++) {
        const cu = COS[u][y];
        for (let x = 0; x < N; x++) sum += g[y * N + x] * cu * COS[v][x];
      }
      coef.push(sum);
    }
  }
  // The DC term is overall brightness, not structure: leave it out of the median and the bits.
  const ac = coef.slice(1).sort((a, b) => a - b);
  const median = (ac[30] + ac[31]) / 2;
  let hash = 0n;
  for (let i = 1; i < coef.length; i++) if (coef[i] > median) hash |= 1n << BigInt(i);
  return BigInt.asIntN(64, hash);
}

export function hamming(a: bigint, b: bigint): number {
  let x = BigInt.asUintN(64, a ^ b);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}
