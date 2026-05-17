<script lang="ts">
  import type { ViewRecord } from "../db/view_history";
  import { getViewHistory, clearViewHistory, addViewRecord } from "../db/view_history";
  import type { Repo } from "../adapters/types";
  import SearchResultCard from "./SearchResultCard.svelte";
  import EmptyState from "./EmptyState.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import DetailPage from "./DetailPage.svelte";
  import { t } from "../i18n/index";
  import { setBackHandler } from "../stores/navigation";
  import { loadFavorites, subscribe as subscribeFavorites, toggleFavorite } from "../stores/favorites";

  let history = $state<ViewRecord[]>([]);
  let favMap = $state<Record<number, boolean>>({});
  let loading = $state(true);
  let loadingMore = $state(false);
  let page = $state(1);
  let hasMore = $state(true);
  let { refreshKey = 0 }: { refreshKey?: number } = $props();
  let selectedRepo = $state<Repo | null>(null);

  async function loadHistory(p: number) {
    const items = await getViewHistory(p);
    return items;
  }

  async function refreshFavoriteMap(items: ViewRecord[]) {
    const favorites = await loadFavorites();
    const favIds = new Set(favorites.map((fav) => fav.repo_id));
    const nextMap: Record<number, boolean> = {};
    for (const item of items) {
      nextMap[item.repo_id] = favIds.has(item.repo_id);
    }
    favMap = nextMap;
  }

  async function refreshHistory(p: number, append: boolean = false) {
    try {
      const items = await getViewHistory(p);
      if (append) {
        history = [...history, ...items];
      } else {
        history = items;
      }
      hasMore = items.length === 50;
      await refreshFavoriteMap(history);
    } catch {
      if (!append) {
        history = [];
        favMap = {};
      }
    }
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    loadingMore = true;
    const nextPage = page + 1;
    await refreshHistory(nextPage, true);
    page = nextPage;
    loadingMore = false;
  }

  $effect(() => {
    refreshKey; // re-run when parent triggers a refresh
    loading = true;
    page = 1;
    refreshHistory(1)
      .finally(() => { loading = false; });

    const unsub = subscribeFavorites(() => {
      refreshFavoriteMap(history).catch(() => { favMap = {}; });
    });
    return unsub;
  });

  function openDetail(record: ViewRecord) {
    void addViewRecord({
      repo_id: record.repo_id,
      full_name: record.full_name,
      owner: record.owner,
      avatar_url: record.avatar_url,
      description: record.description,
      language: record.language,
      stars: record.stars,
      html_url: record.html_url,
      source: record.source || "github",
    }).catch((e) => console.error("addViewRecord failed:", e));
    setBackHandler(backToList);
    const source = record.source || "github";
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
      updated_at: record.viewed_at,
      source,
    } as Repo;
  }

  function backToList() {
    selectedRepo = null;
    setBackHandler(null);
    page = 1;
    void refreshHistory(1);
  }

  async function handleToggleFavorite(record: ViewRecord) {
    const isNowFav = await toggleFavorite(record.repo_id, {
      full_name: record.full_name,
      owner: record.owner,
      avatar_url: record.avatar_url || undefined,
      description: record.description || undefined,
      language: record.language || undefined,
      stars: record.stars,
      html_url: record.html_url || undefined,
    }, record.source || "github");
    favMap = { ...favMap, [record.repo_id]: isNowFav };
  }

  async function handleClearHistory() {
    await clearViewHistory();
    history = [];
    favMap = {};
  }
</script>

<div class="h-full">
  {#if selectedRepo}
    <div class="h-full min-h-0">
      <DetailPage repo={selectedRepo as any} onBack={backToList} />
    </div>
  {:else}
    <div class="p-4 h-full flex flex-col overflow-y-auto">
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">{t("history.title")}</h2>
        {#if history.length > 0}
          <button
            onclick={handleClearHistory}
            class="text-xs px-2.5 py-1 rounded bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors"
          >
            {t("history.clear")}
          </button>
        {/if}
      </div>

      {#if loading}
        <LoadingSkeleton count={4} />
      {:else if history.length === 0}
        <EmptyState message={t("history.empty")} />
      {:else}
        <div class="space-y-2">
          {#each history as record (record.repo_id)}
            <SearchResultCard
              repo={{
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
                updated_at: record.viewed_at,
                source: record.source || "github",
              } as any}
              isFavorite={favMap[record.repo_id] ?? false}
              onToggleFavorite={() => handleToggleFavorite(record)}
              onSelect={() => openDetail(record)}
            />
          {/each}
        </div>
        {#if hasMore}
          {#if loadingMore}
            <div class="py-3 text-center text-sm text-gray-400">Loading...</div>
          {:else}
            <button
              onclick={loadMore}
              class="w-full py-3 text-sm text-gray-400 hover:text-gray-200 transition-colors"
            >
              Load more
            </button>
          {/if}
        {/if}
      {/if}
    </div>
  {/if}
</div>
