<script lang="ts">
  import type { Favorite } from "../db/favorites";
  import { addViewRecord } from "../db/view_history";
  import type { Repo } from "../adapters/types";
  import { getAdapter } from "../adapters/index";
  import SearchResultCard from "./SearchResultCard.svelte";
  import EmptyState from "./EmptyState.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import DetailPage from "./DetailPage.svelte";
  import { t } from "../i18n/index";
  import { setBackHandler } from "../stores/navigation";
  import { checkForUpdates } from "../updateChecker";
  import { loadFavorites, subscribe as subscribeFavorites, toggleFavorite } from "../stores/favorites";
  import { downloadAsset } from "../downloads";
  import { getPlatform } from "../platform";
  import { findAssetForPlatform } from "../releases";
  import { getStarredRepos } from "../github/starred";
  import { addFavorite } from "../db/favorites";
  import { getSetting } from "../stores/settings";

  let favorites = $state<Favorite[]>([]);
  let loading = $state(true);
  let checkingUpdates = $state(false);
  let selectedRepo = $state<Repo | null>(null);

  async function refreshFavorites() {
    favorites = await loadFavorites();
  }

  $effect(() => {
    loading = true;
    refreshFavorites()
      .catch(() => {
        favorites = [];
      })
      .finally(() => {
        loading = false;
      });

    const unsub = subscribeFavorites(() => {
      refreshFavorites().catch(() => {
        favorites = [];
      });
    });
    return unsub;
  });

  function openDetail(fav: Favorite) {
    const source = (fav.source || "github") as any;
    void addViewRecord({
      repo_id: fav.repo_id,
      full_name: fav.full_name,
      owner: fav.owner,
      avatar_url: fav.avatar_url,
      description: fav.description,
      language: fav.language,
      stars: fav.stars,
      html_url: fav.html_url,
      source,
    }).catch((e) => console.error("addViewRecord failed:", e));
    setBackHandler(backToList);
    selectedRepo = {
      id: fav.repo_id,
      full_name: fav.full_name,
      name: fav.full_name.split("/")[1] || fav.full_name,
      owner: {
        login: fav.owner,
        avatar_url: fav.avatar_url || "",
        html_url: `https://github.com/${fav.owner}`,
      },
      description: fav.description,
      html_url: fav.html_url || `https://github.com/${fav.full_name}`,
      language: fav.language,
      stars: fav.stars,
      forks: 0,
      open_issues: 0,
      topics: [],
      license: null,
      updated_at: fav.added_at,
      source,
    } as Repo;
  }

  function backToList() {
    selectedRepo = null;
    setBackHandler(null);
  }

  let downloadingRepos = $state<Set<number>>(new Set());
  let importingStars = $state(false);
  let importProgress = $state("");

  async function handleDownloadLatest(fav: Favorite) {
    if (downloadingRepos.has(fav.repo_id)) return;
    downloadingRepos.add(fav.repo_id);
    try {
      const platform = await getPlatform();
      const [owner, repo] = fav.full_name.split("/");
      const source = fav.source || "github";
      const releases = await getAdapter(source as any).getReleases(owner, repo);
      if (releases.length === 0) {
        (window as any).showToast?.(t("favorites.noReleases"), "info");
        return;
      }
      const latestRelease = releases[0];
      const asset = findAssetForPlatform(latestRelease.assets, platform);
      if (!asset) {
        (window as any).showToast?.(t("favorites.noAsset"), "info");
        return;
      }
      await downloadAsset(
        asset.browser_download_url,
        asset.name,
        latestRelease.tag_name,
        fav.repo_id,
        fav.full_name
      );
      (window as any).showToast?.(t("favorites.downloadStarted"), "success");
    } catch (err) {
      console.error("Download failed:", err);
      (window as any).showToast?.(t("favorites.downloadFailed"), "error");
    } finally {
      downloadingRepos.delete(fav.repo_id);
      downloadingRepos = new Set(downloadingRepos);
    }
  }

  async function handleImportStars() {
    const existingToken = await getSetting("token");
    if (!existingToken) {
      (window as any).showToast?.(t("favorites.importStarsNoToken"), "info");
      return;
    }
    importingStars = true;
    importProgress = t("favorites.importStarsProgress", { page: 1 });
    let imported = 0;
    let skipped = 0;
    let page = 1;
    try {
      while (true) {
        importProgress = t("favorites.importStarsProgress", { page });
        const repos = await getStarredRepos(page);
        if (repos.length === 0) break;
        for (const repo of repos) {
          try {
            await addFavorite({
              repo_id: repo.id,
              full_name: repo.full_name,
              owner: repo.owner.login,
              avatar_url: repo.owner.avatar_url,
              description: repo.description,
              language: repo.language,
              stars: repo.stargazers_count,
              html_url: repo.html_url,
            });
            imported++;
          } catch {
            skipped++;
          }
        }
        if (repos.length < 100) break;
        page++;
      }
      const msg = skipped > 0
        ? t("favorites.importStarsDoneWithSkipped", { imported, skipped })
        : t("favorites.importStarsDone", { count: imported });
      (window as any).showToast?.(msg, "success");
      await refreshFavorites();
    } catch (err: any) {
      if (err.status === 401) {
        (window as any).showToast?.(t("favorites.importStarsNoToken"), "error");
      } else {
        (window as any).showToast?.(t("favorites.importStarsError", { count: imported, error: err.message || err }), "error");
      }
    } finally {
      importingStars = false;
      importProgress = "";
    }
  }

  async function handleToggleFavorite(repo: { id: number; full_name: string; owner: string; source?: string }) {
    const isNowFav = await toggleFavorite(repo.id, {
      full_name: repo.full_name,
      owner: repo.owner,
    }, repo.source);
    if (!isNowFav) {
      favorites = favorites.filter((f) => f.repo_id !== repo.id);
    }
  }
