import { getDb } from "../db";

export interface ViewRecord {
  id: number;
  repo_id: number;
  full_name: string;
  owner: string;
  avatar_url: string | null;
  description: string | null;
  language: string | null;
  stars: number;
  html_url: string | null;
  viewed_at: string;
}

export interface ViewRecordInput {
  repo_id: number;
  full_name: string;
  owner: string;
  avatar_url?: string | null;
  description?: string | null;
  language?: string | null;
  stars?: number;
  html_url?: string | null;
}

let migrationDone = false;

async function ensureTable() {
  if (migrationDone) return;
  migrationDone = true;
  const db = await getDb();
  await db.execute(
    `CREATE TABLE IF NOT EXISTS view_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repo_id INTEGER NOT NULL,
      full_name TEXT NOT NULL,
      owner TEXT NOT NULL,
      avatar_url TEXT,
      description TEXT,
      language TEXT,
      stars INTEGER DEFAULT 0,
      html_url TEXT,
      viewed_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(repo_id)
    )`
  );
}

export async function addViewRecord(input: ViewRecordInput): Promise<void> {
  await ensureTable();
  const db = await getDb();
  await db.execute(
    `INSERT OR REPLACE INTO view_history (repo_id, full_name, owner, avatar_url, description, language, stars, html_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      input.repo_id,
      input.full_name,
      input.owner,
      input.avatar_url ?? null,
      input.description ?? null,
      input.language ?? null,
      input.stars ?? 0,
      input.html_url ?? null,
    ]
  );
}

export async function getViewHistory(): Promise<ViewRecord[]> {
  await ensureTable();
  const db = await getDb();
  return db.select<ViewRecord[]>(
    "SELECT * FROM view_history ORDER BY viewed_at DESC"
  );
}

export async function clearViewHistory(): Promise<void> {
  await ensureTable();
  const db = await getDb();
  await db.execute("DELETE FROM view_history");
}
