import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { deleteCard, getCard, saveCard } from '@/db/repository';
import { importMedia, mediaUri, removeMedia } from '@/media';
import { colors } from '@/theme';
import { Btn } from '@/ui';

function extensionOf(name: string | null | undefined, fallback: string): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(name ?? '');
  return m ? m[1] : fallback;
}

export default function EditCard() {
  const params = useLocalSearchParams<{ deckId: string; cardId?: string }>();
  const cardId = params.cardId;
  const router = useRouter();
  const deckId = params.deckId;
  const [ready, setReady] = useState(!cardId);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [image, setImage] = useState<string | null>(null);
  // the picture the card had when it was opened; deleted only after saving
  const [original, setOriginal] = useState<string | null>(null);
  // files picked in this session; removed only if the screen is closed without saving
  const picked = useRef<string[]>([]);
  const saved = useRef(false);

  useEffect(() => {
    if (!cardId) return;
    getCard(cardId).then((c) => {
      if (!c) return;
      setFront(c.promptText);
      setBack(c.answerText);
      setImage(c.imagePath);
      setOriginal(c.imagePath);
    }).finally(() => setReady(true));
  }, [cardId]);

  // runs only when the screen is closed
  useEffect(
    () => () => {
      if (!saved.current) picked.current.forEach(removeMedia);
    },
    [],
  );

  const pickImage = async () => {
    // The crop window opens with a fixed 3:4 frame.
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.85,
    });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    const name = importMedia(a.uri, extensionOf(a.uri, 'jpg'));
    if (image && picked.current.includes(image)) removeMedia(image);
    picked.current.push(name);
    setImage(name);
  };

  const canSave = front.trim().length > 0 && back.trim().length > 0;

  const save = async () => {
    if (!canSave) return;
    await saveCard({ id: cardId, deckId, promptText: front, answerText: back, imagePath: image });
    saved.current = true;
    if (original && original !== image) removeMedia(original);
    router.back();
  };

  const confirmDelete = () =>
    Alert.alert('Delete this card?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (cardId) await deleteCard(cardId);
          router.back();
        },
      },
    ]);

  const imageUri = mediaUri(image);

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.background }} />;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: cardId ? 'Edit card' : 'New card' }} />

      <Text style={styles.label}>
        Front {front.length}/300
      </Text>
      <TextInput style={[styles.input, styles.multi]} multiline maxLength={300} value={front} onChangeText={setFront} />

      <Text style={styles.label}>
        Back {back.length}/300
      </Text>
      <TextInput style={[styles.input, styles.multi]} multiline maxLength={300} value={back} onChangeText={setBack} />

      <Text style={styles.label}>Picture</Text>
      {imageUri ? (
        <View style={styles.imageBox}>
          <Image source={{ uri: imageUri }} style={styles.image} contentFit="contain" />
          <Pressable style={styles.remove} onPress={() => setImage(null)} accessibilityLabel="Remove picture">
            <Text style={styles.removeText}>×</Text>
          </Pressable>
        </View>
      ) : null}
      <Btn kind="plain" label={imageUri ? 'Choose another picture' : 'Choose a picture'} onPress={pickImage} />

      <View style={{ height: 8 }} />
      <Btn label="Save" onPress={save} disabled={!canSave} />
      {cardId ? <Btn kind="danger" label="Delete card" onPress={confirmDelete} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10 },
  label: { fontSize: 14, fontWeight: '600', color: colors.textOnBg, marginTop: 6 },
  input: {
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  multi: { minHeight: 88, textAlignVertical: 'top' },
  imageBox: { width: 120, height: 160 },
  image: { width: 120, height: 160, borderRadius: 16, backgroundColor: colors.card },
  remove: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E5645B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { color: '#FFFFFF', fontSize: 18, lineHeight: 20 },
});
