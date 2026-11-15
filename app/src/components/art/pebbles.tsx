import { Circle, Group, Path } from '@shopify/react-native-skia';
import type { SharedValue } from 'react-native-reanimated';

import { seeded } from '@/components/art/blob';
import { Riso } from '@/constants/theme';

// Viên sỏi hình lá, hướng lên, cao 2 đơn vị.
const LEAF = 'M0 -1 C0.62 -0.55 0.78 0.32 0.42 0.8 C0.16 1.06 -0.16 1.06 -0.42 0.8 C-0.78 0.32 -0.62 -0.55 0 -1 Z';

// Bố cục theo icon: [góc (độ), khoảng cách so với bán kính, cỡ, hình]. Hạt giống chỉ xoay và lệch nhẹ.
const LAYOUT = [
  { angle: -58, dist: 1.25, size: 17, kind: 'leaf' },
  { angle: -36, dist: 1.32, size: 22, kind: 'dot' },
  { angle: 4, dist: 1.24, size: 12, kind: 'leaf' },
  { angle: 96, dist: 1.38, size: 14, kind: 'dot' },
  { angle: 158, dist: 1.24, size: 14, kind: 'leaf' },
  { angle: 196, dist: 1.27, size: 12, kind: 'dot' },
] as const;

/**
 * Cụm sỏi trang trí quanh khung tròn: lá xanh sẫm và chấm cam, in theo phép nhân màu
 * nên chỗ chồng lên nhau (hoặc lên giọt bạc hà) sẫm lại như mực riso in đè.
 */
export function Pebbles({
  seed,
  cx,
  cy,
  r,
  spin,
}: {
  seed: number;
  cx: number;
  cy: number;
  r: number;
  /** Xoay cả cụm (radian), ví dụ khi đang suy nghĩ. */
  spin?: SharedValue<{ rotate: number }[]>;
}) {
  const next = seeded(seed * 7 + 3);
  const turn = next() * 30 - 15;
  return (
    <Group origin={{ x: cx, y: cy }} transform={spin} blendMode="multiply" opacity={Riso.overprint}>
      {LAYOUT.map((p, index) => {
        const angle = ((p.angle + turn + (next() - 0.5) * 10) * Math.PI) / 180;
        const x = cx + Math.cos(angle) * r * p.dist;
        const y = cy + Math.sin(angle) * r * p.dist;
        const size = p.size * (0.85 + next() * 0.3);
        return p.kind === 'dot' ? (
          <Circle key={index} cx={x} cy={y} r={size * 0.6} color={Riso.dot} />
        ) : (
          <Path
            key={index}
            path={LEAF}
            color={Riso.pebble}
            transform={[{ translateX: x }, { translateY: y }, { rotate: angle + Math.PI / 2 + next() }, { scale: size * 0.55 }]}
          />
        );
      })}
    </Group>
  );
}
