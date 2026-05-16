import type { Source } from "./adapters/types";

export interface StarHistoryPoint {
  date: string;
  count: number;
}

async function fetchGitHubStarHistory(owner: string, repo: string): Promise<StarHistoryPoint[]> {
  const { fetch } = await import("@tauri-apps/plugin-http");
  const BASE_URL = "https://api.github.com";
  const points: StarHistoryPoint[] = [];
  let page = 1;
  let hasMore = true;

  const store = await (await import("@tauri-apps/plugin-store")).Store.load("settings.json");
  const token = await store.get<string>("token");

  while (hasMore && page <= 10) {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github.star+json",
      "User-Agent": "GHunter/0.1",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const url = `${BASE_URL}/repos/${owner}/${repo}/stargazers?per_page=100&page=${page}`;
    const response = await fetch(url, { headers });

    if (!response.ok) break;

    const data = await response.json() as any[];
    if (!data || data.length === 0) {
      hasMore = false;
      break;
    }

    for (const item of data) {
      const date = item.starred_at?.slice(0, 7);
      if (date) points.push({ date, count: 1 });
    }

    const link = response.headers.get("link") || "";
    hasMore = link.includes(`rel="next"`);
    page++;
  }

  return aggregateByMonth(points);
}

function aggregateByMonth(points: StarHistoryPoint[]): StarHistoryPoint[] {
  const map = new Map<string, number>();
  let cumulative = 0;
  for (const p of points) {
    cumulative++;
    map.set(p.date, cumulative);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));
}

export async function getStarHistory(
  source: Source,
  owner: string,
  repo: string
): Promise<StarHistoryPoint[]> {
  if (source === "github") {
    return fetchGitHubStarHistory(owner, repo);
  }
  return [];
}
