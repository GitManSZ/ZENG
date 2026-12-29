import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { File } from 'expo-file-system';
import { colors } from '@/theme';
import { Btn } from '@/ui';
import { createText, deleteNote, findText, getDirs, updateText } from '@/notes/storage';

// The navigation object, typed only for what this screen uses.
interface Nav {
  addListener(
    type: 'beforeRemove',
    callback: (e: { preventDefault(): void; data: { action: unknown } }) => void,
  ): () => void;
  dispatch(action: unknown): void;
}

export default function EditNote() {
  const { name } = useLocalSearchParams<{ name?: string }>();
  const router = useRouter();
  const navigation = useNavigation() as unknown as Nav;
  const [text, setText] = useState('');
  const [ready, setReady] = useState(false);
  // An old note opens for reading: scrolling it never calls the keyboard.
  const [editing, setEditing] = useState(!name);
  const file = useRef<File | null>(null);
  const initial = useRef('');
  const latest = useRef('');
  const finished = useRef(false); // saved or deleted already
  const unreadable = useRef(false); // never overwrite a note that could not be read

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => setEditing(false));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    (async () => {
      if (name) {
        const dirs = await getDirs();
        const found = dirs ? findText(dirs, name) : null;
        if (found) {
          file.current = found;
          try {
            const t = await found.text();
            initial.current = t;
            latest.current = t;
            setText(t);
          } catch {
            unreadable.current = true;
          }
        } else {
          unreadable.current = true;
        }
      }
      setReady(true);
    })();
  }, [name]);

  // Writes the note once. Used by the Save button and when the screen is left in any other way.
  const persist = async () => {
    if (finished.current || unreadable.current) return;
    const t = latest.current;
    if (t === initial.current) return;
    finished.current = true;
    try {
      const dirs = await getDirs();
      if (!dirs) throw new Error('No notes folder');
      if (file.current) {
        if (t.trim() === '') deleteNote(file.current.uri);
        else await updateText(dirs, file.current, t);
      } else if (t.trim() !== '') {
        await createText(dirs, t);
      }
    } catch {
      finished.current = false;
      Alert.alert('The note could not be saved.');
    }
  };

  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (finished.current || unreadable.current || latest.current === initial.current) return;
        e.preventDefault();
        void persist().then(() => navigation.dispatch(e.data.action));
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigation],
  );

  const onChange = (t: string) => {
    latest.current = t;
    setText(t);
  };

  const save = async () => {
    await persist();
    if (!finished.current && latest.current !== initial.current) return; // saving failed: stay on the note
    router.back();
  };

  const remove = () => {
    finished.current = true;
    if (file.current) deleteNote(file.current.uri);
    router.back();
  };

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.background }} />;

  return (
    <View style={styles.content}>
      <Stack.Screen options={{ title: name ? 'Edit note' : 'New note' }} />
      {editing ? (
        <TextInput
          style={[styles.box, styles.text]}
          multiline
          autoFocus
          maxLength={5000}
          value={text}
          onChangeText={onChange}
          onBlur={() => setEditing(false)}
          scrollEnabled
        />
      ) : (
        <ScrollView style={styles.box} contentContainerStyle={styles.grow}>
          <Pressable style={styles.grow} onPress={() => setEditing(true)} accessibilityLabel="Edit text">
            <Text style={styles.text}>{text}</Text>
          </Pressable>
        </ScrollView>
      )}
      <Text style={styles.counter}>{text.length}/5000</Text>
      <Btn label="Save" onPress={save} />
      {file.current ? <Btn kind="danger" label="Delete" onPress={remove} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, padding: 16, gap: 10 },
  box: { backgroundColor: colors.card, borderRadius: 12, height: 300, flexGrow: 0 },
  grow: { flexGrow: 1 },
  text: { padding: 14, fontSize: 16, color: colors.text, textAlignVertical: 'top' },
  counter: { color: colors.mutedOnBg, fontSize: 13, textAlign: 'right' },
});
