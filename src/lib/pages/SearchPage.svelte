<script lang="ts">
  import { addViewRecord, searchViewHistory } from "../db/view_history";
  import type { ViewRecord } from "../db/view_history";
  import { getAdapter, type Source } from "../adapters/index";
  import type { Repo, SearchFilters, SearchResults } from "../adapters/types";
  import SearchResultCard from "./SearchResultCard.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import ErrorState from "./ErrorState.svelte";
  import EmptyState from "./EmptyState.svelte";
  import DetailPage from "./DetailPage.svelte";
  import { t } from "../i18n/index";
  import { setBackHandler } from "../stores/navigation";
  import { loadFavorites, subscribe as subscribeFavorites, toggleFavorite as toggleFavoriteStore } from "../stores/favorites";
  import DiscoverOverlay from "./DiscoverOverlay.svelte";

  let activeSource = $state<Source>("github");
  let showDiscoverOverlay = $state(false);
  let discoverWasActive = $state(false);
  let query = $state("");
  let results = $state<Repo[]>([]);
  let loading = $state(false);
  let loadingMore = $state(false);
  let errorType = $state<"rateLimit" | "network" | "loadMore" | null>(null);
  let page = $state(1);
  let hasMore = $state(true);
  let selectedRepo = $state<Repo | null>(null);
  let favoriteIds = $state<Set<number>>(new Set());
  let filterLang = $state("");
  let filterSort = $state<SearchFilters["sort"]>("");
  let showFilters = $state(false);
  let searchRequestId = 0;
  let loadMoreRequestId = 0;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let suggestions = $state<ViewRecord[]>([]);
  let showSuggestions = $state(false);
  let selectedSuggestionIndex = $state(-1);
  let suggestionTimer: ReturnType<typeof setTimeout> | null = null;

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
    if (activeSource === "github" && filterLang) filters.language = filterLang;
    if (filterSort) {
      filters.sort = filterSort;
      filters.order = "desc";
    }
    return filters;
  }

  function switchSource(source: Source) {
    if (source === activeSource) return;
    activeSource = source;
    results = [];
    page = 1;
    hasMore = true;
    selectedRepo = null;
    errorType = null;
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
      const result = await getAdapter(activeSource).search(q, 1, buildFilters());
      if (requestId !== searchRequestId) return;
      results = result.items;
      hasMore = result.items.length === 30;
    } catch (e: any) {
      if (requestId !== searchRequestId) return;
      console.error(`Search error [${activeSource}]:`, e.message || e);
      if (e.name === "SourceError" || e.isRateLimit) {
        errorType = e.isRateLimit ? "rateLimit" : "network";
      } else {
        errorType = "network";
      }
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
      const result = await getAdapter(activeSource).search(query.trim(), page + 1, buildFilters());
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

  async function toggleFavorite(repo: Repo) {
    const isNowFav = await toggleFavoriteStore(repo.id, {
      full_name: repo.full_name,
      owner: repo.owner.login,
      avatar_url: repo.owner.avatar_url,
      description: repo.description ?? undefined,
      language: repo.language ?? undefined,
      stars: repo.stars,
      html_url: repo.html_url,
    }, activeSource);
    const next = new Set(favoriteIds);
    if (isNowFav) {
      next.add(repo.id);
    } else {
      next.delete(repo.id);
    }
    favoriteIds = next;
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
      source: activeSource,
    }).catch((e) => console.error("addViewRecord failed:", e));
    selectedRepo = repo;
    setBackHandler(backToList);
  }

  function backToList() {
    selectedRepo = null;
    setBackHandler(null);
    // Restore discover overlay if it was active
    if (discoverWasActive) {
      showDiscoverOverlay = true;
    }
  }

  function selectSuggestion(record: ViewRecord) {
    showSuggestions = false;
    selectedRepo = {
      id: record.repo_id,
      full_name: record.full_name,
      name: record.full_name.split("/")[1] || record.full_name,
      owner: {
        login: record.owner,
        avatar_url: record.avatar_url || "",
        html_url: `https://github.com/${record.owner}`,
      },
      description: record.description,
      html_url: record.html_url || `https://github.com/${record.full_name}`,
      language: record.language,
      stars: record.stars,
      forks: 0,
      open_issues: 0,
      topics: [],
      license: null,
      updated_at: "",
      source: activeSource,
    } as Repo;
    void addViewRecord({
      repo_id: record.repo_id,
      full_name: record.full_name,
      owner: record.owner,
      avatar_url: record.avatar_url,
      description: record.description,
      language: record.language,
      stars: record.stars,
      html_url: record.html_url,
      source: activeSource,
    }).catch((e) => console.error("addViewRecord failed:", e));
    setBackHandler(backToList);
  }

  function handleSearchKeydown(e: KeyboardEvent) {
    if (showSuggestions && suggestions.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        selectedSuggestionIndex = Math.min(selectedSuggestionIndex + 1, suggestions.length - 1);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        selectedSuggestionIndex = Math.max(selectedSuggestionIndex - 1, -1);
        return;
      }
      if (e.key === "Enter" && selectedSuggestionIndex >= 0) {
        e.preventDefault();
        selectSuggestion(suggestions[selectedSuggestionIndex]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        showSuggestions = false;
        selectedSuggestionIndex = -1;
        return;
      }
    }
    if (e.key === "Enter") {
      if (debounceTimer) clearTimeout(debounceTimer);
      handleSearch();
    }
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

  // Debounced search: auto-search 300ms after user stops typing
  $effect(() => {
    const q = query;
    if (debounceTimer) clearTimeout(debounceTimer);
    if (!q.trim()) return;
    debounceTimer = setTimeout(() => {
      handleSearch();
    }, 300);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  });

  // Search suggestions from view history: 150ms debounce
  $effect(() => {
    const q = query;
    if (suggestionTimer) clearTimeout(suggestionTimer);
    if (q.trim().length < 2) {
      suggestions = [];
      showSuggestions = false;
      return;
    }
    suggestionTimer = setTimeout(() => {
      searchViewHistory(q).then((results) => {
        suggestions = results;
        showSuggestions = results.length > 0;
        selectedSuggestionIndex = -1;
      }).catch(() => {
        suggestions = [];
        showSuggestions = false;
      });
    }, 150);
    return () => {
      if (suggestionTimer) clearTimeout(suggestionTimer);
    };
  });
</script>

<div class="h-full flex">
  {#if selectedRepo}
    <div class="flex-1 min-h-0">
      <DetailPage repo={selectedRepo} onBack={backToList} />
    </div>
  {:else}
    <div class="flex-1 flex flex-col p-4 overflow-y-auto">
      <!-- Source selector -->
      <div class="flex gap-1 mb-3">
        <button
          onclick={() => switchSource("github")}
          class="px-3 py-1.5 text-sm font-medium rounded-lg transition-colors"
          class:bg-blue-600={activeSource === "github"}
          class:text-white={activeSource === "github"}
          class:bg-gray-200={activeSource !== "github"}
          class:dark:bg-gray-700={activeSource !== "github"}
          class:text-gray-700={activeSource !== "github"}
          class:dark:text-gray-300={activeSource !== "github"}
          class:hover:bg-gray-300={activeSource !== "github"}
          class:dark:hover:bg-gray-600={activeSource !== "github"}
        >
          GitHub
        </button>
        <button
          onclick={() => switchSource("gitlab")}
          class="px-3 py-1.5 text-sm font-medium rounded-lg transition-colors"
          class:bg-blue-600={activeSource === "gitlab"}
          class:text-white={activeSource === "gitlab"}
          class:bg-gray-200={activeSource !== "gitlab"}
          class:dark:bg-gray-700={activeSource !== "gitlab"}
          class:text-gray-700={activeSource !== "gitlab"}
          class:dark:text-gray-300={activeSource !== "gitlab"}
          class:hover:bg-gray-300={activeSource !== "gitlab"}
          class:dark:hover:bg-gray-600={activeSource !== "gitlab"}
        >
          GitLab
        </button>
        <button
          onclick={() => switchSource("gitee")}
          class="px-3 py-1.5 text-sm font-medium rounded-lg transition-colors"
          class:bg-blue-600={activeSource === "gitee"}
          class:text-white={activeSource === "gitee"}
          class:bg-gray-200={activeSource !== "gitee"}
          class:dark:bg-gray-700={activeSource !== "gitee"}
          class:text-gray-700={activeSource !== "gitee"}
          class:dark:text-gray-300={activeSource !== "gitee"}
          class:hover:bg-gray-300={activeSource !== "gitee"}
          class:dark:hover:bg-gray-600={activeSource !== "gitee"}
        >
          Gitee
        </button>
      </div>

      <div class="relative mb-4">
        <input
          type="text"
          placeholder={t("search.placeholder")}
          bind:value={query}
          onkeydown={handleSearchKeydown}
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

        {#if showSuggestions}
          <div class="absolute z-20 left-0 right-0 top-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg overflow-hidden" role="listbox" aria-label="Search suggestions">
            {#each suggestions as record, i}
              <button
                role="option"
                aria-selected={i === selectedSuggestionIndex}
                onclick={() => selectSuggestion(record)}
                onmouseenter={() => selectedSuggestionIndex = i}
                class="w-full px-3 py-2 text-left text-sm transition-colors flex items-center gap-2 {i === selectedSuggestionIndex ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50'}"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 flex-shrink-0 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span class="truncate">{record.full_name}</span>
              </button>
            {/each}
          </div>
        {/if}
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

  <!-- Discover FAB -->
  {#if !selectedRepo}
    <button
      onclick={() => showDiscoverOverlay = !showDiscoverOverlay}
      class="fixed bottom-6 right-6 z-20 w-11 h-11 flex items-center justify-center rounded-full bg-blue-600 hover:bg-blue-500 text-white shadow-lg hover:shadow-xl transition-all opacity-80 hover:opacity-100"
      aria-label={t("discover.fabTooltip")}
      title={t("discover.fabTooltip")}
    >
      {#if showDiscoverOverlay}
        <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      {:else}
        <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      {/if}
    </button>
  {/if}

  <!-- Discover Overlay -->
  {#if showDiscoverOverlay && !selectedRepo}
    <DiscoverOverlay
      onClose={() => { showDiscoverOverlay = false; discoverWasActive = false; }}
      onRequestDetail={(repo) => {
        discoverWasActive = true;
        showDiscoverOverlay = false;
        selectRepo(repo);
      }}
    />
  {/if}
</div>
