import { type AudioPlayer, createAudioPlayer } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { rememberDuration } from './audioDuration';

// One shared player: starting a new sound stops the previous one.
interface Playback {
  uri: string | null;
  position: number; // seconds
  duration: number; // seconds
}

const IDLE: Playback = { uri: null, position: 0, duration: 0 };

let player: AudioPlayer | null = null;
let state: Playback = IDLE;
const listeners = new Set<() => void>();

function set(next: Playback) {
  state = next;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function stopAudio(): void {
  const old = player;
  player = null;
  if (old) {
    old.pause(); // stop the sound first, then free the player
    old.remove();
  }
  set(IDLE);
}

/** Starts a file, optionally from a point between 0 and 1. */
function start(uri: string, from = 0): void {
  stopAudio();
  const p = createAudioPlayer(uri, { updateInterval: 100 });
  let pending = from;
  p.addListener('playbackStatusUpdate', (status) => {
    if (player !== p) return;
    if (status.didJustFinish) {
      stopAudio();
      return;
    }
    if (!status.isLoaded || !(status.duration > 0)) return;
    rememberDuration(uri, status.duration);
    if (pending > 0) {
      const target = pending * status.duration;
      pending = 0;
      void p.seekTo(target);
      set({ uri, position: target, duration: status.duration });
      return;
    }
    set({ uri, position: status.currentTime, duration: status.duration });
  });
  player = p;
  set({ uri, position: 0, duration: 0 });
  p.play();
}

let lastToggle = 0;

/** Plays the file, or stops it if it is already playing. Very fast repeated taps are ignored. */
export function togglePlay(uri: string): void {
  if (state.uri === uri) {
    if (Date.now() - lastToggle < 250) return;
    lastToggle = Date.now();
    stopAudio();
    return;
  }
  lastToggle = Date.now();
  start(uri);
}

/** Jumps to a point (0..1) of the file; starts it if it is not playing. */
export function seekAudio(uri: string, fraction: number): void {
  const f = Math.min(0.99, Math.max(0, fraction));
  if (state.uri !== uri || !player || !(state.duration > 0)) {
    start(uri, f);
    return;
  }
  const position = f * state.duration;
  void player.seekTo(position);
  set({ ...state, position });
}

/** Position and length for this file, or null while it is not the one playing. */
export function usePlayback(uri: string): Playback | null {
  return useSyncExternalStore(subscribe, () => (state.uri === uri ? state : null));
}
