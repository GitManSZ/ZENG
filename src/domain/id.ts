let counter = 0;

/** Short unique id, good enough for local data (time + counter + random). */
export function newId(): string {
  counter = (counter + 1) % 46656;
  return (
    Date.now().toString(36) +
    counter.toString(36).padStart(3, '0') +
    Math.floor(Math.random() * 46656).toString(36).padStart(3, '0')
  );
}
