import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';

import { Icon } from '@/components/ui';
import type { IconName } from '@/constants/icons';
import { Colors, Fonts, FontSize } from '@/constants/theme';

/** Bộ thẻ truyền màu đang chọn/không chọn vào hàm vẽ biểu tượng. */
function tabIcon(name: IconName) {
  return function TabBarIcon({ color }: { color: ColorValue }) {
    return <Icon name={name} size={24} color={color} />;
  };
}

export default function ChildTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle: { backgroundColor: Colors.bg, borderTopColor: Colors.line },
        tabBarLabelStyle: { fontFamily: Fonts.semibold, fontSize: FontSize.small - 2 },
        sceneStyle: { backgroundColor: Colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Cảnh báo', tabBarIcon: tabIcon('bell') }} />
      <Tabs.Screen name="notes" options={{ title: 'Lời dặn', tabBarIcon: tabIcon('heart') }} />
      <Tabs.Screen name="medicine" options={{ title: 'Tủ thuốc', tabBarIcon: tabIcon('pill') }} />
      <Tabs.Screen name="scams" options={{ title: 'Lừa đảo', tabBarIcon: tabIcon('shield') }} />
      <Tabs.Screen name="family" options={{ title: 'Gia đình', tabBarIcon: tabIcon('family') }} />
    </Tabs>
  );
}
