<script lang="ts">
  import { getAllTags, createTag, updateTag, deleteTag, mergeTag } from "../db/tags";
  import type { TagWithCount } from "../db/tags";
  import { t } from "../i18n/index";

  const PRESET_COLORS = [
    "#3B82F6", "#EF4444", "#10B981", "#F59E0B",
    "#8B5CF6", "#EC4899", "#06B6D4", "#F97316",
  ];

  let { show = false, onClose }: { show: boolean; onClose: () => void } = $props();

  let tags = $state<TagWithCount[]>([]);
  let loading = $state(true);
  let error = $state("");

  let newName = $state("");
  let newColor = $state(PRESET_COLORS[0]);
  let creating = $state(false);

  let editingId = $state<number | null>(null);
  let editName = $state("");
  let editColor = $state("");

  let mergeSourceId = $state<number | null>(null);
  let mergeTargetId = $state<number | null>(null);
  let showMergePicker = $state(false);

  let deleteConfirmId = $state<number | null>(null);

  async function loadTags() {
    loading = true;
    error = "";
    try {
      tags = await getAllTags();
    } catch (err: any) {
      error = err.message || "Failed to load tags";
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    if (show) {
      loadTags();
      resetState();
    }
  });

  function resetState() {
    newName = "";
    newColor = PRESET_COLORS[0];
    editingId = null;
    mergeSourceId = null;
    showMergePicker = false;
    deleteConfirmId = null;
  }

  async function handleCreate() {
    if (!newName.trim()) return;
    creating = true;
    try {
      await createTag(newName.trim(), newColor);
      (window as any).showToast?.(t("favorites.tags.created"), "success");
      newName = "";
      newColor = PRESET_COLORS[0];
      await loadTags();
    } catch (err: any) {
      (window as any).showToast?.(err.message, "error");
    } finally {
      creating = false;
    }
  }

  function startEdit(tag: TagWithCount) {
    editingId = tag.id;
    editName = tag.name;
    editColor = tag.color;
  }

  function cancelEdit() {
    editingId = null;
  }

  async function handleSaveEdit(tagId: number) {
    if (!editName.trim()) return;
    try {
      await updateTag(tagId, { name: editName.trim(), color: editColor });
      (window as any).showToast?.(t("favorites.tags.saved"), "success");
      editingId = null;
      await loadTags();
    } catch (err: any) {
      (window as any).showToast?.(err.message, "error");
    }
  }

  async function handleDelete(tagId: number) {
    try {
      await deleteTag(tagId);
      (window as any).showToast?.(t("favorites.tags.deleted"), "success");
      deleteConfirmId = null;
      await loadTags();
    } catch (err: any) {
      (window as any).showToast?.(err.message, "error");
    }
  }

  function openMerge(tagId: number) {
    mergeSourceId = tagId;
    mergeTargetId = null;
    showMergePicker = true;
  }

  async function handleMerge() {
    if (mergeSourceId == null || mergeTargetId == null) return;
    try {
      await mergeTag(mergeSourceId, mergeTargetId);
      (window as any).showToast?.(t("favorites.tags.merged"), "success");
      showMergePicker = false;
      mergeSourceId = null;
      mergeTargetId = null;
      await loadTags();
    } catch (err: any) {
      (window as any).showToast?.(err.message, "error");
    }
  }

  function colorStyle(color: string) {
    return `background-color: ${color}33; color: color-mix(in srgb, ${color}, #000 40%);`;
  }

  function close() {
    onClose();
  }

  function handleBackdropClick(e: MouseEvent) {
    if (e.target === e.currentTarget) {
      close();
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
{#if show}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center"
    onclick={handleBackdropClick}
    role="dialog"
    aria-modal="true"
    aria-label={t("favorites.tags.manageTitle")}
  >
    <div class="fixed inset-0 bg-black/50 dark:bg-black/60"></div>

    <div
      class="relative bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-lg mx-4 max-h-[85vh] flex flex-col"
    >
      <!-- Header -->
      <div class="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700 shrink-0">
        <h3 class="text-lg font-semibold text-gray-900 dark:text-gray-100">
          {t("favorites.tags.manageTitle")}
        </h3>
        <button
          onclick={close}
          class="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          aria-label={t("common.dismiss")}
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Body -->
      <div class="flex-1 overflow-y-auto p-4 min-h-0">
        {#if loading}
          <div class="flex items-center justify-center py-10 text-gray-400 dark:text-gray-500">
            <svg class="animate-spin -ml-1 mr-2 h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span class="text-sm">...</span>
          </div>
        {:else if error}
          <div class="text-center py-10">
            <p class="text-sm text-red-500 dark:text-red-400">{error}</p>
            <button
              onclick={loadTags}
              class="mt-3 px-4 py-2 rounded-lg text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
            >
              {t("common.retry")}
            </button>
          </div>
        {:else}
          <!-- Create new tag section -->
          <div class="mb-6 p-4 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700">
            <h4 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
              {t("favorites.tags.newTag")}
            </h4>
            <div class="flex items-center gap-3 mb-3">
              <input
                type="text"
                bind:value={newName}
                placeholder={t("favorites.tags.tagName")}
                class="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                onkeydown={(e) => e.key === "Enter" && handleCreate()}
              />
              <button
                onclick={handleCreate}
                disabled={creating || !newName.trim()}
                class="px-4 py-2 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {#if creating}
                  <svg class="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                {:else}
                  {t("favorites.tags.newTag")}
                {/if}
              </button>
            </div>
            <!-- Color picker -->
            <div class="flex items-center gap-2 flex-wrap">
              {#each PRESET_COLORS as color}
                <button
                  onclick={() => newColor = color}
                  class="w-7 h-7 rounded-full border-2 transition-all {newColor === color ? 'border-gray-900 dark:border-white scale-110' : 'border-transparent hover:scale-105'}"
                  style="background-color: {color};"
                  aria-label="Select color {color}"
                ></button>
              {/each}
            </div>
          </div>

          <!-- Tag list -->
          {#if tags.length === 0}
            <div class="text-center py-10">
              <p class="text-sm text-gray-400 dark:text-gray-500">{t("favorites.tags.noTags")}</p>
            </div>
          {:else}
            <div class="space-y-2">
              {#each tags as tag (tag.id)}
                <div class="flex items-center gap-3 p-3 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                  {#if editingId === tag.id}
                    <!-- Edit mode -->
                    <input
                      type="text"
                      bind:value={editName}
                      class="flex-1 px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      onkeydown={(e) => e.key === "Enter" && handleSaveEdit(tag.id)}
                    />
                    <div class="flex items-center gap-1.5">
                      {#each PRESET_COLORS as color}
                        <button
                          onclick={() => editColor = color}
                          class="w-5 h-5 rounded-full border-2 transition-all {editColor === color ? 'border-gray-900 dark:border-white' : 'border-transparent'}"
                          style="background-color: {color};"
                          aria-label="Select color {color}"
                        ></button>
                      {/each}
                    </div>
                    <button
                      onclick={() => handleSaveEdit(tag.id)}
                      class="p-1.5 rounded-lg text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 transition-colors"
                      aria-label="Save"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </button>
                    <button
                      onclick={cancelEdit}
                      class="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                      aria-label="Cancel"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  {:else}
                    <!-- View mode -->
                    <span
                      class="px-2.5 py-0.5 rounded text-sm font-medium leading-5"
                      style={colorStyle(tag.color)}
                    >
                      {tag.name}
                    </span>
                    <span class="text-xs text-gray-400 dark:text-gray-500">
                      {t("favorites.tags.nProjects", { count: tag.count })}
                    </span>
                    <div class="ml-auto flex items-center gap-1">
                      <button
                        onclick={() => startEdit(tag)}
                        class="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
                        aria-label={t("favorites.tags.edit")}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button
                        onclick={() => openMerge(tag.id)}
                        class="p-1.5 rounded-lg text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/30 transition-colors"
                        aria-label={t("favorites.tags.merge")}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                        </svg>
                      </button>
                      <button
                        onclick={() => deleteConfirmId = tag.id}
                        class="p-1.5 rounded-lg text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                        aria-label={t("favorites.tags.delete")}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  {/if}
                </div>

                <!-- Delete confirmation -->
                {#if deleteConfirmId === tag.id}
                  <div class="ml-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
                    <p class="text-sm text-red-700 dark:text-red-300 mb-3">
                      {t("favorites.tags.confirmDelete", { name: tag.name })}
                    </p>
                    <div class="flex items-center gap-2">
                      <button
                        onclick={() => handleDelete(tag.id)}
                        class="px-3 py-1.5 rounded-lg text-sm font-medium text-white bg-red-600 hover:bg-red-700 transition-colors"
                      >
                        {t("favorites.tags.delete")}
                      </button>
                      <button
                        onclick={() => deleteConfirmId = null}
                        class="px-3 py-1.5 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                      >
                        {t("common.dismiss")}
                      </button>
                    </div>
                  </div>
                {/if}
              {/each}
            </div>
          {/if}
        {/if}
      </div>
    </div>
  </div>
{/if}

<!-- Merge picker modal -->
{#if showMergePicker && mergeSourceId != null}
  <div
    class="fixed inset-0 z-[60] flex items-center justify-center"
    onclick={(e) => { if (e.target === e.currentTarget) { showMergePicker = false; mergeSourceId = null; } }}
    role="dialog"
    aria-modal="true"
  >
    <div class="fixed inset-0 bg-black/50 dark:bg-black/60"></div>
    <div class="relative bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-sm mx-4 p-6">
      <h4 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
        {t("favorites.tags.confirmMergeTitle")}
      </h4>
      <p class="text-sm text-gray-600 dark:text-gray-400 mb-4">
        {t("favorites.tags.confirmMerge", { source: tags.find((t) => t.id === mergeSourceId)?.name || "", target: tags.find((t) => t.id === mergeTargetId)?.name || "..." })}
      </p>
      <div class="mb-4">
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          {t("favorites.tags.mergeTo")}
        </label>
        <div class="space-y-2 max-h-48 overflow-y-auto">
          {#each tags.filter((t) => t.id !== mergeSourceId) as tag (tag.id)}
            <button
              onclick={() => mergeTargetId = tag.id}
              class="w-full flex items-center gap-3 px-3 py-2 rounded-lg border transition-colors {mergeTargetId === tag.id ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30' : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'}"
            >
              <span
                class="px-2 py-0.5 rounded text-sm font-medium"
                style={colorStyle(tag.color)}
              >
                {tag.name}
              </span>
              <span class="text-xs text-gray-400 dark:text-gray-500 ml-auto">
                {t("favorites.tags.nProjects", { count: tag.count })}
              </span>
            </button>
          {/each}
        </div>
      </div>
      <div class="flex items-center justify-end gap-2">
        <button
          onclick={() => { showMergePicker = false; mergeSourceId = null; }}
          class="px-4 py-2 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        >
          {t("common.dismiss")}
        </button>
        <button
          onclick={handleMerge}
          disabled={mergeTargetId == null}
          class="px-4 py-2 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {t("favorites.tags.merge")}
        </button>
      </div>
    </div>
  </div>
{/if}
