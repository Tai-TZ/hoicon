import { useWindowDimensions } from 'react-native';

import { SHORT_SCREEN } from '@/constants/theme';

/** Máy thấp (iPhone SE, máy mini cũ): màn hình bố mẹ thu nhỏ hình trang trí để chữ và nút vẫn hiện đủ. */
export function useShortScreen(): boolean {
  return useWindowDimensions().height < SHORT_SCREEN;
}
