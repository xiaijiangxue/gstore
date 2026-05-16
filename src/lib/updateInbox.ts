import { loadFavorites } from "./stores/favorites";
import { getReleases } from "./github/releases";
import { insertInboxEntry } from "./db/release_inbox";

export async function refreshInbox(): Promise<void> {
  const favorites = await loadFavorites();
  if (favorites.length === 0) return;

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
        await insertInboxEntry({
          repo_id: fav.repo_id,
          repo_full_name: fav.full_name,
          tag_name: latest.tag_name,
          release_name: latest.name,
          body: latest.body,
          html_url: latest.html_url,
          published_at: latest.published_at,
        });
      } catch {
        continue;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
}
