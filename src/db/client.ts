import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';
import { runMigrations } from './migrations';
import * as schema from './schema';
import { seedStarterContent } from './seed';

export type Db = ExpoSQLiteDatabase<typeof schema>;

const sqlite = openDatabaseSync('zeng.db');
export const db: Db = drizzle(sqlite, { schema });

let ready: Promise<void> | null = null;

/** Opens the local database, applies migrations and seeds the built-in deck once. */
export function initDatabase(): Promise<void> {
  ready ??= (async () => {
    sqlite.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    runMigrations({
      exec: (sql) => sqlite.execSync(sql),
      getUserVersion: () =>
        sqlite.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0,
    });
    await seedStarterContent(db);
  })();
  return ready;
}
