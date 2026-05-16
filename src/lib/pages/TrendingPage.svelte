<script lang="ts">
  import type { GitHubRepo } from "../github/types";
  import { searchRepositories } from "../github/search";
  import { addFavorite, removeFavorite, isFavorite, getFavorites } from "../db/favorites";
  import SearchResultCard from "./SearchResultCard.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import ErrorState from "./ErrorState.svelte";
  import DetailPage from "./DetailPage.svelte";
  import { t, localeStore } from "../i18n/index";
  import { setBackHandler } from "../stores/navigation";

  let results = $state<GitHubRepo[]>([]);
  let loading = $state(true);
  let errorType = $state<"error" | null>(null);
  let selectedRepo = $state<GitHubRepo | null>(null);
  let favoriteIds = $state<Set<number>>(new Set());
  let period = $state<"daily" | "weekly" | "monthly">("weekly");

  async function loadFavorites() {
    const favs = await getFavorites();
    favoriteIds = new Set(favs.map((f) => f.repo_id));
  }

  function dateDaysAgo(n: number): string {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toISOString().split("T")[0];
  }

  async function fetchTrending() {
    loading = true;
    errorType = null;
    const days = period === "daily" ? 1 : period === "weekly" ? 7 : 30;
    const dateStr = dateDaysAgo(days);
    try {
      const result = await searchRepositories(`stars:>100 pushed:>${dateStr}`, 1, { sort: "stars" });
      results = result.items;
    } catch {
      errorType = "error";
    } finally {
      loading = false;
    }
  }

  function selectRepo(repo: GitHubRepo) {
    selectedRepo = repo;
    setBackHandler(backToList);
  }

  function backToList() {
    selectedRepo = null;
    setBackHandler(null);
  }

  async function toggleFavorite(repo: GitHubRepo) {
    if (favoriteIds.has(repo.id)) {
      await removeFavorite(repo.id);
      favoriteIds.delete(repo.id);
    } else {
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
      favoriteIds.add(repo.id);
    }
    favoriteIds = new Set(favoriteIds);
  }

  $effect(() => {
    loadFavorites();
    fetchTrending();
  });
let _localeTrigger = $localeStore;
</script>

<div class="h-full flex">
  {#if selectedRepo}
    <div class="flex-1 min-h-0">
      <DetailPage repo={selectedRepo} onBack={backToList} />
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
              {repo}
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
