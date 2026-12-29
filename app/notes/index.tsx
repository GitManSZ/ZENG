import { Ionicons } from '@expo/vector-icons';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { seekAudio, stopAudio, togglePlay, usePlayback } from '@/audio';
import { formatDuration, useDuration } from '@/audioDuration';
import {
  type Dirs,
  type NoteEntry,
  chooseFolder,
  deleteNote,
  getDirs,
  hasOldNotes,
  listNotes,
  saveVoice,
} from '@/notes/storage';
import { File } from 'expo-file-system';
import { colors } from '@/theme';
import { Btn, Muted } from '@/ui';

// Low bitrate, mono, 16 kHz: speech stays understandable and files stay tiny (about 3 KB per second).
const VOICE_OPTIONS = {
  ...RecordingPresets.LOW_QUALITY,
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 24000,
  android: { extension: '.m4a', outputFormat: 'mpeg4', audioEncoder: 'aac' },
} as const;

const BARS = [8, 16, 24, 14, 30, 20, 11, 28, 16, 34, 22, 12, 26, 18, 10, 30, 15, 24, 11, 20, 14, 26, 17, 9, 22, 32, 13, 27, 19, 10, 23, 12];

function previewOf(text: string): string {
  return text.trim().split(/\s+/).slice(0, 5).join(' ');
}

function reportNotMoved(d: Dirs) {
  if (d.notMoved > 0) {
    Alert.alert(`${d.notMoved} old notes could not be moved. They are still in the ZNote folder.`);
  }
}

function Bars({ color, width }: { color: string; width?: number }) {
  return (
    <View style={[styles.bars, width ? { width } : null]}>
      {BARS.map((h, i) => (
        <View key={i} style={[styles.bar, { height: h, backgroundColor: color }]} />
      ))}
    </View>
  );
}

/** Play button, waveform that fills with green (tap to jump) and the time. */
function Voice({ uri }: { uri: string }) {
  const playback = usePlayback(uri);
  const total = useDuration(uri);
  const [width, setWidth] = useState(0);
  const progress = playback && playback.duration > 0 ? Math.min(1, playback.position / playback.duration) : 0;

  return (
    <View style={styles.rowMain}>
      <Pressable style={styles.play} onPress={() => togglePlay(uri)} accessibilityLabel="Play">
        <Ionicons name={playback ? 'stop' : 'play'} size={18} color={colors.panel} />
      </Pressable>
      <View style={styles.track}>
        <Pressable
          style={styles.wave}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          onPress={(e) => width > 0 && seekAudio(uri, e.nativeEvent.locationX / width)}
          accessibilityLabel="Seek"
        >
          {/* no touches on the bars, so the tap position is measured from the left edge of the wave */}
          <View pointerEvents="none">
            <Bars color="#B9BCC5" />
            <View style={[styles.played, { width: progress * width }]}>
              <Bars color="#1DB954" width={width} />
            </View>
          </View>
        </Pressable>
        <Text style={styles.time}>
          {playback ? `${formatDuration(playback.position)} / ${total ?? ''}` : (total ?? '')}
        </Text>
      </View>
    </View>
  );
}

const Row = memo(function Row({ note, onOpen, onDelete }: { note: NoteEntry; onOpen: () => void; onDelete: () => void }) {
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (note.kind !== 'text') return;
    let alive = true;
    new File(note.uri)
      .text()
      .then((t) => alive && setPreview(previewOf(t)))
      .catch(() => alive && setPreview(''));
    return () => {
      alive = false;
    };
  }, [note]);

  return (
    <View style={styles.row}>
      {note.kind === 'text' ? (
        <Pressable style={styles.rowMain} onPress={onOpen}>
          <Text style={styles.preview} numberOfLines={1}>
            {preview ?? ''}
          </Text>
        </Pressable>
      ) : (
        <Voice uri={note.uri} />
      )}
      <Pressable onPress={onDelete} hitSlop={10} accessibilityLabel="Delete">
        <Ionicons name="close" size={20} color={colors.muted} />
      </Pressable>
    </View>
  );
});

