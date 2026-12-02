import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BigButton, Card, Icon, TextLink, Txt } from '@/components/ui';
import type { IconName } from '@/constants/icons';
import { Colors, FontSize, Spacing, Touch } from '@/constants/theme';

const SECTIONS: { icon: IconName; title: string; lines: string[] }[] = [
  {
    icon: 'family',
    title: 'Hỏi Con lưu những gì',
    lines: [
      'Tên, cách xưng hô và số điện thoại của người trong gia đình.',
      'Câu bố mẹ hỏi, ảnh bố mẹ chụp gửi, và câu trả lời của Hỏi Con.',
      'Lời con nhắn lại (cả lời nhắn thoại), lời con dặn và lịch uống thuốc.',
      'Hồ sơ sức khoẻ của bố mẹ (bệnh, dị ứng, nơi khám quen), danh bạ tin cậy và lịch hẹn do con nhập. Hồ sơ sức khoẻ được mã hoá khi lưu.',
    ],
  },
  {
    icon: 'lock',
    title: 'Ai xem được',
    lines: [
      'Chỉ những máy đã ghép vào gia đình bạn. Mỗi máy có một khoá riêng, cất an toàn trong máy.',
      'Người ngoài, kể cả gia đình khác cũng dùng Hỏi Con, không xem được.',
    ],
  },
  {
    icon: 'photo',
    title: 'Ảnh được giữ thế nào',
    lines: [
      'Ảnh được mã hoá khi lưu trên máy chủ và tự xoá sau 30 ngày.',
      'Trên điện thoại, ảnh chỉ hiện khi đang xem, không lưu lại vào máy.',
      'Máy của bố mẹ giữ một bản sao hồ sơ, danh bạ, thuốc và lịch hẹn để thẻ Thông tin và lời nhắc vẫn chạy khi mất mạng. Bản sao bị xoá khi máy rời gia đình.',
    ],
  },
  {
    icon: 'shield',
    title: 'Có gửi ra ngoài không',
    lines: [
      'Mặc định, câu hỏi và ảnh chỉ được xử lý trên máy chủ của Hỏi Con, không gửi cho dịch vụ AI nào bên ngoài.',
      'Nếu con tự bật giọng do máy tạo, mẫu giọng của con được lưu mã hoá và gửi cho dịch vụ tạo giọng. Giọng đó chỉ đọc lời con tự viết, chỉ trên máy bố mẹ trong gia đình, và luôn có nhãn “do máy tạo”. Con xoá được bất cứ lúc nào.',
      'Khi con bấm “Báo cáo lên cộng đồng”, chỉ chữ trong tin lừa đảo và số điện thoại, đường link, số tài khoản trong tin được chia sẻ để cảnh báo gia đình khác. Ảnh không bao giờ được chia sẻ.',
      'Nếu con tự liên kết Telegram, cảnh báo cũng được gửi qua Telegram cho con.',
    ],
  },
  {
    icon: 'megaphone',
    title: 'Câu trả lời của trợ lý AI',
    lines: [
      'Một số câu trả lời do trợ lý AI viết. Những câu đó luôn ghi rõ “Trợ lý AI trả lời, có thể sai”. Việc quan trọng như tiền bạc, thuốc men, sức khoẻ, hãy hỏi lại người thân.',
      'Dưới mỗi câu trả lời có nút báo: bố mẹ bấm “Báo câu trả lời này”, con bấm “AI nói sai” hoặc “Báo nội dung không phù hợp”. Bố mẹ báo thì con cũng được báo để xem lại câu đó cùng bố mẹ.',
      'Câu bị báo được người vận hành Hỏi Con đọc để sửa cách trả lời: câu hỏi, chữ đọc được trong ảnh và câu trả lời, với số điện thoại đã được che. Ảnh không nằm trong phần được đọc.',
    ],
  },
  {
    icon: 'trash',
    title: 'Xoá dữ liệu',
    lines: [
      'Người con xoá được cả gia đình trong mục Gia đình: mọi câu hỏi, ảnh, đơn thuốc bị xoá hẳn và mọi máy bị đăng xuất.',
      'Một máy rời khỏi gia đình thì dữ liệu trên máy đó cũng bị xoá.',
    ],
  },
  {
    icon: 'info',
    title: 'Lưu ý',
    lines: ['Hỏi Con giúp đọc và nhắc, không thay bác sĩ, công an hay ngân hàng. Khi không chắc, hãy gọi cho người thân.'],
  },
];

/** Cách Hỏi Con giữ dữ liệu, viết bằng lời thường. Mở được cả trước khi tạo gia đình. */
export default function Privacy() {
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <TextLink label="‹ Quay lại" onPress={close} />
        <Txt size={FontSize.heading} weight="bold">
          Hỏi Con giữ dữ liệu thế nào
        </Txt>
        {SECTIONS.map((section) => (
          <Card key={section.title}>
            <View style={styles.head}>
              <Icon name={section.icon} size={22} color={Colors.primary} />
              <Txt size={FontSize.sub} weight="bold" style={styles.flex}>
                {section.title}
              </Txt>
            </View>
            {section.lines.map((line) => (
              <View key={line} style={styles.line}>
                <View style={styles.dot} />
                <Txt style={styles.flex}>{line}</Txt>
              </View>
            ))}
          </Card>
        ))}
        <BigButton label="Đã hiểu" icon="check" height={Touch.child + 8} fontSize={FontSize.sub} onPress={close} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  line: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 10, backgroundColor: Colors.primary },
  flex: { flex: 1 },
});
