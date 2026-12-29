import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function DecksLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.textOnBg,
        headerTitleStyle: { color: colors.textOnBg },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="[id]" options={{ title: 'Deck' }} />
      <Stack.Screen name="edit" options={{ title: 'Card' }} />
    </Stack>
  );
}
