import { type SkPath, Skia } from '@shopify/react-native-skia';

/** Số ngẫu nhiên có hạt giống (mulberry32): cùng hạt giống thì cùng hình, mỗi lần mở app không đổi. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BlobShape {
  radii: number[];
  phases: number[];
}

/** Hình giọt hữu cơ: vài điểm quanh vòng tròn, mỗi điểm xa gần khác nhau một chút. */
export function blobShape(seed: number, points = 9, roughness = 0.12): BlobShape {
  const next = seeded(seed);
  return {
    radii: Array.from({ length: points }, () => 1 - roughness + next() * roughness * 2),
    phases: Array.from({ length: points }, () => next() * Math.PI * 2),
  };
}

/**
 * Đường viền giọt quanh (cx, cy): nối các điểm bằng đường cong trơn (Catmull-Rom).
 * `t`: thời gian để giọt "thở" chậm; `swell`: 0..1, phồng thêm (khi đang nghe).
 */
export function blobPath(shape: BlobShape, cx: number, cy: number, r: number, t = 0, swell = 0): SkPath {
  'worklet';
  const n = shape.radii.length;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2;
    const p = shape.phases[i];
    const rr = r * shape.radii[i] * (1 + 0.025 * Math.sin(t * 0.9 + p) + swell * 0.06 * Math.sin(t * 3.4 + p));
    xs.push(cx + Math.cos(angle) * rr);
    ys.push(cy + Math.sin(angle) * rr);
  }
  const at = (i: number) => (i + n) % n;
  const builder = Skia.PathBuilder.Make().moveTo(xs[0], ys[0]);
  for (let i = 0; i < n; i++) {
    const i0 = at(i - 1);
    const i2 = at(i + 1);
    const i3 = at(i + 2);
    builder.cubicTo(
      xs[i] + (xs[i2] - xs[i0]) / 6,
      ys[i] + (ys[i2] - ys[i0]) / 6,
      xs[i2] - (xs[i3] - xs[i]) / 6,
      ys[i2] - (ys[i3] - ys[i]) / 6,
      xs[i2],
      ys[i2],
    );
  }
  return builder.close().build();
}
