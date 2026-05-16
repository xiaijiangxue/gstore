import { Store } from "@tauri-apps/plugin-store";
import { getAdapter } from "./adapters/index";
import { loadFavorites } from "./stores/favorites";

let store: Store | null = null;

async function getStore(): Promise<Store> {
  if (!store) {
    store = await Store.load("settings.json");
  }
  return store;
}

type CheckedMap = Record<string, string>;

async function getChecked(): Promise<CheckedMap> {
  const s = await getStore();
  return s.get<CheckedMap>("checked_releases").then((v) => v ?? {});
}

async function setChecked(repoId: number, tag: string) {
  const s = await getStore();
  const map = await getChecked();
  map[repoId] = tag;
  await s.set("checked_releases", map);
  await s.save();
}

export async function checkForUpdates(): Promise<string[]> {
  const favorites = await loadFavorites();
  if (favorites.length === 0) return [];

  const checked = await getChecked();
  const newReleases: string[] = [];
  let index = 0;
  const concurrency = Math.min(3, favorites.length);

  async function worker() {
    while (index < favorites.length) {
      const fav = favorites[index++];
      try {
        const source = fav.source || "github";
        const repoName = fav.full_name.split("/")[1] || fav.full_name;
        const releases = await getAdapter(source as any).getReleases(
          fav.owner,
          repoName
        );
        if (releases.length === 0) continue;

        const latest = releases[0];
        const key = `${source}:${fav.repo_id}`;
        // backward compat: keys without ":" prefix are treated as github
        const lastChecked = checked[key] ?? (source === "github" ? checked[String(fav.repo_id)] : undefined);

        if (lastChecked && latest.tag_name !== lastChecked) {
          newReleases.push(`${fav.full_name}: ${latest.tag_name}`);
        }

        checked[key] = latest.tag_name;
      } catch {
        continue;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const s = await getStore();
  await s.set("checked_releases", checked);
  await s.save();

  return newReleases;
}
