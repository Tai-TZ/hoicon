import { Canvas, Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { blobPath, blobShape } from '@/components/art/blob';
import { type AvatarMood, ParentFigure, SonFigure } from '@/components/art/figures';
import { Pebbles } from '@/components/art/pebbles';
import { Riso } from '@/constants/theme';

export type { AvatarMood } from '@/components/art/figures';
export type Figure = 'son' | 'parent';

// Khung vẽ 200 đơn vị: khung tròn tâm (100, 100) bán kính 60, giọt bạc hà rộng hơn và lệch nhẹ.
const C = 100;
const R = 60;

// Không tạo đường vẽ ngay khi nạp file: lúc build Release, Expo nạp file này ở chế độ web
// khi Skia chưa sẵn sàng. Tạo lần đầu khi vẽ rồi dùng lại.
let clipPath: ReturnType<typeof Skia.Path.Make> | null = null;
function getClip() {
  if (!clipPath) clipPath = Skia.PathBuilder.Make().addCircle(C, C, R).build();
  return clipPath;
}

/**
 * Hình đại diện theo icon app: giọt bạc hà hữu cơ, vài viên sỏi in đè, vòng kem, viền mực sắc,
 * nền đào và nhân vật nét mực bên trong. `animated`: giọt thở chậm, nhân vật chớp mắt; tự tắt khi máy bật
 * "Giảm chuyển động". `seed` giữ hình giọt và sỏi cố định cho mỗi chỗ dùng.
 */
export function FramedAvatar({
  size = 180,
  figure = 'son',
  mood = 'idle',
  seed = 7,
  animated = true,
  pebbles = true,
}: {
  size?: number;
  figure?: Figure;
  mood?: AvatarMood;
  seed?: number;
  animated?: boolean;
  pebbles?: boolean;
}) {
  const reduced = useReducedMotion();
  const live = animated && !reduced;
  const t = useSharedValue(0);
  const raise = useSharedValue(0);
  const think = useSharedValue(0);
  const spin = useSharedValue(0);

  useEffect(() => {
    const listening = mood === 'listening' ? 1 : 0;
    const thinking = mood === 'thinking' ? 1 : 0;
    if (!live) {
      raise.value = listening;
      think.value = thinking;
      return;
    }
    // Lò xo: đưa tay lên thì vượt nhẹ rồi dừng, hạ xuống thì mềm hơn.
    raise.value = withSpring(listening, listening ? { stiffness: 90, damping: 13 } : { stiffness: 110, damping: 17 });
    think.value = withTiming(thinking, { duration: 700 });
  }, [mood, live, raise, think]);

  useFrameCallback((frame) => {
    const dt = Math.min((frame.timeSincePreviousFrame ?? 16) / 1000, 0.05);
    t.value += dt;
    // Đang xem: cụm sỏi trôi vòng chậm quanh khung.
    spin.value += dt * think.value * 0.5;
  }, live);

  const shape = useMemo(() => blobShape(seed, 9, 0.09), [seed]);
  const blob = useDerivedValue(() => blobPath(shape, C - 2, C + 3, 76, t.value, raise.value));
  const spinTransform = useDerivedValue(() => [{ rotate: spin.value }]);
  const scale = size / 200;

  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={figure === 'son' ? 'Hình người con' : 'Hình bố mẹ'}>
      <Canvas style={{ width: size, height: size }}>
        <Group transform={[{ scale }]}>
          <Path path={blob} color={Riso.blob} />
          {pebbles && <Pebbles seed={seed} cx={C} cy={C} r={R} spin={spinTransform} />}
          <Circle cx={C} cy={C} r={R + Riso.gap} color={Riso.paper} />
          <Circle cx={C} cy={C} r={R} color={Riso.peach} />
          <Group clip={getClip()}>
            <Group transform={[{ translateX: C - 125 }, { translateY: C - 125 }]}>
              {figure === 'son' ? <SonFigure motion={{ t, raise, think }} mood={mood} /> : <ParentFigure motion={{ t, raise, think }} />}
            </Group>
          </Group>
          <Circle cx={C} cy={C} r={R} color={Riso.ink} style="stroke" strokeWidth={Riso.outline} />
        </Group>
      </Canvas>
    </View>
  );
}

/** Người con — nhân vật chính của app (lắng nghe, đang xem). */
export function SonAvatar(props: { size?: number; mood?: AvatarMood; seed?: number; animated?: boolean }) {
  return <FramedAvatar figure="son" {...props} />;
}

export function ParentAvatar(props: { size?: number; seed?: number; animated?: boolean }) {
  return <FramedAvatar figure="parent" seed={props.seed ?? 11} {...props} />;
}
