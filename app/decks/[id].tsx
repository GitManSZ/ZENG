import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  type Card,
  deleteDeck,
  getDeck,
  listCards,
  renameDeck,
} from '@/db/repository';
import { colors } from '@/theme';
import { Btn, Muted } from '@/ui';

export default function DeckScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [name, setName] = useState('');
  const [savedName, setSavedName] = useState('');
  const [list, setList] = useState<Card[]>([]);

  const load = useCallback(() => {
    (async () => {
      const [deck, cardRows] = await Promise.all([getDeck(id), listCards(id)]);
      setName(deck?.name ?? '');
      setSavedName(deck?.name ?? '');
      setList(cardRows);
    })();
  }, [id]);
  useFocusEffect(load);

  const renamed = name.trim().length > 0 && name.trim() !== savedName;

  const rename = async () => {
    await renameDeck(id, name);
    load();
  };

  const remove = async () => {
    await deleteDeck(id);
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: savedName || 'Deck' }} />
      <View style={styles.nameRow}>
        <TextInput style={styles.input} value={name} onChangeText={setName} maxLength={60} />
        {renamed ? <Btn label="Save" onPress={rename} /> : null}
      </View>
      <Muted>
        {list.length} cards
      </Muted>
      <Btn label="Add card" onPress={() => router.push(`/decks/edit?deckId=${id}`)} />
      {list.map((c) => (
        <Pressable key={c.id} style={styles.row} onPress={() => router.push(`/decks/edit?deckId=${id}&cardId=${c.id}`)}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {c.promptText}
          </Text>
          <Text style={styles.rowMuted} numberOfLines={1}>
            {c.answerText}
          </Text>
        </Pressable>
      ))}
      <View style={{ height: 8 }} />
      <Btn kind="danger" label="Delete deck" onPress={remove} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  nameRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  row: { backgroundColor: colors.card, borderRadius: 16, padding: 14, gap: 2 },
  rowTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  rowMuted: { color: colors.muted, fontSize: 14 },
});
