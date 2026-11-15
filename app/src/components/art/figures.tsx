import { Circle, Group, Oval, Path, Skia } from '@shopify/react-native-skia';
import { type SharedValue, useDerivedValue } from 'react-native-reanimated';

import { Line, Part } from '@/components/art/ink';
import { Colors, Riso } from '@/constants/theme';

/**
 * Nhân vật vẽ nét mực trong khung tròn tâm (125, 125), bán kính 60 — toạ độ giữ theo bản mẫu 250x250.
 * idle: thở nhẹ, chớp mắt. listening: tay đưa lên tai kiểu lò xo, nghiêng đầu.
 * thinking: mắt nhìn lên, đầu nghiêng ngược lại.
 */
export type AvatarMood = 'idle' | 'listening' | 'thinking';

export interface FigureMotion {
  /** Giây đã trôi (đứng yên khi tắt chuyển động). */
  t: SharedValue<number>;
  /** Tay đưa lên tai: 0..1. */
  raise: SharedValue<number>;
  /** Đang xem: 0..1. */
  think: SharedValue<number>;
}

function eyeRect(x: number, t: number, raise: number, think: number) {
  'worklet';
  // Chớp mắt khoảng 4 giây một lần; mắt liếc về phía tai khi nghe, nhìn lên khi xem.
  const blinkPhase = t % 4.1;
  const openness = t > 0 && blinkPhase < 0.14 ? 1 - Math.sin((blinkPhase / 0.14) * Math.PI) * 0.9 : 1;
  const cx = x + raise * 1.6 - think * 1.5 + (1 - raise) * (1 - think) * Math.sin(t * 0.5) * 0.8;
  const cy = 65 - think * 2.5;
  return Skia.XYWHRect(cx - 2.3, cy - 2.8 * openness, 4.6, 5.6 * openness);
}

function useHead({ t, raise, think }: FigureMotion) {
  // Nghiêng đầu 5° về phía tay khi nghe, -3° khi suy nghĩ; nhấp nhô nhẹ như thở.
  const head = useDerivedValue(() => [
    { rotate: ((raise.value * 5 - think.value * 3) * Math.PI) / 180 },
    { translateY: Math.sin(t.value * 1.6) * 0.6 },
  ]);
  const brow = useDerivedValue(() => [{ translateY: -1.5 * raise.value - 2 * think.value }]);
  const eyeL = useDerivedValue(() => eyeRect(70, t.value, raise.value, think.value));
  const eyeR = useDerivedValue(() => eyeRect(90, t.value, raise.value, think.value));
  return { head, brow, eyeL, eyeR };
}

/** Người con: tóc mực, áo xanh ngọc, má cam; khi nghe đưa tay lên tai như trong icon. */
export function SonFigure({ motion, mood }: { motion: FigureMotion; mood: AvatarMood }) {
  const { head, brow, eyeL, eyeR } = useHead(motion);
  const { raise } = motion;

  const forearm = useDerivedValue(() => {
    const q = Math.max(0, Math.min(1.08, raise.value));
    return Skia.PathBuilder.Make()
      .moveTo(128 + 2 * q, 162 - 50 * q)
      .lineTo(124 - 8 * q, 192 - 110 * q)
      .build();
  });
  const sleeve = useDerivedValue(() => {
    const q = Math.max(0, Math.min(1.08, raise.value));
    return Skia.PathBuilder.Make()
      .moveTo(120, 130)
      .lineTo(128 + 2 * q, 162 - 50 * q)
      .build();
  });
  const hand = useDerivedValue(() => {
    const q = Math.max(0, Math.min(1.08, raise.value));
    return [{ translateX: 124 - 8 * q }, { translateY: 192 - 110 * q }, { rotate: ((20 - 32 * q) * Math.PI) / 180 }];
  });
  const armOpacity = useDerivedValue(() => Math.max(0, Math.min(1, raise.value * 5)));
  const mouth = mood === 'listening' ? 'M74 79 Q80 83.5 86 79' : mood === 'thinking' ? 'M76 80 Q81 79 85 80.5' : 'M72 78 Q80 85 88 78';

  return (
    <Group transform={[{ translateX: 45 }, { translateY: 47 }]}>
      <Part d="M72 92 L72 110 Q80 116 88 110 L88 92 Z" fill={Colors.skin} />
      <Part d="M26 152 C28 124 50 110 72 108 Q80 118 88 108 C110 110 132 124 134 152 Z" fill={Colors.primary} />

      <Group origin={{ x: 80, y: 104 }} transform={head}>
        <Part d="M57 62 C50 60 50 74 57 72" fill={Colors.skin} open />
        <Part d="M103 62 C110 60 110 74 103 72" fill={Colors.skin} open />
        <Part d="M56 62 C56 46 66 38 80 38 C94 38 104 46 104 62 C104 80 94 92 80 92 C66 92 56 80 56 62 Z" fill={Colors.skin} />
        <Circle cx={65.6} cy={76.6} r={4.6} color={Riso.dot} opacity={0.75} />
        <Circle cx={97.6} cy={76.6} r={4.6} color={Riso.dot} opacity={0.75} />
        <Part d="M55 62 C50 40 62 27 82 27 C99 27 110 40 105 60 C102 52 97 47 91 47 C83 41 70 42 63 49 C59 53 57 57 55 62 Z" fill={Riso.ink} />
        <Group transform={brow}>
          <Line d="M65 58 q5 -3 10 0" />
          <Line d="M85 58 q5 -3 10 0" />
        </Group>
        <Oval rect={eyeL} color={Riso.ink} />
        <Oval rect={eyeR} color={Riso.ink} />
        <Line d="M80 66 q-2.5 6 1.5 7" width={2} />
        <Line d={mouth} />
      </Group>

      <Group opacity={armOpacity}>
        <Path path={forearm} color={Riso.ink} style="stroke" strokeWidth={15} strokeCap="round" />
        <Path path={forearm} color={Colors.skin} style="stroke" strokeWidth={10.5} strokeCap="round" transform={[{ translateX: 1.2 }, { translateY: 1.2 }]} />
        <Path path={sleeve} color={Riso.ink} style="stroke" strokeWidth={21} strokeCap="round" />
        <Path path={sleeve} color={Colors.primary} style="stroke" strokeWidth={16.5} strokeCap="round" transform={[{ translateX: 1.2 }, { translateY: 1.2 }]} />
        <Group transform={hand}>
          <Part d="M-6 0 C-8 -7 -8 -15 -5 -20 C-3 -24 2 -24 4 -20 C7 -21 10 -17 9 -12 C10 -8 9 -3 7 0" fill={Colors.skin} open />
          <Part d="M-6 -2 C-11 -4 -12 -11 -8 -12 C-6 -12 -5 -9 -5 -6" fill={Colors.skin} open />
          <Line d="M-1 -21 L0 -13 M3.5 -20 L4 -13" width={1.6} />
        </Group>
      </Group>
    </Group>
  );
}

