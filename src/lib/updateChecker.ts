import { Store } from "@tauri-apps/plugin-store";
import { getReleases } from "./github/releases";
import { loadFavorites } from "./stores/favorites";

let store: Store | null = null;

async function getStore(): Promise<Store> {
  if (!store) {
    store = await Store.load("settings.json");
  }
  return store;
}

type CheckedMap = Record<number, string>;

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
        const releases = await getReleases(
          fav.owner,
          fav.full_name.split("/")[1] || fav.full_name,
          1
        );
        if (releases.length === 0) continue;

        const latest = releases[0];
        const lastChecked = checked[fav.repo_id];

        if (lastChecked && latest.tag_name !== lastChecked) {
          newReleases.push(`${fav.full_name}: ${latest.tag_name}`);
        }

        checked[fav.repo_id] = latest.tag_name;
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
