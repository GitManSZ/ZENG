import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function NotesLayout() {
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
      <Stack.Screen name="edit" options={{ title: 'Note' }} />
    </Stack>
  );
}
