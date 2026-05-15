import { getDb } from "../db";

export interface DownloadRecord {
  id: number;
  repo_id: number;
  repo_full_name: string;
  version: string;
  asset_name: string;
  file_path: string;
  downloaded_at: string;
}

export interface DownloadRecordInput {
  repo_id: number;
  repo_full_name: string;
  version: string;
  asset_name: string;
  file_path: string;
}

export async function addDownloadRecord(
  input: DownloadRecordInput
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT OR IGNORE INTO download_history (repo_id, repo_full_name, version, asset_name, file_path)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      input.repo_id,
      input.repo_full_name,
      input.version,
      input.asset_name,
      input.file_path,
    ]
  );
}

export async function getDownloadHistory(): Promise<DownloadRecord[]> {
  const db = await getDb();
  return db.select<DownloadRecord[]>(
    "SELECT * FROM download_history ORDER BY downloaded_at DESC"
  );
}

export async function isDownloaded(
  repoId: number,
  version: string,
  assetName: string
): Promise<boolean> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) as count FROM download_history WHERE repo_id = $1 AND version = $2 AND asset_name = $3",
    [repoId, version, assetName]
  );
  return rows[0].count > 0;
}
