import { Directory, File, Paths } from 'expo-file-system';
import { getSetting, setSetting } from '@/db/repository';
import { byLastChange, EXTENSION, legacyKey, nextNumber, type NoteKind, noteNumber } from '@/domain/noteNumbers';

// Notes are real files in a folder the user picks once (visible in any file manager):
//   <folder>/Text/1.md    text notes
//   <folder>/Voice/2.m4a  voice notes (AAC, mono, low bitrate)
// Both kinds share one number sequence. A number is never given out twice.
const ROOT_KEY = 'zeng_root_uri';
const LEGACY_ROOT_KEY = 'znote_root_uri'; // old layout: <picked folder>/ZNote/{Text,Voice}
const COUNTER_KEY = 'note_counter'; // the last number given out
const MOVING_KEY = 'note_moving'; // the old note being moved right now
const PENDING_KEY = 'note_pending'; // the edited note being written right now
const MIME = 'application/octet-stream'; // keeps the exact file name on Android

export interface Dirs {
  text: Directory;
  voice: Directory;
  /** Old notes that could not be moved yet. They stay where they were. */
  notMoved: number;
}

export interface NoteEntry {
  kind: NoteKind;
  name: string;
  uri: string;
  number: number;
  modified: number;
}

let cache: Dirs | null = null;

// File operations that use numbers run one at a time.
let chain: Promise<unknown> = Promise.resolve();
function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const result = chain.then(job);
  chain = result.catch(() => undefined);
  return result;
}

function findDir(parent: Directory, name: string): Directory | null {
  return parent.list().find((e): e is Directory => e instanceof Directory && e.name === name) ?? null;
}

function child(parent: Directory, name: string): Directory {
  return findDir(parent, name) ?? parent.createDirectory(name);
}

function files(dir: Directory): File[] {
  return dir.list().filter((e): e is File => e instanceof File);
}

function findFile(dir: Directory, name: string): File | null {
  return files(dir).find((f) => f.name === name) ?? null;
}

function open(root: Directory): Dirs {
  return { text: child(root, 'Text'), voice: child(root, 'Voice'), notMoved: 0 };
}

function removeFile(file: File): void {
  try {
    file.delete();
  } catch {
    // already gone
  }
}

function sameStart(part: Uint8Array, whole: Uint8Array): boolean {
  return part.length <= whole.length && part.every((byte, i) => byte === whole[i]);
}

// ---- numbers -------------------------------------------------------------

/** Reserves the next number. It is stored before the file is created, so it cannot repeat. */
async function takeName(dirs: Dirs, kind: NoteKind): Promise<string> {
  const n = nextNumber(
    Number(await getSetting(COUNTER_KEY)),
    files(dirs.text).map((f) => f.name),
    files(dirs.voice).map((f) => f.name),
  );
  await setSetting(COUNTER_KEY, String(n));
  return `${n}.${EXTENSION[kind]}`;
}

function createNamed(dir: Directory, name: string): File {
  const file = dir.createFile(name, MIME);
  if (file.name !== name) {
    removeFile(file);
    throw new Error('The file could not be created with its number.');
  }
  return file;
}

/** Writes bytes and reads them back. */
async function writeChecked(file: File, data: Uint8Array): Promise<void> {
  await file.write(data);
  const written = await file.bytes();
  if (written.length !== data.length || !sameStart(written, data)) {
    throw new Error('The file could not be saved.');
  }
}

// ---- moving notes from the old ZNote folder ------------------------------

interface OldNote {
  kind: NoteKind;
  file: File;
  key: string;
}

function oldNotes(root: Directory): OldNote[] {
  const out: OldNote[] = [];
  for (const [kind, folder] of [['text', 'Text'], ['voice', 'Voice']] as const) {
    const dir = findDir(root, folder);
    if (!dir) continue;
    for (const file of files(dir)) {
      if (!file.name.endsWith(`.${EXTENSION[kind]}`)) continue;
      out.push({ kind, file, key: legacyKey(file.name, file.lastModified ?? 0) });
    }
  }
  // oldest first: the numbers and the new modification times keep the old order
  return out.sort((a, b) => a.key.localeCompare(b.key) || a.file.name.localeCompare(b.file.name));
}