export default function Notes() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [dirs, setDirs] = useState<Dirs | null>(null);
  const [checked, setChecked] = useState(false);
  const [oldNotes, setOldNotes] = useState(false);
  const [notes, setNotes] = useState<NoteEntry[]>([]);
  const recorder = useAudioRecorder(VOICE_OPTIONS);
  const state = useAudioRecorderState(recorder);

  const refresh = useCallback((d: Dirs | null) => {
    setNotes(d ? listNotes(d) : []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      Promise.all([getDirs(), hasOldNotes()]).then(([d, old]) => {
        if (!alive) return;
        setDirs(d);
        setOldNotes(old);
        setChecked(true);
        refresh(d);
      });
      return () => {
        alive = false;
        stopAudio();
      };
    }, [refresh]),
  );

  const pickFolder = async () => {
    const d = await chooseFolder();
    if (!d) {
      Alert.alert('The folder could not be used. Choose another one (not ZNote, Text or Voice).');
      return;
    }
    setDirs(d);
    refresh(d);
    reportNotMoved(d);
  };

  const toggleRecording = async () => {
    if (!dirs) return;
    if (state.isRecording) {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      const uri = recorder.uri;
      if (uri) {
        try {
          await saveVoice(dirs, uri);
        } catch {
          Alert.alert('The recording could not be saved.');
        }
        refresh(dirs);
      }
      return;
    }
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Microphone access is needed to record.');
      return;
    }
    stopAudio();
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  };

  const seconds = Math.floor((state.durationMillis ?? 0) / 1000);
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      {!checked ? null : !dirs ? (
        <View style={styles.setup}>
          <Muted>
            {oldNotes
              ? 'Choose a folder for your notes again. Your old notes will be moved there.'
              : 'Choose a folder for your notes.'}
          </Muted>
          <Btn label="Choose folder" onPress={pickFolder} />
        </View>
      ) : (
        <>
          <FlatList
            data={notes}
            keyExtractor={(n) => n.uri}
            contentContainerStyle={styles.list}
            initialNumToRender={12}
            windowSize={7}
            renderItem={({ item }) => (
              <Row
                note={item}
                onOpen={() => router.push(`/notes/edit?name=${encodeURIComponent(item.name)}`)}
                onDelete={() => {
                  stopAudio();
                  deleteNote(item.uri);
                  refresh(dirs);
                }}
              />
            )}
          />
          {state.isRecording ? (
            <View style={styles.recording} pointerEvents="none">
              <View style={styles.dot} />
              <Text style={styles.clock}>{clock}</Text>
            </View>
          ) : null}
          <Pressable
            style={[styles.fab, styles.plus]}
            onPress={() => router.push('/notes/edit')}
            accessibilityLabel="New note"
          >
            <Ionicons name="add" size={42} color="#FFFFFF" />
          </Pressable>
          <Pressable
            style={[styles.fab, styles.mic, state.isRecording && { backgroundColor: '#E5645B' }]}
            onPress={toggleRecording}
            accessibilityLabel={state.isRecording ? 'Stop recording' : 'Record'}
          >
            <Ionicons name={state.isRecording ? 'stop' : 'mic'} size={28} color={state.isRecording ? '#FFFFFF' : '#000000'} />
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  setup: { padding: 20, gap: 12 },
  list: { padding: 16, gap: 10, paddingBottom: 120 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 16,
    paddingHorizontal: 10,
    minHeight: 60,
    gap: 8,
  },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 60 },
  preview: { fontSize: 17, color: colors.text, paddingLeft: 4 },
  play: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E9E5DE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { flex: 1, paddingVertical: 6 },
  wave: { height: 40, justifyContent: 'center' },
  bars: { height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bar: { width: 3, borderRadius: 2 },
  played: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  time: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'], textAlign: 'right' },
  fab: {
    position: 'absolute',
    bottom: 24,
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  plus: { right: 20, backgroundColor: colors.fab },
  mic: { left: 20, backgroundColor: colors.accent },
  recording: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 40,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#E5645B' },
  clock: { color: colors.textOnBg, fontSize: 16, fontVariant: ['tabular-nums'] },
});
