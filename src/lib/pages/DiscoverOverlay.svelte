<script lang="ts">
  import { onMount } from "svelte";
  import type { Repo } from "../adapters/types";
  import SearchResultCard from "./SearchResultCard.svelte";
  import { t } from "../i18n/index";
  import { getSetting, setSetting } from "../stores/settings";
  import type { DiscoverParams, DiscoverPreset } from "../discover/types";
  import { countDiscoverResults, fetchRandomPage } from "../discover/search";

  let {
    onClose,
    onRequestDetail,
  }: {
    onClose: () => void;
    onRequestDetail: (repo: Repo) => void;
  } = $props();

  let language = $state("");
  let starsMin = $state("1000");
  let starsMax = $state("");
  let updatedRecency = $state("any");
  let topicInput = $state("");
  let topics = $state<string[]>([]);
  let source = $state<"github">("github");

  let currentRepo = $state<Repo | null>(null);
  let totalCount = $state(0);
  let loadingReroll = $state(false);
  let errorMessage = $state("");
  let requestId = $state(0);
  let seenIds = $state<Set<number>>(new Set());
  let presets = $state<DiscoverPreset[]>([]);
  let showPresetPanel = $state(false);
  let presetEditName = $state("");
  let savingPreset = $state(false);
  let message = $state("");

  // Load last-used rules and presets on mount, then auto-discover
  onMount(async () => {
    await loadLastRules();
    loadPresets();
    performDiscover();
  });

  async function loadLastRules() {
    try {
      const saved = await getSetting("discover_last_rules");
      if (saved) {
        const parsed: DiscoverParams = JSON.parse(saved);
        if (parsed.language) language = parsed.language;
        if (parsed.starsMin != null) starsMin = String(parsed.starsMin);
        if (parsed.starsMax != null) starsMax = String(parsed.starsMax);
        if (parsed.updatedRecency) updatedRecency = parsed.updatedRecency;
        if (parsed.topics) topics = parsed.topics;
      }
    } catch {}
  }

  async function loadPresets() {
    try {
      const saved = await getSetting("discover_presets");
      if (saved) {
        presets = JSON.parse(saved);
      }
    } catch {}
  }

  async function saveLastRules() {
    try {
      await setSetting("discover_last_rules", JSON.stringify(getCurrentParams()));
    } catch {}
  }

  function getCurrentParams(): DiscoverParams {
    return {
      language: language || undefined,
      starsMin: starsMin ? parseInt(starsMin) || undefined : undefined,
      starsMax: starsMax ? parseInt(starsMax) || undefined : undefined,
      updatedRecency: updatedRecency as any,
      topics: topics.length > 0 ? topics : undefined,
      source,
    };
  }

  // Auto-discover once on mount after rules loaded (handled in the onMount above)
  let timer: ReturnType<typeof setTimeout> | null = null;
  function onFilterChange() {
    if (timer) clearTimeout(timer);
    currentRepo = null;
    seenIds = new Set();
    timer = setTimeout(() => performDiscover(), 200);
  }

  async function performDiscover() {
    const id = ++requestId;
    loadingReroll = true;
    errorMessage = "";
    currentRepo = null;

    try {
      const params = getCurrentParams();

      // Fetch count
      let count = 0;
      try {
        count = await countDiscoverResults(params);
      } catch {}
      if (id !== requestId) return;
      totalCount = count;

      if (count === 0) {
        errorMessage = t("discover.noResults");
        loadingReroll = false;
        return;
      }

      // Fetch random page
      const result = await fetchRandomPage(params, count);
      if (id !== requestId) return;

      if (result.items.length === 0) {
        errorMessage = t("discover.noResults");
        loadingReroll = false;
        return;
      }

      // Pick first unseen item
      let chosen: Repo | null = null;
      for (const item of result.items) {
        if (!seenIds.has(item.id)) {
          chosen = item;
          break;
        }
      }

      if (!chosen) {
        loadingReroll = false;
        await handleReroll();
        return;
      }

      seenIds.add(chosen.id);
      currentRepo = chosen;
      saveLastRules();
    } catch (e: any) {
      if (id !== requestId) return;
      if (e.isRateLimit) {
        errorMessage = t("discover.rateLimit");
      } else {
        errorMessage = t("discover.error");
      }
    } finally {
      if (id === requestId) loadingReroll = false;
    }
  }

  async function handleReroll() {
    if (loadingReroll || !totalCount) return;
    await performDiscover();
  }

  function handleTopicAdd() {
    const trimmed = topicInput.trim();
    if (trimmed && !topics.includes(trimmed)) {
      topics = [...topics, trimmed];
    }
    topicInput = "";
    performDiscover();
  }

  function handleTopicRemove(topic: string) {
    topics = topics.filter((t) => t !== topic);
    performDiscover();
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") onClose();
  }

  async function saveAsPreset() {
    if (!presetEditName.trim()) return;
    savingPreset = true;
    try {
      const preset: DiscoverPreset = {
        id: Date.now().toString(),
        name: presetEditName.trim(),
        params: getCurrentParams(),
      };
      const updated = [...presets, preset];
      await setSetting("discover_presets", JSON.stringify(updated));
      presets = updated;
      presetEditName = "";
      showPresetPanel = false;
      message = t("discover.saved");
      setTimeout(() => message = "", 2000);
    } catch {
      message = t("discover.error");
    } finally {
      savingPreset = false;
    }
  }

  async function applyPreset(preset: DiscoverPreset) {
    const p = preset.params;
    language = p.language || "";
    starsMin = p.starsMin != null ? String(p.starsMin) : "";
    starsMax = p.starsMax != null ? String(p.starsMax) : "";
    updatedRecency = p.updatedRecency || "any";
    topics = p.topics || [];
    showPresetPanel = false;
    performDiscover();
  }

  async function deletePreset(id: string) {
    try {
      const updated = presets.filter((p) => p.id !== id);
      await setSetting("discover_presets", JSON.stringify(updated));
      presets = updated;
      message = t("discover.deleted");
      setTimeout(() => message = "", 2000);
    } catch {}
  }

  function handleDetail() {
    if (currentRepo) onRequestDetail(currentRepo);
  }

  function isValidStars(): boolean {
    const min = starsMin ? parseInt(starsMin) : null;
    const max = starsMax ? parseInt(starsMax) : null;
    if (min != null && max != null && !isNaN(min) && !isNaN(max)) return min <= max;
    return true;
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<!-- Backdrop -->
<div class="absolute inset-0 z-20 bg-black/30" onclick={onClose} role="presentation"></div>

<!-- Panel -->
<div class="absolute inset-0 z-30 flex items-start justify-center pt-16 pb-8 overflow-y-auto pointer-events-none" role="dialog" aria-modal="true" aria-label={t("discover.title")}>
<div class="w-full max-w-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl overflow-hidden pointer-events-auto">

  <!-- Header -->
  <div class="flex items-center justify-between px-5 py-3 border-b border-gray-200 dark:border-gray-700">
    <h3 class="text-sm font-semibold text-gray-900 dark:text-gray-100">{t("discover.title")} <span class="text-xs font-normal text-gray-400">({totalCount > 0 ? (totalCount >= 1000 ? `${(totalCount/1000).toFixed(0)}k+` : totalCount) : "..."} matches)</span></h3>
    <div class="flex items-center gap-2">
      <button onclick={() => showPresetPanel = !showPresetPanel} class="text-xs px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">{t("discover.presets")}</button>
      <button onclick={onClose} class="p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label={t("common.dismiss")}>
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
      </button>
    </div>
  </div>

  <!-- Presets -->
  {#if showPresetPanel}
  <div class="px-5 py-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/30">
    {#if presets.length === 0}
      <p class="text-xs text-gray-400 mb-2">{t("discover.noPresets")}</p>
    {:else}
      <div class="space-y-1.5 mb-3">
        {#each presets as preset (preset.id)}
          <div class="flex items-center justify-between gap-2">
            <button onclick={() => applyPreset(preset)} class="text-xs px-2.5 py-1.5 rounded-md bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors flex-1 text-left truncate">{preset.name}</button>
            <button onclick={() => deletePreset(preset.id)} class="p-1.5 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors" aria-label={t("discover.deletePreset")}>
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
            </button>
          </div>
        {/each}
      </div>
    {/if}
    <div class="flex items-center gap-2">
      <input type="text" placeholder={t("discover.presetNamePlaceholder")} bind:value={presetEditName} onkeydown={(e) => e.key === "Enter" && saveAsPreset()} class="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:border-blue-500 transition-colors"/>
      <button onclick={saveAsPreset} disabled={savingPreset || !presetEditName.trim()} class="px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:bg-gray-300 dark:disabled:bg-gray-700 text-white rounded-md transition-colors disabled:cursor-not-allowed">{t("discover.savePreset")}</button>
    </div>
  </div>
  {/if}

  <!-- Filters -->
  <div class="px-5 py-3 space-y-3">
    <div class="flex items-center gap-2">
      <div class="flex-1">
        <label class="block text-xs text-gray-500 mb-1">{t("discover.filterLanguage")}</label>
        <input type="text" placeholder="e.g. Rust, Python" bind:value={language} oninput={() => onFilterChange()} class="w-full px-2.5 py-1.5 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:border-blue-500 transition-colors"/>
      </div>
      <div class="flex-1">
        <label class="block text-xs text-gray-500 mb-1">{t("discover.filterUpdated")}</label>
        <select bind:value={updatedRecency} onchange={() => onFilterChange()} class="w-full px-2.5 py-1.5 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 focus:outline-none focus:border-blue-500 transition-colors">
          <option value="any">Any</option>
          <option value="week">1 week</option>
          <option value="month">1 month</option>
          <option value="6months">6 months</option>
          <option value="year">1 year</option>
        </select>
      </div>
    </div>

    <div class="flex items-center gap-2">
      <div class="flex-1">
        <label class="block text-xs text-gray-500 mb-1">{t("discover.filterStars")}</label>
        <div class="flex items-center gap-1">
          <input type="number" placeholder={t("discover.starsPlaceholderMin")} bind:value={starsMin} oninput={() => onFilterChange()} min="0" class="w-full px-2.5 py-1.5 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:border-blue-500 transition-colors"/>
          <span class="text-gray-400 text-xs">~</span>
          <input type="number" placeholder={t("discover.starsPlaceholderMax")} bind:value={starsMax} oninput={() => onFilterChange()} min="0" class="w-full px-2.5 py-1.5 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:border-blue-500 transition-colors"/>
        </div>
        {#if !isValidStars()}<p class="text-xs text-red-500 mt-1">Min must be ≤ Max</p>{/if}
      </div>
      <div class="flex-1">
        <label class="block text-xs text-gray-500 mb-1">{t("discover.filterTopics")}</label>
        <div class="flex flex-wrap items-center gap-1">
          {#each topics as topic}
            <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">{topic}<button onclick={() => handleTopicRemove(topic)} class="text-blue-400 hover:text-blue-600 dark:hover:text-blue-200">&times;</button></span>
          {/each}
          <input type="text" placeholder={topics.length === 0 ? "cli, database..." : "+"} bind:value={topicInput} onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleTopicAdd(); } }} class="flex-1 min-w-[60px] px-2 py-1 text-xs bg-transparent border-none text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none"/>
        </div>
      </div>
    </div>

    <div class="flex justify-end">
      <span class="text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 px-2 py-0.5 rounded">GitHub</span>
    </div>
  </div>

  <!-- Result -->
  <div class="px-5 py-2 pb-4 min-h-[120px]">
    {#if errorMessage}
      <div class="text-center py-6">
        <p class="text-sm text-gray-500 dark:text-gray-400 mb-2">{errorMessage}</p>
        {#if errorMessage !== t("discover.error")}
          <button onclick={handleReroll} class="text-xs px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-500 transition-colors">{t("discover.retry")}</button>
        {:else}
          <button onclick={performDiscover} class="text-xs px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-500 transition-colors">{t("discover.retry")}</button>
        {/if}
      </div>
    {:else if loadingReroll}
      <div class="flex flex-col items-center justify-center py-8 gap-2">
        <svg class="w-6 h-6 animate-spin text-gray-400" viewBox="0 0 24 24" fill="none"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
        <span class="text-xs text-gray-400">{t("discover.loading")}</span>
      </div>
    {:else if currentRepo}
      <div>
        <SearchResultCard repo={currentRepo} isFavorite={false} onToggleFavorite={() => {}} onSelect={handleDetail} />
        <div class="flex items-center justify-center mt-3">
          <button onclick={handleReroll} disabled={loadingReroll} class="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:bg-gray-300 dark:disabled:bg-gray-700 text-white rounded-lg transition-colors disabled:cursor-not-allowed flex items-center gap-2">
            {#if loadingReroll}
              <svg class="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
            {/if}
            {t("discover.reroll")}
          </button>
        </div>
      </div>
    {/if}
  </div>

  {#if message}
    <div class="px-5 pb-3"><p class="text-xs text-green-600 dark:text-green-400">{message}</p></div>
  {/if}
</div>
</div>