/** Copies one old note, checks the copy and only then removes the original. */
async function moveNote(dirs: Dirs, note: OldNote): Promise<void> {
  const dir = note.kind === 'text' ? dirs.text : dirs.voice;
  const data = await note.file.bytes();
  let target: File | null = null;
  let name: string | null = null;

  // If the app was closed in the middle of this note, continue with the same number.
  const saved = await getSetting(MOVING_KEY);
  if (saved) {
    const moving = JSON.parse(saved) as { source: string; target: string };
    if (moving.source === note.file.name) {
      const found = findFile(dir, moving.target);
      if (!found) name = moving.target;
      else if (sameStart(await found.bytes(), data)) target = found; // complete or half-written copy
    }
  }

  if (!target) {
    name ??= await takeName(dirs, note.kind);
    await setSetting(MOVING_KEY, JSON.stringify({ source: note.file.name, target: name }));
    target = createNamed(dir, name);
  }
  try {
    await writeChecked(target, data);
  } catch (e) {
    removeFile(target); // our own unfinished copy; the original is still in place
    throw e;
  }

  if (note.kind === 'voice') {
    const duration = await getSetting(`dur:${note.file.uri}`);
    if (duration) await setSetting(`dur:${target.uri}`, duration);
  }
  note.file.delete();
  await setSetting(MOVING_KEY, '');
}

/** Removes a folder only if nothing at all is left inside. */
function removeIfEmpty(dir: Directory | null): void {
  try {
    if (dir && dir.list().length === 0) dir.delete();
  } catch {
    // an empty folder that stays behind does no harm
  }
}

/** Moves everything it can from one old ZNote folder and returns the names of notes still there. */
async function moveFrom(dirs: Dirs, root: Directory): Promise<string[]> {
  for (const note of oldNotes(root)) {
    try {
      await moveNote(dirs, note);
    } catch {
      // the original is untouched; it is tried again next time
    }
  }
  const left = oldNotes(root).map((n) => n.file.name);
  if (left.length === 0) {
    removeIfEmpty(findDir(root, 'Text'));
    removeIfEmpty(findDir(root, 'Voice'));
    removeIfEmpty(root);
  }
  return left;
}

async function moveLegacy(dirs: Dirs, root: Directory): Promise<number> {
  // by name, because both sources below can be the same folder
  const left = new Set<string>();
  // 1: the folder remembered by the previous version
  const legacyUri = await getSetting(LEGACY_ROOT_KEY);
  if (legacyUri) {
    try {
      const legacy = new Directory(legacyUri);
      if (legacy.exists) {
        const names = await moveFrom(dirs, legacy);
        if (names.length === 0) await setSetting(LEGACY_ROOT_KEY, '');
        names.forEach((n) => left.add(n));
      }
    } catch {
      // not reachable now: the setting is kept and it is tried again next time
    }
  }
  // 2: a ZNote folder inside the chosen folder (also covers a reinstalled app)
  try {
    const inside = findDir(root, 'ZNote');
    if (inside) {
      const names = await moveFrom(dirs, inside);
      // whatever this pass moved is not left over any more
      if (names.length === 0) left.clear();
      names.forEach((n) => left.add(n));
    }
  } catch {
    // the old notes stay where they are
  }
  return left.size;
}

// ---- unfinished edit -----------------------------------------------------

const backupFile = (name: string) => new File(Paths.document, 'note-backup', name);

/** Overwrites a note in place, keeping its number. */
async function overwrite(dir: Directory, name: string, data: Uint8Array): Promise<File> {
  let file = findFile(dir, name) ?? createNamed(dir, name);
  try {
    await writeChecked(file, data);
  } catch {
    // some phones do not overwrite files in shared folders properly: create the file anew
    file.delete();
    file = createNamed(dir, name);
    await writeChecked(file, data);
  }
  return file;
}

async function clearPending(name: string): Promise<void> {
  if ((await getSetting(PENDING_KEY)) !== name) return;
  await setSetting(PENDING_KEY, '');
  const backup = backupFile(name);
  if (backup.exists) backup.delete();
}

