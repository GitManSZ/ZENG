// Names of note files. Pure functions, no file system and no database.
//
// Text and voice notes share one number sequence: 1.md, 2.md, 3.m4a, 4.md ...

export type NoteKind = 'text' | 'voice';

export const EXTENSION: Record<NoteKind, string> = { text: 'md', voice: 'm4a' };

/** The number of a note file, or null if the name is not a plain number with the right extension. */
export function noteNumber(name: string, kind: NoteKind): number | null {
  const m = /^([1-9]\d{0,14})\.([a-z0-9]+)$/.exec(name);
  return m && m[2] === EXTENSION[kind] ? Number(m[1]) : null;
}

/** The next free number: above the stored counter and above every number already on disk. */
export function nextNumber(lastUsed: number, textNames: string[], voiceNames: string[]): number {
  let max = Number.isSafeInteger(lastUsed) && lastUsed > 0 ? lastUsed : 0;
  for (const name of textNames) max = Math.max(max, noteNumber(name, 'text') ?? 0);
  for (const name of voiceNames) max = Math.max(max, noteNumber(name, 'voice') ?? 0);
  return max + 1;
}

/**
 * Sort key of an old note ("20261222-153000-a1.md"): the date written in its name.
 * Other files get the same kind of key from their modification time.
 */
export function legacyKey(name: string, lastModified: number): string {
  const m = /^(\d{8}-\d{6})-/.exec(name);
  if (m) return m[1];
  const d = new Date(lastModified);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Most recently changed first; for equal times the higher number first. */
export function byLastChange(
  a: { number: number; modified: number },
  b: { number: number; modified: number },
): number {
  return b.modified - a.modified || b.number - a.number;
}
