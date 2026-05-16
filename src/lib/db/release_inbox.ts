import { getDb } from "../db";

export interface InboxEntry {
  id: number;
  repo_id: number;
  repo_full_name: string;
  tag_name: string;
  release_name: string | null;
  body: string | null;
  html_url: string | null;
  published_at: string;
  fetched_at: string;
  source: string;
}

export interface InboxEntryInput {
  repo_id: number;
  repo_full_name: string;
  tag_name: string;
  release_name?: string | null;
  body?: string | null;
  html_url?: string | null;
  published_at: string;
  source?: string;
}

const PAGE_SIZE = 50;
const MAX_ROWS = 200;

export async function insertInboxEntry(input: InboxEntryInput): Promise<void> {
  const db = await getDb();
  const source = input.source ?? "github";
  await db.execute(
    `INSERT OR IGNORE INTO release_inbox (repo_id, repo_full_name, tag_name, release_name, body, html_url, published_at, source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      input.repo_id,
      input.repo_full_name,
      input.tag_name,
      input.release_name ?? null,
      input.body ?? null,
      input.html_url ?? null,
      input.published_at,
      source,
    ]
  );
  await db.execute(
    `DELETE FROM release_inbox WHERE id NOT IN (SELECT id FROM release_inbox ORDER BY published_at DESC LIMIT ${MAX_ROWS})`
  );
}

export async function removeInboxForRepo(repoId: number, source?: string): Promise<void> {
  const db = await getDb();
  if (source) {
    await db.execute("DELETE FROM release_inbox WHERE repo_id = $1 AND source = $2", [repoId, source]);
    await db.execute("DELETE FROM release_reads WHERE repo_id = $1 AND source = $2", [repoId, source]);
  } else {
    await db.execute("DELETE FROM release_inbox WHERE repo_id = $1", [repoId]);
    await db.execute("DELETE FROM release_reads WHERE repo_id = $1", [repoId]);
  }
}

export async function getInboxEntries(page: number = 1): Promise<InboxEntry[]> {
  const db = await getDb();
  const offset = (page - 1) * PAGE_SIZE;
  return db.select<InboxEntry[]>(
    `SELECT id, repo_id, repo_full_name, tag_name, release_name, SUBSTR(body, 1, 200) as body, html_url, published_at, fetched_at, source FROM release_inbox ORDER BY published_at DESC LIMIT ${PAGE_SIZE} OFFSET ${offset}`
  );
}

export async function markAsRead(repo_id: number, tag_name: string, source?: string): Promise<void> {
  const db = await getDb();
  const src = source ?? "github";
  await db.execute(
    `INSERT OR IGNORE INTO release_reads (repo_id, tag_name, source) VALUES ($1, $2, $3)`,
    [repo_id, tag_name, src]
  );
}

export async function markAllAsRead(): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT OR IGNORE INTO release_reads (repo_id, tag_name, source)
     SELECT repo_id, tag_name, source FROM release_inbox`
  );
}

export async function getUnreadCount(): Promise<number> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    `SELECT COUNT(*) as count FROM release_inbox r
     LEFT JOIN release_reads rr ON r.repo_id = rr.repo_id AND r.tag_name = rr.tag_name AND r.source = rr.source
     WHERE rr.id IS NULL`
  );
  return rows[0].count;
}

export async function isEntryRead(repo_id: number, tag_name: string, source?: string): Promise<boolean> {
  const db = await getDb();
  const src = source ?? "github";
  const rows = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) as count FROM release_reads WHERE repo_id = $1 AND tag_name = $2 AND source = $3",
    [repo_id, tag_name, src]
  );
  return rows[0].count > 0;
}