/** Finishes an edit that was interrupted, using the copy kept in app storage. */
async function finishPending(dirs: Dirs): Promise<void> {
  const name = await getSetting(PENDING_KEY);
  if (!name) return;
  const backup = backupFile(name);
  if (backup.exists) await overwrite(dirs.text, name, await backup.bytes());
  await clearPending(name);
}

// ---- public --------------------------------------------------------------

async function prepare(root: Directory): Promise<Dirs> {
  const dirs = open(root);
  try {
    await finishPending(dirs);
  } catch {
    // the backup is kept and it is tried again next time
  }
  dirs.notMoved = await moveLegacy(dirs, root);
  return dirs;
}

/** The note folders if the user has already chosen a place for them and it is still reachable. */
export function getDirs(): Promise<Dirs | null> {
  return exclusive(async () => {
    if (cache) return cache;
    const uri = await getSetting(ROOT_KEY);
    if (!uri) return null;
    try {
      const root = new Directory(uri);
      if (!root.exists) return null;
      cache = await prepare(root);
      return cache;
    } catch {
      return null;
    }
  });
}

/** True if the previous version saved notes and a new folder has to be chosen. */
export async function hasOldNotes(): Promise<boolean> {
  return Boolean(await getSetting(LEGACY_ROOT_KEY));
}

/**
 * Asks the user to pick the storage folder; Text and Voice are created directly inside it.
 * Returns null if nothing suitable was picked.
 */
export async function chooseFolder(): Promise<Dirs | null> {
  try {
    const picked = await Directory.pickDirectoryAsync();
    if (['ZNote', 'Text', 'Voice'].includes(picked.name)) return null;
    return await exclusive(async () => {
      const dirs = await prepare(picked);
      await setSetting(ROOT_KEY, picked.uri);
      cache = dirs;
      return dirs;
    });
  } catch {
    return null;
  }
}

export function listNotes(dirs: Dirs): NoteEntry[] {
  const out: NoteEntry[] = [];
  for (const [kind, dir] of [['text', dirs.text], ['voice', dirs.voice]] as const) {
    for (const f of files(dir)) {
      const number = noteNumber(f.name, kind);
      if (number !== null) out.push({ kind, name: f.name, uri: f.uri, number, modified: f.lastModified ?? 0 });
    }
  }
  return out.sort(byLastChange);
}

/** Finds a text note by file name. */
export function findText(dirs: Dirs, name: string): File | null {
  return findFile(dirs.text, name);
}

/** Creates a new text note with the next number. */
export function createText(dirs: Dirs, text: string): Promise<File> {
  return exclusive(async () => {
    const file = createNamed(dirs.text, await takeName(dirs, 'text'));
    try {
      await writeChecked(file, new TextEncoder().encode(text));
    } catch (e) {
      removeFile(file);
      throw e;
    }
    return file;
  });
}

/**
 * Saves the edited text under the same number. The new text is first kept in app storage,
 * so an interrupted write is finished the next time the folder is opened.
 */
export function updateText(dirs: Dirs, old: File, text: string): Promise<File> {
  return exclusive(async () => {
    const name = old.name;
    const data = new TextEncoder().encode(text);
    new Directory(Paths.document, 'note-backup').create({ intermediates: true, idempotent: true });
    await writeChecked(backupFile(name), data);
    await setSetting(PENDING_KEY, name);
    const file = await overwrite(dirs.text, name, data);
    await clearPending(name);
    return file;
  });
}

export function saveVoice(dirs: Dirs, recordedUri: string): Promise<void> {
  return exclusive(async () => {
    const source = new File(recordedUri);
    const data = await source.bytes();
    const target = createNamed(dirs.voice, await takeName(dirs, 'voice'));
    try {
      await writeChecked(target, data);
    } catch (e) {
      removeFile(target);
      throw e;
    }
    removeFile(source); // the cache copy
  });
}

export function deleteNote(uri: string): void {
  const file = new File(uri);
  const name = file.name;
  removeFile(file);
  // a deleted note must not come back from an unfinished edit
  void exclusive(() => clearPending(name));
}
