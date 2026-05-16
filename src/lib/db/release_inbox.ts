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
}

export interface InboxEntryInput {
  repo_id: number;
  repo_full_name: string;
  tag_name: string;
  release_name?: string | null;
  body?: string | null;
  html_url?: string | null;
  published_at: string;
}

export async function insertInboxEntry(input: InboxEntryInput): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT OR IGNORE INTO release_inbox (repo_id, repo_full_name, tag_name, release_name, body, html_url, published_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      input.repo_id,
      input.repo_full_name,
      input.tag_name,
      input.release_name ?? null,
      input.body ?? null,
      input.html_url ?? null,
      input.published_at,
    ]
  );
}

export async function getInboxEntries(): Promise<InboxEntry[]> {
  const db = await getDb();
  return db.select<InboxEntry[]>(
    "SELECT * FROM release_inbox ORDER BY published_at DESC"
  );
}

export async function markAsRead(repo_id: number, tag_name: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT OR IGNORE INTO release_reads (repo_id, tag_name) VALUES ($1, $2)`,
    [repo_id, tag_name]
  );
}

export async function markAllAsRead(): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT OR IGNORE INTO release_reads (repo_id, tag_name)
     SELECT repo_id, tag_name FROM release_inbox`
  );
}

export async function getUnreadCount(): Promise<number> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    `SELECT COUNT(*) as count FROM release_inbox r
     LEFT JOIN release_reads rr ON r.repo_id = rr.repo_id AND r.tag_name = rr.tag_name
     WHERE rr.id IS NULL`
  );
  return rows[0].count;
}

export async function getReadSet(): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.select<{ repo_id: number; tag_name: string }[]>(
    "SELECT repo_id, tag_name FROM release_reads"
  );
  return new Set(rows.map((r) => `${r.repo_id}:${r.tag_name}`));
}
