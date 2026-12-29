import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { initDatabase } from '@/db/client';
import { colors } from '@/theme';

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    initDatabase()
      .then(() => setReady(true))
      .catch((e) => setError(String(e)));
  }, []);

  const icon = (name: keyof typeof Ionicons.glyphMap) =>
    ({ color, size }: { color: unknown; size: number }) => (
      <Ionicons name={name} color={color as string} size={size} />
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      {error ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
          <Text style={{ color: colors.textOnBg }}>Could not open the local database: {error}</Text>
        </View>
      ) : !ready ? (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: colors.accent,
            tabBarInactiveTintColor: colors.mutedOnBg,
            tabBarStyle: { backgroundColor: '#1E1E1E', borderTopColor: '#3A3A3A' },
            sceneStyle: { backgroundColor: colors.background },
          }}
        >
          <Tabs.Screen name="index" options={{ title: 'Cards', tabBarIcon: icon('flash-outline') }} />
          <Tabs.Screen name="decks" options={{ title: 'Decks', tabBarIcon: icon('layers-outline') }} />
          <Tabs.Screen name="notes" options={{ title: 'Notes', tabBarIcon: icon('document-text-outline') }} />
        </Tabs>
      )}
    </View>
  );
}