</script>

<div class="h-full">
  {#if selectedRepo}
    <div class="h-full min-h-0">
      <DetailPage repo={selectedRepo} onBack={backToList} />
    </div>
  {:else}
    <div class="p-4 h-full flex flex-col overflow-y-auto">
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">{t("favorites.title")}</h2>
        {#if favorites.length > 0}
          <div class="flex gap-2">
            <button
              onclick={handleImportStars}
              disabled={importingStars}
              class="text-xs px-2.5 py-1 rounded bg-gray-100 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
            >
              {importingStars ? importProgress : t("favorites.importStars")}
            </button>
            <button
              onclick={async () => {
                checkingUpdates = true;
                try {
                  const updates = await checkForUpdates();
                  if (updates.length > 0) {
                    (window as any).showToast?.(t("favorites.updatesFound", { count: updates.length }), "info");
                } else {
                  (window as any).showToast?.(t("favorites.upToDate"), "success");
                }
              } catch {
                console.error("checkForUpdates failed");
              } finally {
                checkingUpdates = false;
              }
            }}
            disabled={checkingUpdates}
            class="text-xs px-2.5 py-1 rounded bg-gray-100 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
          >
            {t("favorites.checkUpdates")}
          </button>
          </div>
        {/if}
      </div>

      {#if loading}
        <LoadingSkeleton count={4} />
      {:else if favorites.length === 0}
        <EmptyState message={t("favorites.empty")} />
      {:else}
        <div class="space-y-2">
          {#each favorites as fav (fav.repo_id)}
            <div class="relative">
              <SearchResultCard
                repo={{
                  id: fav.repo_id,
                  full_name: fav.full_name,
                  name: fav.full_name.split("/")[1] || fav.full_name,
                  owner: {
                    login: fav.owner,
                    avatar_url: fav.avatar_url || "",
                    html_url: `https://github.com/${fav.owner}`,
                  },
                  description: fav.description,
                  html_url: fav.html_url || `https://github.com/${fav.full_name}`,
                  homepage: null,
                  language: fav.language,
                  stargazers_count: fav.stars,
                  forks_count: 0,
                  open_issues_count: 0,
                  topics: [],
                  license: null,
                  updated_at: fav.added_at,
                  source: fav.source || "github",
                } as any}
                isFavorite={true}
                onToggleFavorite={() => handleToggleFavorite({ id: fav.repo_id, full_name: fav.full_name, owner: fav.owner, source: fav.source })}
                onSelect={() => openDetail(fav)}
              />
              <button
                onclick={() => handleDownloadLatest(fav)}
                disabled={downloadingRepos.has(fav.repo_id)}
                class="absolute top-2 right-2 z-10 w-8 h-8 flex items-center justify-center rounded-full bg-white/90 dark:bg-gray-800/90 shadow hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                aria-label="Download latest release"
              >
                {#if downloadingRepos.has(fav.repo_id)}
                  <svg class="w-4 h-4 animate-spin text-gray-500 dark:text-gray-400" viewBox="0 0 24 24" fill="none">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                {:else}
                  <svg class="w-4 h-4 text-gray-600 dark:text-gray-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                {/if}
              </button>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>