/**
 * Bố mẹ: cùng nét vẽ với người con; tóc bạc búi cao (nền kem viền mực), kính tròn, áo len cam có cúc.
 * Dùng cho màn hình bắt đầu, thẻ Thông tin, và chỗ trống trên máy bố mẹ.
 */
export function ParentFigure({ motion }: { motion: FigureMotion }) {
  const { head, brow, eyeL, eyeR } = useHead(motion);

  return (
    <Group transform={[{ translateX: 45 }, { translateY: 47 }]}>
      <Part d="M72 92 L72 110 Q80 116 88 110 L88 92 Z" fill={Colors.skin} />
      <Part d="M26 152 C28 124 50 110 72 108 Q80 118 88 108 C110 110 132 124 134 152 Z" fill={Riso.dot} />
      <Line d="M72 108 L80 128 L88 108" />
      <Circle cx={80} cy={136} r={2} color={Riso.ink} />
      <Circle cx={80} cy={146} r={2} color={Riso.ink} />

      <Group origin={{ x: 80, y: 104 }} transform={head}>
        <Part d="M80 22 C86 22 90 26 90 31 C90 36 86 39 80 39 C74 39 70 36 70 31 C70 26 74 22 80 22 Z" fill={Riso.paper} />
        <Part d="M57 62 C50 60 50 74 57 72" fill={Colors.skin} open />
        <Part d="M103 62 C110 60 110 74 103 72" fill={Colors.skin} open />
        <Part d="M56 62 C56 46 66 38 80 38 C94 38 104 46 104 62 C104 80 94 92 80 92 C66 92 56 80 56 62 Z" fill={Colors.skin} />
        <Part d="M55 63 C52 44 64 34 80 34 C96 34 108 44 105 63 C101 54 93 49 80 49 C67 49 59 54 55 63 Z" fill={Riso.paper} />
        <Circle cx={65.6} cy={77} r={4.4} color={Riso.dot} opacity={0.7} />
        <Circle cx={94.4} cy={77} r={4.4} color={Riso.dot} opacity={0.7} />
        <Group transform={brow}>
          <Line d="M64 56 q5 -2.5 10 0" width={2} />
          <Line d="M86 56 q5 -2.5 10 0" width={2} />
        </Group>
        <Oval rect={eyeL} color={Riso.ink} />
        <Oval rect={eyeR} color={Riso.ink} />
        <Circle cx={70} cy={65} r={7} color={Riso.ink} style="stroke" strokeWidth={2} />
        <Circle cx={90} cy={65} r={7} color={Riso.ink} style="stroke" strokeWidth={2} />
        <Line d="M77 65 Q80 63 83 65" width={2} />
        <Line d="M80 69 q-2 5 1.5 6" width={2} />
        <Line d="M72 80 Q80 86 88 80" />
      </Group>
    </Group>
  );
}
