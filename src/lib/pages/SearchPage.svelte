<script lang="ts">
  import type { GitHubRepo } from "../github/types";
  import { searchRepositories } from "../github/search";
  import type { SearchFilters } from "../github/search";
  import { addViewRecord } from "../db/view_history";
  import SearchResultCard from "./SearchResultCard.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import ErrorState from "./ErrorState.svelte";
  import EmptyState from "./EmptyState.svelte";
  import DetailPage from "./DetailPage.svelte";
  import { t } from "../i18n/index";
  import { setBackHandler } from "../stores/navigation";
  import { loadFavorites, subscribe as subscribeFavorites, toggleFavorite as toggleFavoriteStore } from "../stores/favorites";

  let query = $state("");
  let results = $state<GitHubRepo[]>([]);
  let loading = $state(false);
  let loadingMore = $state(false);
  let errorType = $state<"rateLimit" | "network" | "loadMore" | null>(null);
  let page = $state(1);
  let hasMore = $state(true);
  let selectedRepo = $state<GitHubRepo | null>(null);
  let favoriteIds = $state<Set<number>>(new Set());
  let filterLang = $state("");
  let filterSort = $state<SearchFilters["sort"]>("");
  let showFilters = $state(false);
  let searchRequestId = 0;
  let loadMoreRequestId = 0;

  let errorMessage = $derived(
    errorType === "rateLimit" ? t("search.rateLimitError")
    : errorType === "network" ? t("search.networkError")
    : errorType === "loadMore" ? t("search.loadMoreFailed")
    : ""
  );

  async function refreshFavorites() {
    const favs = await loadFavorites();
    favoriteIds = new Set(favs.map((f) => f.repo_id));
  }

  function buildFilters(): SearchFilters {
    const filters: SearchFilters = {};
    if (filterLang) filters.language = filterLang;
    if (filterSort) {
      filters.sort = filterSort;
      filters.order = "desc";
    }
    return filters;
  }

  async function handleSearch() {
    const q = query.trim();
    if (!q) return;
    const requestId = ++searchRequestId;
    loading = true;
    errorType = null;
    results = [];
    page = 1;
    hasMore = true;
    selectedRepo = null;

    try {
      const result = await searchRepositories(q, 1, buildFilters());
      if (requestId !== searchRequestId) return;
      results = result.items;
      hasMore = result.items.length === 30;
    } catch (e: any) {
      if (requestId !== searchRequestId) return;
      errorType = e.isRateLimit ? "rateLimit" : "network";
    } finally {
      if (requestId === searchRequestId) loading = false;
    }
  }

  async function handleSearchWithFilters() {
    if (query.trim()) {
      await handleSearch();
    }
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    const requestId = ++loadMoreRequestId;
    loadingMore = true;
    try {
      const result = await searchRepositories(query.trim(), page + 1, buildFilters());
      if (requestId !== loadMoreRequestId) return;
      results = [...results, ...result.items];
      page++;
      hasMore = result.items.length === 30;
    } catch (e: any) {
      if (requestId !== loadMoreRequestId) return;
      errorType = "loadMore";
    } finally {
      if (requestId === loadMoreRequestId) loadingMore = false;
    }
  }

  async function toggleFavorite(repo: GitHubRepo) {
    const isNowFav = await toggleFavoriteStore(repo.id, {
      full_name: repo.full_name,
      owner: repo.owner.login,
      avatar_url: repo.owner.avatar_url,
      description: repo.description,
      language: repo.language,
      stars: repo.stargazers_count,
      html_url: repo.html_url,
    });
    const next = new Set(favoriteIds);
    if (isNowFav) {
      next.add(repo.id);
    } else {
      next.delete(repo.id);
    }
    favoriteIds = next;
  }

  function selectRepo(repo: GitHubRepo) {
    void addViewRecord({
      repo_id: repo.id,
      full_name: repo.full_name,
      owner: repo.owner.login,
      avatar_url: repo.owner.avatar_url,
      description: repo.description,
      language: repo.language,
      stars: repo.stargazers_count,
      html_url: repo.html_url,
    }).catch((e) => console.error("addViewRecord failed:", e));
    selectedRepo = repo;
    setBackHandler(backToList);
  }

  function backToList() {
    selectedRepo = null;
    setBackHandler(null);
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
    return unsub;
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
        <button
          onclick={() => (showFilters = !showFilters)}
          class="absolute right-2 top-2 p-1.5 rounded text-gray-500 hover:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          aria-label="Toggle filters"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
          </svg>
        </button>
      </div>

      {#if showFilters}
        <div class="flex gap-2 mb-4 items-end">
          <div class="flex-1">
            <label class="block text-xs text-gray-500 mb-1">{t("search.filterLanguage")}</label>
            <input
              type="text"
              placeholder="e.g. TypeScript, Rust, Python"
              bind:value={filterLang}
              onkeydown={(e) => e.key === "Enter" && handleSearchWithFilters()}
              class="w-full px-2.5 py-1.5 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>
          <div>
            <label class="block text-xs text-gray-500 mb-1">{t("search.filterSort")}</label>
            <select
              bind:value={filterSort}
              onchange={handleSearchWithFilters}
              class="px-2.5 py-1.5 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:border-blue-500 transition-colors"
            >
              <option value="">{t("search.filterSortBest")}</option>
              <option value="stars">{t("search.filterSortStars")}</option>
              <option value="forks">{t("search.filterSortForks")}</option>
              <option value="updated">{t("search.filterSortUpdated")}</option>
            </select>
          </div>
          <button
            onclick={handleSearchWithFilters}
            class="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 rounded text-sm text-white transition-colors"
          >
            {t("search.filterApply")}
          </button>
        </div>
      {/if}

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
