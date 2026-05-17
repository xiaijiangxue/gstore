<script lang="ts">
  import type { Favorite } from "../db/favorites";
  import { addViewRecord } from "../db/view_history";
  import type { Repo } from "../adapters/types";
  import { getAdapter } from "../adapters/index";
  import SearchResultCard from "./SearchResultCard.svelte";
  import EmptyState from "./EmptyState.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import DetailPage from "./DetailPage.svelte";
  import TagManagerModal from "../components/TagManagerModal.svelte";
  import TagSelector from "../components/TagSelector.svelte";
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
  import { getAllTags, getAllFavoriteTagMappings } from "../db/tags";
  import type { TagWithCount, Tag, FavoriteTagMapping } from "../db/tags";

  let favorites = $state<Favorite[]>([]);
  let loading = $state(true);
  let checkingUpdates = $state(false);
  let selectedRepo = $state<Repo | null>(null);

  // Tag-related state
  let allTags = $state<TagWithCount[]>([]);
  let favoriteTagsMap = $state<Map<number, Tag[]>>(new Map());
  let selectedTagIds = $state<Set<number>>(new Set());
  let showTagManager = $state(false);
  let activeTagSelector = $state<{ favoriteId: number; currentTagIds: number[] } | null>(null);
  let batchTagSelector = $state<{ favoriteIds: number[]; currentTagIds: number[] } | null>(null);

  // Batch mode state
  let isBatchMode = $state(false);
  let selectedFavIds = $state<Set<number>>(new Set());

  async function refreshFavorites() {
    favorites = await loadFavorites();
    await loadTagData();
  }

  async function loadTagData() {
    try {
      const [tags, mappings] = await Promise.all([
        getAllTags(),
        getAllFavoriteTagMappings(),
      ]);
      allTags = tags;
      const map = new Map<number, Tag[]>();
      for (const m of mappings) {
        const tag = allTags.find((t) => t.id === m.tag_id);
        if (tag) {
          const list = map.get(m.favorite_id) || [];
          list.push(tag);
          map.set(m.favorite_id, list);
        }
      }
      favoriteTagsMap = map;
    } catch (e) {
      console.error("Failed to load tag data:", e);
    }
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

  // Filtered favorites based on selected tags
  let filteredFavorites = $derived.by(() => {
    if (selectedTagIds.size === 0) return favorites;
    return favorites.filter((fav) => {
      const tags = favoriteTagsMap.get(fav.id) || [];
      return tags.some((t) => selectedTagIds.has(t.id));
    });
  });

  function toggleTagFilter(tagId: number) {
    const next = new Set(selectedTagIds);
    if (next.has(tagId)) {
      next.delete(tagId);
    } else {
      next.add(tagId);
    }
    selectedTagIds = next;
  }

  function clearTagFilter() {
    selectedTagIds = new Set();
  }

  function openTagSelector(favoriteId: number) {
    const currentTags = favoriteTagsMap.get(favoriteId) || [];
    activeTagSelector = {
      favoriteId,
      currentTagIds: currentTags.map((t) => t.id),
    };
  }

  function closeTagSelector() {
    activeTagSelector = null;
  }

  function handleTagSaved() {
    activeTagSelector = null;
    batchTagSelector = null;
    loadTagData();
  }

  function openBatchTagSelector() {
    if (selectedFavIds.size === 0) return;
    // Get common tag IDs across all selected favorites
    const commonTagIds = new Set<number>();
    let first = true;
    for (const favId of selectedFavIds) {
      const tags = favoriteTagsMap.get(favId) || [];
      const ids = new Set(tags.map((t) => t.id));
      if (first) {
        for (const id of ids) commonTagIds.add(id);
        first = false;
      } else {
        for (const id of commonTagIds) {
          if (!ids.has(id)) commonTagIds.delete(id);
        }
      }
    }
    batchTagSelector = {
      favoriteIds: Array.from(selectedFavIds),
      currentTagIds: Array.from(commonTagIds),
    };
  }

  function closeBatchTagSelector() {
    batchTagSelector = null;
  }

  // Batch mode functions
  function toggleBatchMode() {
    isBatchMode = !isBatchMode;
    if (!isBatchMode) {
      selectedFavIds = new Set();
    }
  }

  function toggleFavSelection(favId: number) {
    const next = new Set(selectedFavIds);
    if (next.has(favId)) {
      next.delete(favId);
    } else {
      next.add(favId);
    }
    selectedFavIds = next;
  }

  function selectAllFavs() {
    selectedFavIds = new Set(filteredFavorites.map((f) => f.id));
  }

  function clearSelection() {
    selectedFavIds = new Set();
  }

  function exitBatchMode() {
    isBatchMode = false;
    selectedFavIds = new Set();
  }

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

  async function handleToggleFavorite(fav: Favorite) {
    const isNowFav = await toggleFavorite(fav.repo_id, {
      full_name: fav.full_name,
      owner: fav.owner,
      avatar_url: fav.avatar_url || undefined,
      description: fav.description || undefined,
      language: fav.language || undefined,
      stars: fav.stars,
      html_url: fav.html_url || undefined,
    }, fav.source);
    if (!isNowFav) {
      favorites = favorites.filter((f) => f.repo_id !== fav.repo_id);
    }
  }

  function colorStyle(color: string) {
    return `background-color: ${color}33; color: color-mix(in srgb, ${color}, #000 40%);`;
  }
</script>

<div class="h-full">
  {#if selectedRepo}
    <div class="h-full min-h-0">
      <DetailPage repo={selectedRepo} onBack={backToList} />
    </div>
  {:else}
    <div class="p-4 h-full flex flex-col overflow-y-auto">
      <!-- Header row -->
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">{t("favorites.title")}</h2>
        {#if favorites.length > 0}
          <div class="flex gap-2">
            <button
              onclick={toggleBatchMode}
              class="text-xs px-2.5 py-1 rounded {isBatchMode ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300' : 'bg-gray-100 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300'} hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            >
              {t("favorites.tags.batchMode")}
            </button>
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

      <!-- Tag filter row -->
      {#if allTags.length > 0 || selectedTagIds.size > 0}
        <div class="flex items-center gap-2 mb-4 flex-wrap">
          <button
            onclick={clearTagFilter}
            class="px-3 py-1 rounded-full text-xs font-medium transition-colors {selectedTagIds.size === 0 ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300' : 'bg-gray-100 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'}"
          >
            {t("favorites.tags.filterAll")}
          </button>
          {#each allTags.filter((t) => t.count > 0) as tag (tag.id)}
            <button
              onclick={() => toggleTagFilter(tag.id)}
              class="px-3 py-1 rounded-full text-xs font-medium transition-all {selectedTagIds.has(tag.id) ? 'ring-2 ring-offset-1 dark:ring-offset-gray-900' : 'opacity-80 hover:opacity-100'}"
              style="{colorStyle(tag.color)} {selectedTagIds.has(tag.id) ? `ring-color: ${tag.color}` : ''}"
            >
              {tag.name}
              <span class="ml-1 opacity-60">({tag.count})</span>
            </button>
          {/each}
          <button
            onclick={() => showTagManager = true}
            class="p-1 rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            aria-label={t("favorites.tags.manageTitle")}
            title={t("favorites.tags.manageTitle")}
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
          {#if selectedTagIds.size > 0}
            <button
              onclick={clearTagFilter}
              class="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 underline"
            >
              {t("favorites.tags.clearFilter")}
            </button>
          {/if}
        </div>
      {/if}

      <!-- Batch mode hint -->
      {#if isBatchMode}
        <div class="mb-3 p-2 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 text-sm text-blue-700 dark:text-blue-300">
          {t("favorites.tags.batchModeHint")}
        </div>
      {/if}

      {#if loading}
        <LoadingSkeleton count={4} />
      {:else if filteredFavorites.length === 0}
        <EmptyState message={favorites.length === 0 ? t("favorites.empty") : t("search.noResults")} />
      {:else}
        <div class="space-y-2">
          {#each filteredFavorites as fav (fav.id)}
            <div class="relative">
              {#if isBatchMode}
                <div class="absolute left-2 top-1/2 -translate-y-1/2 z-20">
                  <input
                    type="checkbox"
                    checked={selectedFavIds.has(fav.id)}
                    onchange={() => toggleFavSelection(fav.id)}
                    class="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 focus:ring-offset-0 dark:focus:ring-offset-gray-900"
                  />
                </div>
              {/if}
              <div class={isBatchMode ? "pl-8" : ""}>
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
                  onToggleFavorite={() => handleToggleFavorite(fav)}
                  onSelect={() => openDetail(fav)}
                />
                <!-- Tags row -->
                {#if (favoriteTagsMap.get(fav.id) || []).length > 0}
                  <div class="flex items-center gap-1.5 mt-1 ml-1 flex-wrap">
                    {#each favoriteTagsMap.get(fav.id) || [] as tag (tag.id)}
                      <button
                        onclick={() => { clearTagFilter(); toggleTagFilter(tag.id); }}
                        class="px-2 py-0.5 rounded text-xs font-medium transition-opacity hover:opacity-80"
                        style={colorStyle(tag.color)}
                      >
                        {tag.name}
                      </button>
                    {/each}
                    <button
                      onclick={() => openTagSelector(fav.id)}
                      class="px-2 py-0.5 rounded text-xs font-medium text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 border border-dashed border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500 transition-colors"
                    >
                      +
                    </button>
                  </div>
                {:else}
                  <div class="mt-1 ml-1">
                    <button
                      onclick={() => openTagSelector(fav.id)}
                      class="px-2 py-0.5 rounded text-xs font-medium text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 border border-dashed border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500 transition-colors"
                    >
                      + {t("favorites.tags.newTag")}
                    </button>
                  </div>
                {/if}
              </div>
              {#if !isBatchMode}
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
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

<!-- Tag Manager Modal -->
<TagManagerModal
  show={showTagManager}
  onClose={() => { showTagManager = false; loadTagData(); }}
/>

<!-- Tag Selector for single favorite -->
{#if activeTagSelector}
  <TagSelector
    favoriteIds={[activeTagSelector.favoriteId]}
    currentTagIds={activeTagSelector.currentTagIds}
    onClose={closeTagSelector}
    onSaved={handleTagSaved}
  />
{/if}

<!-- Batch Tag Selector -->
{#if batchTagSelector}
  <TagSelector
    favoriteIds={batchTagSelector.favoriteIds}
    currentTagIds={batchTagSelector.currentTagIds}
    onClose={closeBatchTagSelector}
    onSaved={handleTagSaved}
  />
{/if}

<!-- Batch mode floating action bar -->
{#if isBatchMode && selectedFavIds.size > 0}
  <div class="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-3 rounded-xl bg-white dark:bg-gray-800 shadow-lg border border-gray-200 dark:border-gray-700">
    <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
      {t("favorites.tags.batchSelected", { count: selectedFavIds.size })}
    </span>
    <button
      onclick={openBatchTagSelector}
      class="px-3 py-1.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors"
    >
      {t("favorites.tags.batchTag")}
    </button>
    <button
      onclick={selectAllFavs}
      class="px-3 py-1.5 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
    >
      {t("favorites.tags.filterAll")}
    </button>
    <button
      onclick={clearSelection}
      class="px-3 py-1.5 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
    >
      {t("favorites.tags.batchDeselect")}
    </button>
    <button
      onclick={exitBatchMode}
      class="px-3 py-1.5 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
    >
      {t("favorites.tags.batchExit")}
    </button>
  </div>
{/if}
