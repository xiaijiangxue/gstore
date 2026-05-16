import { getDb } from "../db";
import { removeInboxForRepo } from "./release_inbox";

export interface Favorite {
  id: number;
  repo_id: number;
  full_name: string;
  owner: string;
  avatar_url: string | null;
  description: string | null;
  language: string | null;
  stars: number;
  html_url: string | null;
  added_at: string;
}

export interface FavoriteInput {
  repo_id: number;
  full_name: string;
  owner: string;
  avatar_url?: string;
  description?: string;
  language?: string;
  stars?: number;
  html_url?: string;
}

export async function addFavorite(input: FavoriteInput): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT OR IGNORE INTO favorites (repo_id, full_name, owner, avatar_url, description, language, stars, html_url)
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

export async function removeFavorite(repoId: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM favorites WHERE repo_id = $1", [repoId]);
  await removeInboxForRepo(repoId);
}

export async function getFavorites(): Promise<Favorite[]> {
  const db = await getDb();
  return db.select<Favorite[]>(
    "SELECT * FROM favorites ORDER BY added_at DESC"
  );
}

export async function isFavorite(repoId: number): Promise<boolean> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) as count FROM favorites WHERE repo_id = $1",
    [repoId]
  );
  return rows[0].count > 0;
}
