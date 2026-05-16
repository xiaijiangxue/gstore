import { getDb } from "../db";

export interface DashboardStats {
  totalFavorites: number;
  totalDownloads: number;
  unreadUpdates: number;
  totalViewHistory: number;
}

export interface LanguageDist {
  language: string;
  count: number;
}

export interface SourceDist {
  source: string;
  count: number;
}

export interface ActivityEvent {
  type: "favorite" | "download" | "view";
  projectName: string;
  time: string;
}

export interface WeeklyActivity {
  week: string;
  count: number;
}

export async function getStats(): Promise<DashboardStats> {
  const db = await getDb();
  const [favs, downloads, views] = await Promise.all([
    db.select<{ count: number }[]>("SELECT COUNT(*) as count FROM favorites"),
    db.select<{ count: number }[]>("SELECT COUNT(*) as count FROM download_history WHERE status = 'completed'"),
    db.select<{ count: number }[]>("SELECT COUNT(*) as count FROM view_history"),
  ]);
  let unread = 0;
  try {
    const inboxCount = await db.select<{ count: number }[]>(
      `SELECT COUNT(*) as count FROM release_inbox r
       WHERE NOT EXISTS (SELECT 1 FROM release_reads rr WHERE rr.repo_id = r.repo_id AND rr.tag_name = r.tag_name)`
    );
    unread = inboxCount[0].count;
  } catch {
    unread = 0;
  }
  return {
    totalFavorites: favs[0].count,
    totalDownloads: downloads[0].count,
    unreadUpdates: unread,
    totalViewHistory: views[0].count,
  };
}

export async function getLanguageDistribution(): Promise<LanguageDist[]> {
  const db = await getDb();
  const rows = await db.select<{ language: string | null; count: number }[]>(
    `SELECT language, COUNT(*) as count FROM favorites GROUP BY language ORDER BY count DESC`
  );
  const other: LanguageDist[] = [];
  const named: LanguageDist[] = [];
  for (const row of rows) {
    if (!row.language) {
      other.push({ language: "Other", count: row.count });
    } else {
      named.push({ language: row.language, count: row.count });
    }
  }
  return [...named, ...other];
}

export async function getSourceDistribution(): Promise<SourceDist[]> {
  const db = await getDb();
  return db.select<SourceDist[]>(
    `SELECT source, COUNT(*) as count FROM favorites GROUP BY source ORDER BY count DESC`
  );
}

export async function getRecentActivity(limit: number = 20): Promise<ActivityEvent[]> {
  const db = await getDb();
  const rows = await db.select<{ type: string; projectName: string; time: string }[]>(
    `SELECT 'favorite' as type, full_name as projectName, added_at as time FROM favorites
     UNION ALL
     SELECT 'download' as type, repo_full_name as projectName, downloaded_at as time FROM download_history WHERE status = 'completed'
     UNION ALL
     SELECT 'view' as type, full_name as projectName, viewed_at as time FROM view_history
     ORDER BY time DESC LIMIT $1`,
    [limit]
  );
  return rows.map((r) => ({
    type: r.type as "favorite" | "download" | "view",
    projectName: r.projectName,
    time: r.time,
  }));
}

export async function getWeeklyActivity(weeks: number = 4): Promise<WeeklyActivity[]> {
  const db = await getDb();
  const result: WeeklyActivity[] = [];
  const now = new Date();
  for (let i = weeks - 1; i >= 0; i--) {
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay() - i * 7);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const startStr = weekStart.toISOString();
    const endStr = weekEnd.toISOString();

    const [favCount, dlCount] = await Promise.all([
      db.select<{ count: number }[]>(
        "SELECT COUNT(*) as count FROM favorites WHERE added_at >= $1 AND added_at < $2",
        [startStr, endStr]
      ),
      db.select<{ count: number }[]>(
        "SELECT COUNT(*) as count FROM download_history WHERE downloaded_at >= $1 AND downloaded_at < $2 AND status = 'completed'",
        [startStr, endStr]
      ),
    ]);
    const weekNum = Math.ceil(((weekStart.getTime() - new Date(weekStart.getFullYear(), 0, 1).getTime()) / 86400000 + weekStart.getDay() + 1) / 7);
    const label = `W${weekNum}`;
    result.push({
      week: label,
      count: favCount[0].count + dlCount[0].count,
    });
  }
  return result;
}
