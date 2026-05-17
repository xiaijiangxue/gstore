import { getDb } from "../db";

export interface WeeklyRelease {
  repoId: number;
  repoFullName: string;
  tagName: string;
  publishedAt: string;
  source: string;
}

export interface QuietRepo {
  repoId: number;
  repoFullName: string;
  daysSinceLastRelease: number;
  source: string;
}

export interface DigestData {
  weeklyReleases: WeeklyRelease[];
  quietRepos: QuietRepo[];
}

let cachedDigest: DigestData | null = null;

export async function computeDigest(refresh: boolean = false): Promise<DigestData> {
  if (cachedDigest && !refresh) return cachedDigest;

  const db = await getDb();

  // 1. Get releases from past 7 days
  const weeklyRows = await db.select<WeeklyRelease[]>(
    `SELECT repo_id as repoId, repo_full_name as repoFullName, tag_name as tagName, published_at as publishedAt, source
     FROM release_inbox
     WHERE published_at >= datetime('now', '-7 days')
     ORDER BY published_at DESC`
  );

  // 2. Get quiet repos (no release in 30+ days)
  const quietRows = await db.select<{ repoId: number; repoFullName: string; latestRelease: string; source: string }[]>(
    `SELECT repo_id as repoId, repo_full_name as repoFullName, MAX(published_at) as latestRelease, source
     FROM release_inbox
     GROUP BY repo_id
     HAVING latestRelease < datetime('now', '-30 days')`
  );

  const quietRepos: QuietRepo[] = quietRows.map(r => ({
    repoId: r.repoId,
    repoFullName: r.repoFullName,
    daysSinceLastRelease: Math.floor((Date.now() - new Date(r.latestRelease).getTime()) / 86400000),
    source: r.source,
  }));

  cachedDigest = { weeklyReleases: weeklyRows, quietRepos };
  return cachedDigest;
}

export function clearDigestCache() {
  cachedDigest = null;
}

export async function fetchStarDelta(
  repoId: number,
  owner: string,
  repoName: string,
  source: string
): Promise<number | null> {
  try {
    const { getAdapter } = await import("../adapters/index");
    const { loadFavorites } = await import("../stores/favorites");
    const favorites = await loadFavorites();
    const fav = favorites.find((f) => f.repo_id === repoId);
    const storedStars = fav?.stars ?? 0;

    const repo = await getAdapter(source as any).getRepo(owner, repoName);
    return repo.stars - storedStars;
  } catch {
    return null;
  }
}
