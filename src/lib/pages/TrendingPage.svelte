<script lang="ts">
  import type { Repo } from "../adapters/types";
  import { getAdapter } from "../adapters/index";
  import { addViewRecord } from "../db/view_history";
  import SearchResultCard from "./SearchResultCard.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import ErrorState from "./ErrorState.svelte";
  import DetailPage from "./DetailPage.svelte";
  import { t } from "../i18n/index";
  import { setBackHandler } from "../stores/navigation";
  import { loadFavorites, subscribe as subscribeFavorites, toggleFavorite as toggleFavoriteStore } from "../stores/favorites";

  let results = $state<Repo[]>([]);
  let loading = $state(true);
  let errorType = $state<"error" | null>(null);
  let selectedRepo = $state<Repo | null>(null);
  let favoriteIds = $state<Set<number>>(new Set());
  let period = $state<"daily" | "weekly" | "monthly">("weekly");
  let trendingRequestId = 0;

  async function refreshFavorites() {
    const favs = await loadFavorites();
    favoriteIds = new Set(favs.map((f) => f.repo_id));
  }

  function dateDaysAgo(n: number): string {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toISOString().split("T")[0];
  }

  async function fetchTrending() {
    const requestId = ++trendingRequestId;
    loading = true;
    errorType = null;
    const days = period === "daily" ? 1 : period === "weekly" ? 7 : 30;
    const dateStr = dateDaysAgo(days);
    try {
      const result = await getAdapter("github").search(`stars:>100 pushed:>${dateStr}`, 1, { sort: "stars" });
      if (requestId !== trendingRequestId) return;
      results = result.items;
    } catch {
      if (requestId !== trendingRequestId) return;
      errorType = "error";
    } finally {
      if (requestId === trendingRequestId) loading = false;
    }
  }

  function selectRepo(repo: Repo) {
    void addViewRecord({
      repo_id: repo.id,
      full_name: repo.full_name,
      owner: repo.owner.login,
      avatar_url: repo.owner.avatar_url,
      description: repo.description,
      language: repo.language,
      stars: repo.stars,
      html_url: repo.html_url,
      source: "github",
    }).catch((e) => console.error("addViewRecord failed:", e));
    selectedRepo = repo;
    setBackHandler(backToList);
  }

  function backToList() {
    selectedRepo = null;
    setBackHandler(null);
  }

  async function toggleFavorite(repo: Repo) {
    const isNowFav = await toggleFavoriteStore(repo.id, {
      full_name: repo.full_name,
      owner: repo.owner.login,
      avatar_url: repo.owner.avatar_url,
      description: repo.description,
      language: repo.language,
      stars: repo.stars,
      html_url: repo.html_url,
    }, "github");
    const next = new Set(favoriteIds);
    if (isNowFav) {
      next.add(repo.id);
    } else {
      next.delete(repo.id);
    }
    favoriteIds = next;
  }

  $effect(() => {
    refreshFavorites().catch(() => {
      favoriteIds = new Set();
    });
    const unsub = subscribeFavorites(() => {
      refreshFavorites().catch(() => {
        favoriteIds = new Set();
      });
    });
    fetchTrending();
    return unsub;
  });
</script>

<div class="h-full flex">
  {#if selectedRepo}
    <div class="flex-1 min-h-0">
      <DetailPage repo={selectedRepo as any} onBack={backToList} />
    </div>
  {:else}
    <div class="flex-1 flex flex-col p-4 overflow-y-auto">
      <div class="flex items-center gap-3 mb-4">
        <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">{t("trending.title")}</h2>
        <div class="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
          {#each ["daily", "weekly", "monthly"] as p}
            <button
              onclick={() => { period = p as typeof period; fetchTrending(); }}
              class="px-2.5 py-1 text-xs rounded-md transition-colors {period === p ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}"
            >
              {p === "daily" ? t("trending.today") : p === "weekly" ? t("trending.thisWeek") : t("trending.thisMonth")}
            </button>
          {/each}
        </div>
      </div>

      {#if loading}
        <LoadingSkeleton count={5} />
      {:else if errorType}
        <ErrorState message={t("trending.error")} onRetry={fetchTrending} />
      {:else}
        <div class="space-y-2">
          {#each results as repo (repo.id)}
            <SearchResultCard
              repo={repo as any}
              isFavorite={favoriteIds.has(repo.id)}
              onToggleFavorite={() => toggleFavorite(repo)}
              onSelect={() => selectRepo(repo)}
            />
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>
