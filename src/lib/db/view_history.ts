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
  source: string;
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
  source?: string;
}

const PAGE_SIZE = 50;
const MAX_ROWS = 500;

export async function addViewRecord(input: ViewRecordInput): Promise<void> {
  const db = await getDb();
  const source = input.source ?? "github";
  await db.execute(
    `INSERT OR REPLACE INTO view_history (repo_id, full_name, owner, avatar_url, description, language, stars, html_url, source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      input.repo_id,
      input.full_name,
      input.owner,
      input.avatar_url ?? null,
      input.description ?? null,
      input.language ?? null,
      input.stars ?? 0,
      input.html_url ?? null,
      source,
    ]
  );
  await db.execute(
    `DELETE FROM view_history WHERE id NOT IN (SELECT id FROM view_history ORDER BY viewed_at DESC LIMIT ${MAX_ROWS})`
  );
}

export async function getViewHistory(page: number = 1): Promise<ViewRecord[]> {
  const db = await getDb();
  const offset = (page - 1) * PAGE_SIZE;
  return db.select<ViewRecord[]>(
    `SELECT * FROM view_history ORDER BY viewed_at DESC LIMIT ${PAGE_SIZE} OFFSET ${offset}`
  );
}

export async function clearViewHistory(): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM view_history");
}

export async function searchViewHistory(prefix: string): Promise<ViewRecord[]> {
  const db = await getDb();
  return db.select<ViewRecord[]>(
    "SELECT * FROM view_history WHERE LOWER(full_name) LIKE $1 ORDER BY viewed_at DESC LIMIT 5",
    [`%${prefix.toLowerCase()}%`]
  );
}
