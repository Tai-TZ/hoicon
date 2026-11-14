import { TextLink } from '@/components/ui';
import { Colors, FontSize } from '@/constants/theme';
import { useTitles } from '@/hooks/use-titles';
import { confirm } from '@/lib/confirm';
import { useSession } from '@/lib/session';
import { signOutThisDevice } from '@/lib/sign-out-device';
import { stopSpeaking } from '@/lib/speak';

/**
 * Lối ra duy nhất của máy bố mẹ: dòng chữ nhỏ ở cuối màn hình chính, hỏi lại hai lần
 * để không lỡ tay. Bố mẹ không có màn hình cài đặt nào khác.
 */
export function LeaveFamilyLink() {
  const t = useTitles();
  const { signOut } = useSession();

  const leave = async () => {
    stopSpeaking();
    const first = await confirm({
      title: 'Rời khỏi gia đình?',
      message: `Máy này sẽ không nhận tin của ${t.child} nữa. ${t.Parent} nên hỏi ${t.child} trước khi bấm.`,
      confirmLabel: 'Rời khỏi',
      cancelLabel: 'Ở lại',
      destructive: true,
    });
    if (!first) return;
    const second = await confirm({
      title: 'Chắc chắn chưa?',
      message: `Muốn dùng lại, ${t.child} phải tạo mã ghép mới cho ${t.parent}.`,
      confirmLabel: 'Chắc chắn rời',
      cancelLabel: 'Ở lại',
      destructive: true,
    });
    if (second) await signOutThisDevice(signOut);
  };

  return <TextLink label="Rời khỏi gia đình" color={Colors.hint} size={FontSize.small} center onPress={() => void leave()} />;
}
