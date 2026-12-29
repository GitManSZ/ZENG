import { createAudioPlayer } from 'expo-audio';
import { useEffect, useState } from 'react';
import { getSetting, setSetting } from './db/repository';

// Durations are measured once per file and then remembered in the database, so quick taps on the
// play button (which create and remove players) can never make a length disappear.
const cache = new Map<string, number>();
let chain: Promise<unknown> = Promise.resolve();

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 60))}:${p(s % 60)}`;
}

/** Called by the player when it learns the real length of a file it is playing. */
export function rememberDuration(uri: string, seconds: number): void {
  if (!(seconds > 0) || cache.has(uri)) return;
  cache.set(uri, seconds);
  void setSetting(`dur:${uri}`, String(seconds));
}

function measure(uri: string): Promise<number> {
  return new Promise((resolve) => {
    const player = createAudioPlayer(uri);
    let finished = false;
    const finish = (value: number) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      sub.remove();
      player.remove();
      resolve(value);
    };
    const sub = player.addListener('playbackStatusUpdate', (status) => {
      if (status.isLoaded && status.duration > 0) finish(status.duration);
    });
    const timer = setTimeout(() => finish(player.duration > 0 ? player.duration : 0), 4000);
    if (player.isLoaded && player.duration > 0) finish(player.duration);
  });
}

/** Real length of an audio file in seconds, or 0 if it could not be read (try again later). */
export function getDuration(uri: string): Promise<number> {
  const known = cache.get(uri);
  if (known !== undefined) return Promise.resolve(known);
  const job = chain.then(async () => {
    const again = cache.get(uri);
    if (again !== undefined) return again;
    const stored = await getSetting(`dur:${uri}`);
    if (stored && Number(stored) > 0) {
      cache.set(uri, Number(stored));
      return Number(stored);
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const value = await measure(uri);
      if (value > 0) {
        rememberDuration(uri, value);
        return value;
      }
      await new Promise((r) => setTimeout(r, 600));
    }
    return 0;
  });
  chain = job.catch(() => undefined);
  return job;
}

/** "00:00" text for a file, or null until the length is known (so nothing wrong flashes on screen). */
export function useDuration(uri: string | null): string | null {
  const [text, setText] = useState<string | null>(uri && cache.has(uri) ? formatDuration(cache.get(uri)!) : null);
  useEffect(() => {
    if (!uri) {
      setText(null);
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = (retries: number) => {
      getDuration(uri).then((s) => {
        if (!alive) return;
        if (s > 0) setText(formatDuration(s));
        else if (retries > 0) timer = setTimeout(() => load(retries - 1), 1500);
      });
    };
    load(4);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [uri]);
  return text;
}
