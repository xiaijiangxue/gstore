import Database from "@tauri-apps/plugin-sql";

let db: Database | null = null;

export async function getDb(): Promise<Database> {
  if (!db) {
    db = await Database.load("sqlite:ghunter.db");
    await db.execute("PRAGMA journal_mode=WAL");
  }
  return db;
}
