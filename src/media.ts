import { Directory, File, Paths } from 'expo-file-system';
import { newId } from './domain/id';

// Pictures and audio live as files in app storage. The database keeps only the file name.
const mediaDir = () => new Directory(Paths.document, 'media');

export function mediaUri(name: string | null | undefined): string | null {
  return name ? new File(mediaDir(), name).uri : null;
}

/** Copies a picked file into app storage and returns its stored name. */
export function importMedia(sourceUri: string, extension: string): string {
  const dir = mediaDir();
  dir.create({ intermediates: true, idempotent: true });
  const name = `${newId()}.${extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin'}`;
  new File(sourceUri).copy(new File(dir, name));
  return name;
}

export function removeMedia(name: string | null | undefined): void {
  if (!name) return;
  try {
    const file = new File(mediaDir(), name);
    if (file.exists) file.delete();
  } catch {
    // a missing file is not an error
  }
}
