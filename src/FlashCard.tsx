import { Image } from 'expo-image';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native';
import { mediaUri } from './media';
import { colors } from './theme';

export interface FlashCardData {
  promptText: string; // Front
  answerText: string; // Back
  imagePath: string | null;
}

/** Longer text gets a smaller size; the space under the picture is the same on both sides. */
function textSize(text: string, withPicture: boolean): number {
  const n = text.length;
  if (n <= 60) return withPicture ? 26 : 28;
  if (n <= 140) return withPicture ? 21 : 24;
  if (n <= 220) return withPicture ? 17 : 20;
  return withPicture ? 15 : 17;
}

/** Soft edge: a stack of thin strips in the card colour that fade out towards the picture. */
function EdgeFade({ color, edge }: { color: string; edge: 'top' | 'bottom' }) {
  const BANDS = 8;
  return (
    <View pointerEvents="none" style={[styles.fade, edge === 'top' ? { top: 0 } : { bottom: 0 }]}>
      {Array.from({ length: BANDS }, (_, i) => {
        const k = edge === 'top' ? i : BANDS - 1 - i;
        return <View key={i} style={{ height: 4, backgroundColor: color, opacity: 1 - (k + 0.5) / BANDS }} />;
      })}
    </View>
  );
}

/** The card's picture: a 3:4 box across the card, with softly faded top and bottom edges. */
function Picture({ uri, surface }: { uri: string; surface: string }) {
  return (
    <View style={[styles.picture, { backgroundColor: surface }]}>
      <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="contain" />
      <EdgeFade color={surface} edge="top" />
      <EdgeFade color={surface} edge="bottom" />
    </View>
  );
}

/** One layout for both sides: only the text and the card colour differ. */
function Face({ text, image, surface }: { text: string; image: string | null; surface: string }) {
  const uri = mediaUri(image);
  return (
    <View style={[styles.faceInner, { backgroundColor: surface }]}>
      {uri ? <Picture uri={uri} surface={surface} /> : null}
      <View style={styles.textBlock}>
        <Text style={[styles.text, { fontSize: textSize(text, Boolean(uri)) }]} numberOfLines={uri ? 10 : undefined} adjustsFontSizeToFit={Boolean(uri)}>
          {text}
        </Text>
      </View>
    </View>
  );
}

interface Props {
  card: FlashCardData;
  flipped: boolean;
  /** Reverse mode: the Back text is asked first, the Front text is the answer. */
  reverse: boolean;
  onFlip: () => void;
  /** Up = Know, down = Don't know. Horizontal swipes do nothing. */
  onRate: (answer: 'know' | 'dont_know') => void;
}

const THRESHOLD = 80;

/**
 * One card. A new card is mounted for every turn (the parent changes the key), so each card makes
 * its own entrance (fade in) and exit (slide out and fade). Gestures are ignored while it is
 * entering or leaving, so fast swipes can never leave two cards on screen.
 */
export function FlashCard({ card, flipped, reverse, onFlip, onRate }: Props) {
  const flip = useRef(new Animated.Value(flipped ? 1 : 0)).current;
  const enter = useRef(new Animated.Value(0)).current;
  const dy = useRef(new Animated.Value(0)).current;
  const busy = useRef(true);
  const live = useRef({ onFlip, onRate });
  live.current = { onFlip, onRate };

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 200, useNativeDriver: true }).start(() => {
      busy.current = false;
    });
  }, [enter]);

  useEffect(() => {
    Animated.timing(flip, { toValue: flipped ? 1 : 0, duration: 240, useNativeDriver: true }).start();
  }, [flipped, flip]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !busy.current,
        onMoveShouldSetPanResponder: (_, g) => !busy.current && Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          if (Math.abs(g.dy) > Math.abs(g.dx)) dy.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) < 10 && Math.abs(g.dy) < 10) {
            live.current.onFlip();
            return;
          }
          if (Math.abs(g.dy) > THRESHOLD && Math.abs(g.dy) > Math.abs(g.dx)) {
            busy.current = true;
            const up = g.dy < 0;
            Animated.timing(dy, { toValue: up ? -520 : 520, duration: 170, useNativeDriver: true }).start(() => {
              live.current.onRate(up ? 'know' : 'dont_know');
            });
          } else {
            Animated.spring(dy, { toValue: 0, useNativeDriver: true }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(dy, { toValue: 0, useNativeDriver: true }).start();
        },
      }),
    [dy],
  );

  const question = reverse ? card.answerText : card.promptText;
  const answer = reverse ? card.promptText : card.answerText;
  // The flip squeezes one face to a line and opens the other; no 3D, so pictures never blank out.
  const frontScale = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] });
  const backScale = flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] });
  const frontOpacity = flip.interpolate({ inputRange: [0, 0.49, 0.5, 1], outputRange: [1, 1, 0, 0] });
  const backOpacity = flip.interpolate({ inputRange: [0, 0.5, 0.51, 1], outputRange: [0, 0, 1, 1] });
  const fadeOut = dy.interpolate({ inputRange: [-400, -120, 0, 120, 400], outputRange: [0, 0.6, 1, 0.6, 0] });
  const opacity = Animated.multiply(enter, fadeOut);
  const scale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] });

  return (
    <Animated.View style={[styles.wrap, { opacity, transform: [{ translateY: dy }, { scale }] }]} {...responder.panHandlers}>
      <Animated.View style={[styles.face, { opacity: frontOpacity, transform: [{ scaleX: frontScale }] }]} pointerEvents={flipped ? 'none' : 'auto'}>
        <Face text={question} image={card.imagePath} surface={colors.front} />
      </Animated.View>
      <Animated.View style={[styles.face, { opacity: backOpacity, transform: [{ scaleX: backScale }] }]} pointerEvents={flipped ? 'auto' : 'none'}>
        <Face text={answer} image={card.imagePath} surface={colors.back} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  face: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 28,
    overflow: 'hidden',
  },
  faceInner: { flex: 1, padding: 12 },
  picture: { width: '100%', aspectRatio: 3 / 4, maxHeight: '72%', borderRadius: 18, overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0 },
  textBlock: { flex: 1, justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 8 },
  text: { fontWeight: '700', textAlign: 'center', color: colors.text },
});
