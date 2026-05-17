<script lang="ts">
  import { getAllTags, createTag, setTagsForFavorite, batchSetTagsForFavorite } from "../db/tags";
  import type { TagWithCount } from "../db/tags";
  import { t } from "../i18n/index";

  let {
    favoriteIds,
    currentTagIds = [],
    onClose,
    onSaved,
  }: {
    favoriteIds: number[];
    currentTagIds?: number[];
    onClose: () => void;
    onSaved: () => void;
  } = $props();

  let tags = $state<TagWithCount[]>([]);
  let loading = $state(true);
  let searchText = $state("");
  let selectedIds = $state<Set<number>>(new Set(currentTagIds));
  let saving = $state(false);

  // Sync selectedIds when currentTagIds changes (e.g. opening for a different favorite)
  $effect(() => {
    selectedIds = new Set(currentTagIds);
  });

  async function loadTags() {
    loading = true;
    try {
      tags = await getAllTags();
    } catch {
      tags = [];
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    loadTags();
  });

  let filteredTags = $derived.by(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return tags;
    return tags.filter((tag) => tag.name.toLowerCase().includes(q));
  });

  let searchHasExactMatch = $derived.by(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return true;
    return filteredTags.some((tag) => tag.name.toLowerCase() === q);
  });

  function toggleTag(tagId: number) {
    const next = new Set(selectedIds);
    if (next.has(tagId)) {
      next.delete(tagId);
    } else {
      next.add(tagId);
    }
    selectedIds = next;
  }

  async function handleCreateAndSelect() {
    try {
      const newTag = await createTag(searchText.trim());
      tags = [...tags, { ...newTag, count: 0 }];
      selectedIds = new Set([...selectedIds, newTag.id]);
      searchText = "";
    } catch (err: any) {
      (window as any).showToast?.(err.message, "error");
    }
  }

  function hasChanges(): boolean {
    const current = new Set(currentTagIds);
    if (selectedIds.size !== current.size) return true;
    for (const id of selectedIds) {
      if (!current.has(id)) return true;
    }
    return false;
  }

  async function handleSave() {
    if (!hasChanges()) {
      onSaved();
      return;
    }

    saving = true;
    const tagIds = Array.from(selectedIds);
    try {
      if (favoriteIds.length <= 1) {
        await setTagsForFavorite(favoriteIds[0], tagIds);
      } else {
        await batchSetTagsForFavorite(favoriteIds, tagIds);
      }
      onSaved();
    } catch (err: any) {
      (window as any).showToast?.(err.message, "error");
    } finally {
      saving = false;
    }
  }

  function handleBackdropClick(e: MouseEvent) {
    if (e.target === e.currentTarget) {
      onClose();
    }
  }

  function colorStyle(color: string) {
    return `background-color: ${color}33; color: color-mix(in srgb, ${color}, #000 40%)`;
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="fixed inset-0 z-50 flex items-center justify-center"
  onclick={handleBackdropClick}
  role="dialog"
  aria-modal="true"
  aria-label={t("favorites.tags.manageTitle")}
>
  <div class="fixed inset-0 bg-black/50 dark:bg-black/60"></div>

  <div
    class="relative bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-md mx-4 max-h-[80vh] flex flex-col"
  >
    <!-- Header with search -->
    <div class="flex items-center gap-3 p-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
      <div class="relative flex-1">
        <svg
          class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500 pointer-events-none"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="2"
        >
          <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          bind:value={searchText}
          placeholder={t("favorites.tags.searchTags")}
          class="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
        />
      </div>
      <button
        onclick={onClose}
        class="shrink-0 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        aria-label={t("common.dismiss")}
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- Body: tag list -->
    <div class="flex-1 overflow-y-auto p-4 min-h-0">
      {#if loading}
        <div class="flex items-center justify-center py-10 text-gray-400 dark:text-gray-500">
          <svg class="animate-spin -ml-1 mr-2 h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span class="text-sm">...</span>
        </div>
      {:else if tags.length === 0}
        <!-- No tags exist at all -->
        <div class="text-center py-10">
          <p class="text-sm text-gray-400 dark:text-gray-500">{t("favorites.tags.noTags")}</p>
        </div>
        {#if searchText.trim()}
          <div class="mt-4 flex justify-center">
            <button
              onclick={handleCreateAndSelect}
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-blue-600 dark:text-blue-400 border border-dashed border-blue-300 dark:border-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              {t("favorites.tags.createAndAdd", { name: searchText.trim() })}
            </button>
          </div>
        {/if}
      {:else if filteredTags.length === 0}
        <!-- Search yielded no matches -->
        <div class="text-center py-10">
          <p class="text-sm text-gray-400 dark:text-gray-500">{t("favorites.tags.noMatch")}</p>
        </div>
        <div class="mt-4 flex justify-center">
          <button
            onclick={handleCreateAndSelect}
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-blue-600 dark:text-blue-400 border border-dashed border-blue-300 dark:border-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            {t("favorites.tags.createAndAdd", { name: searchText.trim() })}
          </button>
        </div>
      {:else}
        <!-- Tag checkboxes -->
        <div class="space-y-0.5">
          {#each filteredTags as tag (tag.id)}
            <label
              class="flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors group"
            >
              <input
                type="checkbox"
                checked={selectedIds.has(tag.id)}
                onchange={() => toggleTag(tag.id)}
                class="shrink-0 w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 focus:ring-offset-0 dark:focus:ring-offset-gray-900"
              />
              <span
                class="px-2.5 py-0.5 rounded text-sm font-medium leading-5"
                style={colorStyle(tag.color)}
              >
                {tag.name}
              </span>
              <span class="ml-auto text-xs text-gray-400 dark:text-gray-500 shrink-0">
                {t("favorites.tags.nProjects", { count: tag.count })}
              </span>
            </label>
          {/each}
        </div>

        <!-- Create new tag when search text doesn't match any existing tag -->
        {#if searchText.trim() && !searchHasExactMatch}
          <div class="mt-4 flex justify-center">
            <button
              onclick={handleCreateAndSelect}
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-blue-600 dark:text-blue-400 border border-dashed border-blue-300 dark:border-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              {t("favorites.tags.createAndAdd", { name: searchText.trim() })}
            </button>
          </div>
        {/if}
      {/if}
    </div>

    <!-- Footer with action buttons -->
    <div class="flex items-center justify-end gap-3 p-4 border-t border-gray-200 dark:border-gray-700 shrink-0">
      <button
        onclick={onClose}
        class="px-4 py-2 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
      >
        {t("common.dismiss")}
      </button>
      <button
        onclick={handleSave}
        disabled={saving || !hasChanges()}
        class="px-5 py-2 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {#if saving}
          <span class="flex items-center gap-1.5">
            <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span>{t("favorites.tags.saved")}</span>
          </span>
        {:else}
          Save
        {/if}
      </button>
    </div>
  </div>
</div>
