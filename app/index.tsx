import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashCard } from '@/FlashCard';
import { type DrillCard, getActiveDeckId, getDrillQueue, getSetting, logSwipe, saveQueue, setSetting } from '@/db/repository';
import { type Answer, rate as rateQueue } from '@/domain/queue';
import { colors } from '@/theme';
import { Muted } from '@/ui';

export default function Cards() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<DrillCard[] | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [turn, setTurn] = useState(0); // new value for every card shown, so every card gets its own animation
  const itemsRef = useRef<DrillCard[]>([]);
  const saves = useRef<Promise<unknown>>(Promise.resolve());

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        const deckId = await getActiveDeckId();
        const [queue, rev] = await Promise.all([deckId ? getDrillQueue(deckId) : [], getSetting('reverse')]);
        if (!alive) return;
        itemsRef.current = queue;
        setItems(queue);
        setTurn((t) => t + 1);
        setReverse(rev === '1');
        setFlipped(false);
      })();
      return () => {
        alive = false;
      };
    }, []),
  );

  const toggleReverse = (value: boolean) => {
    setReverse(value);
    setFlipped(false);
    setTurn((t) => t + 1);
    void setSetting('reverse', value ? '1' : '0');
  };

  const rate = (answer: Answer) => {
    const list = itemsRef.current;
    if (list.length === 0) return;
    const head = list[0];
    const next = rateQueue(
      list.map((c) => ({ id: c.id, due: c.due })),
      answer,
    );
    const byId = new Map(list.map((c) => [c.id, c] as const));
    const updated = next.map((q) => ({ ...byId.get(q.id)!, due: q.due }));
    itemsRef.current = updated;
    setItems(updated);
    setFlipped(false);
    setTurn((t) => t + 1);
    // saved one after another, in the order of the answers
    saves.current = saves.current.then(() => Promise.all([saveQueue(next), logSwipe(head.id, answer)])).catch(() => undefined);
  };

  const current = items?.[0];

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 16 }]}>
      {items === null ? null : !current ? (
        <Muted>No cards here yet. Open Decks, tap Decks at the top and choose a deck.</Muted>
      ) : (
        <>
          <View style={styles.cardArea}>
            <FlashCard
              key={`${turn}-${current.id}`}
              card={current}
              flipped={flipped}
              reverse={reverse}
              onFlip={() => setFlipped((f) => !f)}
              onRate={rate}
            />
          </View>
          <View style={styles.bar}>
            <Text style={styles.know}>↑ Know</Text>
            <View style={styles.reverse}>
              <Text style={styles.reverseText}>Reverse</Text>
              <Switch
                value={reverse}
                onValueChange={toggleReverse}
                trackColor={{ false: '#555555', true: colors.accent }}
                thumbColor="#FFFFFF"
              />
            </View>
            <Text style={styles.dontKnow}>↓ Don't know</Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20, backgroundColor: colors.background },
  cardArea: { flex: 1, marginBottom: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  reverse: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reverseText: { color: colors.textOnBg, fontSize: 15, fontWeight: '600' },
  know: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  dontKnow: { color: '#FF6B6B', fontSize: 15, fontWeight: '600' },
});
