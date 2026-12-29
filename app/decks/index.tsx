import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { createDeck, getActiveDeckId, listDecks, setActiveDeck } from '@/db/repository';
import { colors } from '@/theme';
import { Btn } from '@/ui';

export default function Decks() {
  const router = useRouter();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listDecks>>>([]);
  const [active, setActive] = useState<string | null>(null);
  const [name, setName] = useState('');

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      Promise.all([listDecks(), getActiveDeckId()]).then(([decks, activeId]) => {
        if (!alive) return;
        setRows(decks);
        setActive(activeId);
      });
      return () => {
        alive = false;
      };
    }, []),
  );

  const add = async () => {
    if (!name.trim()) return;
    const id = await createDeck(name);
    setName('');
    router.push(`/decks/${id}`);
  };

  // Tapping the circle only marks the deck for study; the user goes to Cards on their own.
  const choose = async (id: string) => {
    await setActiveDeck(id);
    setActive(id);
  };

  const insets = useSafeAreaInsets();

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.newRow}>
        <TextInput
          style={styles.input}
          placeholder="New deck name"
          placeholderTextColor={colors.muted}
          value={name}
          onChangeText={setName}
          maxLength={60}
        />
        <Btn label="Create" onPress={add} disabled={!name.trim()} />
      </View>
      {rows.length === 0 ? <Text style={styles.mutedOnBg}>No decks yet.</Text> : null}
      {rows.map((d) => (
        <Pressable key={d.id} style={styles.row} onPress={() => router.push(`/decks/${d.id}`)}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{d.name}</Text>
            <Text style={styles.muted}>{d.cardCount} cards</Text>
          </View>
          <Pressable
            onPress={() => choose(d.id)}
            style={[styles.circle, d.id === active && styles.circleOn]}
            accessibilityLabel={`Study ${d.name}`}
          />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  newRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 4 },
  rowTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
  muted: { color: colors.muted, fontSize: 14 },
  mutedOnBg: { color: colors.mutedOnBg, fontSize: 14 },
  circle: { width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: '#1DB954' },
  circleOn: { backgroundColor: '#1DB954' },
});
