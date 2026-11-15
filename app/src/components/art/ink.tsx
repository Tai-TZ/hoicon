import { Path } from '@shopify/react-native-skia';

import { Riso } from '@/constants/theme';

// Mảng màu lệch khỏi nét mực một chút xuống dưới bên phải, như tranh in riso.
const OFFSET = [{ translateX: 1.6 }, { translateY: 1.6 }];

/** Một bộ phận của hình: mảng màu lệch + nét mực đúng vị trí. `open`: đường hở, tự khép để tô màu. */
export function Part({ d, fill, open }: { d: string; fill: string; open?: boolean }) {
  return (
    <>
      <Path path={open ? `${d} Z` : d} color={fill} transform={OFFSET} />
      <Path path={d} color={Riso.ink} style="stroke" strokeWidth={Riso.outline} strokeJoin="round" strokeCap="round" />
    </>
  );
}

/** Nét mực trơn (lông mày, mũi, miệng, gọng kính). */
export function Line({ d, width = Riso.outline }: { d: string; width?: number }) {
  return <Path path={d} color={Riso.ink} style="stroke" strokeWidth={width} strokeJoin="round" strokeCap="round" />;
}
