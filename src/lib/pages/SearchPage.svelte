<script lang="ts">
  import type { GitHubRepo } from "../github/types";
  import { searchRepositories } from "../github/search";
  import { addFavorite, removeFavorite, isFavorite, getFavorites } from "../db/favorites";
  import SearchResultCard from "./SearchResultCard.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import ErrorState from "./ErrorState.svelte";
  import EmptyState from "./EmptyState.svelte";
  import DetailPage from "./DetailPage.svelte";
  import { t } from "../i18n/index.svelte";
  import { setBackHandler } from "../stores/navigation";

  let query = $state("");
  let results = $state<GitHubRepo[]>([]);
  let loading = $state(false);
  let loadingMore = $state(false);
  let errorType = $state<"rateLimit" | "network" | "loadMore" | null>(null);
  let page = $state(1);
  let hasMore = $state(true);
  let selectedRepo = $state<GitHubRepo | null>(null);
  let favoriteIds = $state<Set<number>>(new Set());

  let errorMessage = $derived(
    errorType === "rateLimit" ? t("search.rateLimitError")
    : errorType === "network" ? t("search.networkError")
    : errorType === "loadMore" ? t("search.loadMoreFailed")
    : ""
  );

  async function loadFavorites() {
    const favs = await getFavorites();
    favoriteIds = new Set(favs.map((f) => f.repo_id));
  }

  async function handleSearch() {
    const q = query.trim();
    if (!q) return;
    loading = true;
    errorType = null;
    results = [];
    page = 1;
    hasMore = true;
    selectedRepo = null;

    try {
      const result = await searchRepositories(q);
      results = result.items;
      hasMore = result.items.length === 30;
    } catch (e: any) {
      errorType = e.isRateLimit ? "rateLimit" : "network";
    } finally {
      loading = false;
    }
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    loadingMore = true;
    try {
      const result = await searchRepositories(query.trim(), page + 1);
      results = [...results, ...result.items];
      page++;
      hasMore = result.items.length === 30;
    } catch (e: any) {
      errorType = "loadMore";
    } finally {
      loadingMore = false;
    }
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

  function selectRepo(repo: GitHubRepo) {
    selectedRepo = repo;
    setBackHandler(backToList);
  }

  function backToList() {
    selectedRepo = null;
    setBackHandler(null);
  }

  $effect(() => {
    loadFavorites();
  });
</script>

<div class="h-full flex">
  {#if selectedRepo}
    <div class="flex-1 min-h-0">
      <DetailPage repo={selectedRepo} onBack={backToList} />
    </div>
  {:else}
    <div class="flex-1 flex flex-col p-4 overflow-y-auto">
      <div class="relative mb-4">
        <input
          type="text"
          placeholder={t("search.placeholder")}
          bind:value={query}
          onkeydown={(e) => e.key === "Enter" && handleSearch()}
          class="w-full px-4 py-2.5 pl-10 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
        />
        <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 absolute left-3 top-3.5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </div>

      {#if loading}
        <LoadingSkeleton count={5} />
      {:else if errorType}
        <ErrorState message={errorMessage} onRetry={handleSearch} />
      {:else if results.length > 0}
        <div class="space-y-2">
          {#each results as repo (repo.id)}
            <SearchResultCard
              {repo}
              isFavorite={favoriteIds.has(repo.id)}
              onToggleFavorite={() => toggleFavorite(repo)}
              onSelect={() => selectRepo(repo)}
            />
          {/each}

          {#if hasMore}
            {#if loadingMore}
              <LoadingSkeleton count={2} />
            {:else}
              <button
                onclick={loadMore}
                class="w-full py-3 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                {t("search.loadMore")}
              </button>
            {/if}
          {/if}
        </div>
      {:else if query.trim()}
        <EmptyState message={t("search.noResults")} />
      {:else}
        <div class="flex-1 flex items-center justify-center text-gray-400 dark:text-gray-500">
          <p>{t("search.emptyPrompt")}</p>
        </div>
      {/if}
    </div>
  {/if}
</div>
