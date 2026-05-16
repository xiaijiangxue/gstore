import { getDb } from "../db";

export type DownloadStatus = "completed" | "failed" | "cancelled";

export interface DownloadRecord {
  id: number;
  repo_id: number;
  repo_full_name: string;
  version: string;
  asset_name: string;
  asset_url: string | null;
  file_path: string | null;
  status: DownloadStatus;
  error_message: string | null;
  downloaded_at: string;
}

export interface DownloadRecordInput {
  repo_id: number;
  repo_full_name: string;
  version: string;
  asset_name: string;
  asset_url: string;
  file_path?: string | null;
  status: DownloadStatus;
  error_message?: string | null;
}

const PAGE_SIZE = 50;
const MAX_ROWS = 100;

export async function upsertDownloadRecord(
  input: DownloadRecordInput
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO download_history (
        repo_id,
        repo_full_name,
        version,
        asset_name,
        asset_url,
        file_path,
        status,
        error_message
      )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT(repo_id, version, asset_name) DO UPDATE SET
        repo_full_name = excluded.repo_full_name,
        asset_url = excluded.asset_url,
        file_path = excluded.file_path,
        status = excluded.status,
        error_message = excluded.error_message,
        downloaded_at = datetime('now')`,
    [
      input.repo_id,
      input.repo_full_name,
      input.version,
      input.asset_name,
      input.asset_url,
      input.file_path ?? null,
      input.status,
      input.error_message ?? null,
    ]
  );
  await db.execute(
    `DELETE FROM download_history WHERE id NOT IN (SELECT id FROM download_history ORDER BY downloaded_at DESC LIMIT ${MAX_ROWS})`
  );
}

export async function getDownloadHistory(page: number = 1): Promise<DownloadRecord[]> {
  const db = await getDb();
  const offset = (page - 1) * PAGE_SIZE;
  return db.select<DownloadRecord[]>(
    `SELECT * FROM download_history ORDER BY downloaded_at DESC LIMIT ${PAGE_SIZE} OFFSET ${offset}`
  );
}

export async function removeDownloadRecord(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM download_history WHERE id = $1", [id]);
}

export async function removeDownloadRecordByAssetUrl(
  assetUrl: string
): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM download_history WHERE asset_url = $1", [assetUrl]);
}

export async function clearDownloadHistory(): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM download_history");
}

export async function isDownloaded(
  repoId: number,
  version: string,
  assetName: string
): Promise<boolean> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) as count FROM download_history WHERE repo_id = $1 AND version = $2 AND asset_name = $3 AND status = 'completed'",
    [repoId, version, assetName]
  );
  return rows[0].count > 0;
}
