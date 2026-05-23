<script lang="ts">
  import { onMount } from "svelte";
  import type { InboxEntry } from "../db/release_inbox";
  import { getInboxEntries, markAsRead, markAllAsRead, isEntryRead } from "../db/release_inbox";
  import { downloadAsset } from "../downloads";
  import { getPlatform, type Platform } from "../platform";
  import { findAssetForPlatform } from "../releases";
  import { getAdapter } from "../adapters/index";
  import { t, getLocale } from "../i18n/index";
  import EmptyState from "./EmptyState.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import MarkdownIt from "markdown-it";
  import { refreshInbox } from "../updateInbox";
  import { subscribe as subscribeFavorites, loadFavorites } from "../stores/favorites";
  import { computeDigest, fetchStarDelta, type DigestData, type WeeklyRelease } from "../stores/digest";
  import { setSelectedDetailRepo } from "../stores/navigation";

  const md = new MarkdownIt({ html: false, linkify: true, breaks: true });

  let { onReadChange, refreshKey = 0 }: { onReadChange?: (n: number) => void; refreshKey?: number } = $props();

  let entries = $state<InboxEntry[]>([]);
  let readMap = $state<Record<string, boolean>>({});
  let expanded = $state<Set<number>>(new Set());
  let loading = $state(true);
  let refreshing = $state(false);
  let loadingMore = $state(false);
  let page = $state(1);
  let hasMore = $state(true);
  let platformFilter = $state<"all" | Platform>("all");
  let filtering = $state(false);
  let currentPlatform = $state<Platform>("macos");
  let viewMode = $state<"list" | "timeline" | "digest">("list");
  let digestData = $state<DigestData | null>(null);
  let digestLoading = $state(false);
  let starDeltas = $state<Record<number, number>>({});
  let starDeltasLoading = $state(false);

  onMount(() => {
    getPlatform().then((p) => { currentPlatform = p; });
    loadFromCache();
    refreshFromApi();
    return subscribeFavorites(removeUnfavorited);
  });

  $effect(() => {
    if (refreshKey > 0) {
      loadFromCache();
      refreshFromApi();
    }
  });

  async function removeUnfavorited() {
    const favs = await loadFavorites();
    const favIds = new Set(favs.map((f) => f.repo_id));
    const kept = entries.filter((e) => favIds.has(e.repo_id));
    if (kept.length < entries.length) {
      entries = kept;
      readMap = Object.fromEntries(Object.entries(readMap).filter(([k]) =>
        kept.some((e) => key(e) === k)
      ));
      onReadChange?.(entries.filter((e) => !readMap[key(e)]).length);
    }
  }

  async function loadFromCache() {
    loading = true;
    page = 1;
    try {
      await loadPage(1);
    } catch {
      entries = [];
      readMap = {};
    } finally {
      loading = false;
    }
  }

  async function refreshFromApi() {
    refreshing = true;
    try {
      await refreshInbox();
      await loadPage(1);
      onReadChange?.(entries.filter((e) => !readMap[key(e)]).length);
    } catch {
      // API refresh failed, cache data is already shown
    } finally {
      refreshing = false;
    }
  }

  async function loadPage(p: number, append: boolean = false) {
    const items = await getInboxEntries(p);
    if (append) {
      entries = [...entries, ...items];
    } else {
      entries = items;
    }
    hasMore = items.length === 50;
    const map: Record<string, boolean> = {};
    for (const item of items) {
      map[key(item)] = await isEntryRead(item.repo_id, item.tag_name);
    }
    if (append) {
      readMap = { ...readMap, ...map };
    } else {
      readMap = map;
    }
  }

  // Auto-load all pages when switching to timeline view
  let loadingPages = $state(false);
  let digestFetched = $state(false);
  $effect(() => {
    // Watch viewMode — when it changes to "timeline", load remaining pages
    if (viewMode === "timeline" && hasMore && !loadingPages) {
      loadingPages = true;
      loadAllTimelinePages().finally(() => { loadingPages = false; });
    }
  });

  // When switching to digest view, compute digest once
  $effect(() => {
    if (viewMode === "digest" && !digestFetched) {
      digestLoading = true;
      computeDigest()
        .then((data) => {
          digestData = data;
          digestFetched = true;
          // Then fetch star deltas
          if (data.weeklyReleases.length > 0) {
            starDeltasLoading = true;
            const deltas: Record<number, number> = {};
            const promises = data.weeklyReleases.map((r) => {
              const [owner, repo] = r.repoFullName.split("/");
              return fetchStarDelta(r.repoId, owner, repo, r.source)
                .then((delta) => { if (delta !== null) deltas[r.repoId] = delta; })
                .catch(() => {});
            });
            Promise.all(promises).then(() => {
              starDeltas = deltas;
              starDeltasLoading = false;
            });
          }
        })
        .finally(() => { digestLoading = false; });
    }
  });

  async function loadAllTimelinePages() {
    let currentPage = page + 1;
    let more = true;
    while (more && currentPage <= 4) { // MAX_ROWS=200 / PAGE_SIZE=50 = 4
      const items = await getInboxEntries(currentPage);
      if (items.length > 0) {
        entries = [...entries, ...items];
        const map: Record<string, boolean> = { ...readMap };
        for (const item of items) {
          map[key(item)] = await isEntryRead(item.repo_id, item.tag_name);
        }
        readMap = map;
        page = currentPage;
        currentPage++;
      }
      more = items.length === 50;
    }
    hasMore = false;
  }

  // Weekly grouping for timeline view
  const groupedByWeek = $derived.by(() => {
    const groups: { weekLabel: string; entries: InboxEntry[] }[] = [];
    const weekMap = new Map<string, InboxEntry[]>();
    const weekStartMap = new Map<string, Date>();

    function getWeekStart(dateStr: string): Date {
      const d = new Date(dateStr);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
      const monday = new Date(d);
      monday.setDate(diff);
      monday.setHours(0, 0, 0, 0);
      return monday;
    }

    function formatDate(d: Date): string {
      const locale = getLocale();
      const fmt = new Intl.DateTimeFormat(locale === "zh-CN" ? "zh-CN" : "en-US", { month: "short", day: "numeric" });
      return fmt.format(d);
    }

    for (const entry of filtered) {
      const monday = getWeekStart(entry.published_at);
      const sunday = new Date(monday);
      sunday.setDate(sunday.getDate() + 6);
      const label = `${formatDate(monday)} — ${formatDate(sunday)}`;
      const existing = weekMap.get(label);
      if (existing) {
        existing.push(entry);
      } else {
        weekMap.set(label, [entry]);
        weekStartMap.set(label, monday);
      }
    }

    const sortedLabels = [...weekMap.keys()].sort((a, b) => {
      return (weekStartMap.get(b)?.getTime() ?? 0) - (weekStartMap.get(a)?.getTime() ?? 0);
    });

    for (const label of sortedLabels) {
      groups.push({ weekLabel: label, entries: weekMap.get(label)! });
    }
    return groups;
  });

  function sourceBadge(source: string): string {
    if (source === "github") return "GitHub";
    if (source === "gitlab") return "GitLab";
    if (source === "gitee") return "Gitee";
    return source;
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    loadingMore = true;
    const nextPage = page + 1;
    await loadPage(nextPage, true);
    page = nextPage;
    loadingMore = false;
  }

  function key(r: { repo_id: number; tag_name: string }) {
    return `${r.repo_id}:${r.tag_name}`;
  }

  function isRead(entry: InboxEntry): boolean {
    return readMap[key(entry)] ?? false;
  }

  function toggleExpand(id: number) {
    const next = new Set(expanded);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    expanded = next;
  }

  function renderMd(text: string): string {
    return md.render(text);
  }

  async function handleMarkRead(entry: InboxEntry) {
    if (isRead(entry)) return;
    await markAsRead(entry.repo_id, entry.tag_name);
    readMap[key(entry)] = true;
    readMap = { ...readMap };
    onReadChange?.(entries.filter((e) => !readMap[key(e)]).length);
  }

  async function handleMarkAllRead() {
    await markAllAsRead();
    const map: Record<string, boolean> = {};
    for (const e of entries) {
      map[key(e)] = true;
    }
    readMap = map;
    onReadChange?.(0);
  }

  async function handleDownload(entry: InboxEntry) {
    try {
      const [owner, repo] = entry.repo_full_name.split("/");
      const source = entry.source || "github";
      const releases = await getAdapter(source as any).getReleases(owner, repo);
      if (releases.length === 0) {
        (window as any).showToast?.(t("updates.noReleases"), "info");
        return;
      }
      const release = releases.find((r) => r.tag_name === entry.tag_name) || releases[0];
      const asset = findAssetForPlatform(release.assets, currentPlatform);
      if (!asset) {
        (window as any).showToast?.(t("updates.noAsset"), "info");
        return;
      }
      await downloadAsset(
        asset.browser_download_url,
        asset.name,
        release.tag_name,
        entry.repo_id,
        entry.repo_full_name
      );
      (window as any).showToast?.(t("updates.downloadStarted"), "success");
    } catch (err) {
      console.error("Download failed:", err);
      (window as any).showToast?.(t("updates.downloadFailed"), "error");
    }
  }

  const filtered = $derived(
    platformFilter === "all"
      ? entries
      : entries.filter((e) => e.source === platformFilter)
  );

  const filteredWeeklyReleases = $derived(
    platformFilter === "all"
      ? (digestData?.weeklyReleases ?? [])
      : (digestData?.weeklyReleases ?? []).filter((r) => r.source === platformFilter)
  );

  const filteredQuietRepos = $derived(
    platformFilter === "all"
      ? (digestData?.quietRepos ?? [])
      : (digestData?.quietRepos ?? []).filter((r) => r.source === platformFilter)
  );

  function timeAgo(dateStr: string): string {
    const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (seconds < 60) return t("updates.justNow");
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return t("updates.minutesAgo", { m: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t("updates.hoursAgo", { h: hours });
    const days = Math.floor(hours / 24);
    if (days < 30) return t("updates.daysAgo", { d: days });
    const months = Math.floor(days / 30);
    return t("updates.monthsAgo", { mo: months });
  }

  const filters: { id: typeof platformFilter; label: string }[] = [
    { id: "all", label: t("updates.filterAll") },
    { id: "macos", label: "macOS" },
    { id: "windows", label: "Windows" },
    { id: "linux", label: "Linux" },
  ];
</script>

<div class="p-4 h-full flex flex-col overflow-y-auto">
  <div class="flex items-center justify-between mb-4">
    <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">{t("updates.title")}</h2>
    <div class="flex gap-2 items-center">
      {#if entries.length > 0}
        <button
          onclick={refreshFromApi}
          disabled={refreshing}
          class="text-xs px-2.5 py-1 rounded bg-gray-100 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
        >
          {refreshing ? "..." : t("updates.refresh")}
        </button>
        <button
          onclick={handleMarkAllRead}
          class="text-xs px-2.5 py-1 rounded bg-gray-100 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
        >
          {t("updates.markAllRead")}
        </button>
      {/if}
    </div>
  </div>

  <div class="flex gap-1.5 mb-4">
    {#each ["list", "timeline", "digest"] as mode}
      <button
        onclick={() => { viewMode = mode as "list" | "timeline" | "digest"; }}
        class="px-2.5 py-1 text-xs rounded-full transition-colors {viewMode === mode ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'}"
      >
        {mode === "list" ? t("updates.viewList") : mode === "timeline" ? t("updates.viewTimeline") : t("updates.viewDigest")}
      </button>
    {/each}
  </div>

  <div class="flex gap-1.5 mb-4">
    {#each filters as f}
      <button
        onclick={() => { platformFilter = f.id; }}
        class="px-2.5 py-1 text-xs rounded-full transition-colors {platformFilter === f.id ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'}"
      >
        {f.label}
      </button>
    {/each}
  </div>

  {#if loading}
    <LoadingSkeleton count={5} />
  {:else if refreshing && entries.length === 0}
    <div class="flex-1 flex items-center justify-center">
      <div class="text-center">
        <div class="animate-spin w-8 h-8 border-2 border-gray-300 border-t-blue-500 rounded-full mx-auto mb-3"></div>
        <p class="text-sm text-gray-400">Checking for updates...</p>
      </div>
    </div>
  {:else if filtered.length === 0}
    <EmptyState message={t("updates.empty")} />
  {:else}
    {#if viewMode === "list"}
    <div class="space-y-2">
      {#each filtered as entry}
        <div
          class="flex items-start gap-3 p-3 rounded-lg transition-colors cursor-pointer {isRead(entry) ? 'bg-white dark:bg-gray-900/50' : 'bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/30'}"
          onclick={() => handleMarkRead(entry)}
        >
          <div class="flex-shrink-0 mt-0.5">
            {#if isRead(entry)}
              <div class="w-3 h-3 rounded-full bg-gray-300 dark:bg-gray-600"></div>
            {:else}
              <div class="w-3 h-3 rounded-full bg-blue-500"></div>
            {/if}
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-baseline gap-2">
              <span class="font-medium text-sm text-gray-900 dark:text-gray-100 {isRead(entry) ? '' : 'font-semibold'}">
                {entry.repo_full_name}
              </span>
              <span class="text-xs text-gray-500 dark:text-gray-400">{entry.tag_name}</span>
              <span class="text-xs text-gray-400 dark:text-gray-500 ml-auto">{timeAgo(entry.published_at)}</span>
            </div>
            {#if entry.body}
              <div
                onclick={(e) => { e.stopPropagation(); toggleExpand(entry.id); }}
                class="{expanded.has(entry.id) ? '' : 'line-clamp-2'} prose prose-xs dark:prose-invert max-w-none mt-1 cursor-pointer text-xs text-gray-500 dark:text-gray-400"
              >
                {@html expanded.has(entry.id) ? renderMd(entry.body) : renderMd(entry.body.slice(0, 200))}
              </div>
              {#if entry.body.length > 200}
                <button
                  onclick={(e) => { e.stopPropagation(); toggleExpand(entry.id); }}
                  class="text-xs text-blue-500 hover:text-blue-400 mt-0.5"
                >
                  {expanded.has(entry.id) ? "Show less" : "Show more"}
                </button>
              {/if}
            {/if}
          </div>
          <button
            onclick={(e) => { e.stopPropagation(); handleDownload(entry); }}
            class="flex-shrink-0 px-2.5 py-1 text-xs rounded bg-gray-100 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            aria-label={t("updates.download")}
          >
            {t("updates.download")}
          </button>
        </div>
      {/each}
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
    </div>
  {/if}

  {#if viewMode === "timeline"}
    {#if loadingPages}
      <div class="flex-1 flex items-center justify-center">
        <div class="text-center">
          <div class="animate-spin w-8 h-8 border-2 border-gray-300 border-t-blue-500 rounded-full mx-auto mb-3"></div>
          <p class="text-sm text-gray-400">{t("updates.loadingTimeline")}</p>
        </div>
      </div>
    {:else}
      {#each groupedByWeek as week (week.weekLabel)}
        <div class="sticky top-0 bg-white dark:bg-gray-950 z-10 py-2 border-b border-gray-200 dark:border-gray-800 mb-2">
          <span class="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{week.weekLabel}</span>
        </div>
        {#each week.entries as entry}
          <div
            class="flex items-start gap-2 p-2 rounded-lg transition-colors cursor-pointer mb-1 {isRead(entry) ? '' : 'bg-blue-50 dark:bg-blue-900/5 border border-blue-100 dark:border-blue-900/20'}"
            onclick={() => handleMarkRead(entry)}
          >
            <div class="flex-shrink-0 mt-1">
              {#if isRead(entry)}
                <div class="w-2 h-2 rounded-full bg-gray-300 dark:bg-gray-600"></div>
              {:else}
                <div class="w-2 h-2 rounded-full bg-blue-500"></div>
              {/if}
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-baseline gap-1.5 flex-wrap">
                <span class="font-medium text-xs text-gray-900 dark:text-gray-100">{entry.repo_full_name}</span>
                <span class="text-[11px] text-gray-500 dark:text-gray-400">{entry.tag_name}</span>
                <span class="text-[10px] px-1 rounded bg-gray-100 dark:bg-gray-800 text-gray-500">{sourceBadge(entry.source)}</span>
                <span class="text-[11px] text-gray-400 ml-auto">{timeAgo(entry.published_at)}</span>
              </div>
              {#if entry.body}
                <div
                  onclick={(e) => { e.stopPropagation(); toggleExpand(entry.id); }}
                  class="{expanded.has(entry.id) ? '' : 'line-clamp-1'} prose prose-xs dark:prose-invert max-w-none mt-0.5 cursor-pointer text-[11px] text-gray-500 dark:text-gray-400"
                >
                  {@html expanded.has(entry.id) ? renderMd(entry.body) : renderMd(entry.body.slice(0, 100))}
                </div>
                {#if entry.body.length > 100}
                  <button
                    onclick={(e) => { e.stopPropagation(); toggleExpand(entry.id); }}
                    class="text-[10px] text-blue-500 hover:text-blue-400 mt-0.5"
                  >
                    {expanded.has(entry.id) ? "Show less" : "Show more"}
                  </button>
                {/if}
              {/if}
            </div>
            <button
              onclick={(e) => { e.stopPropagation(); handleDownload(entry); }}
              class="flex-shrink-0 px-2 py-0.5 text-[10px] rounded bg-gray-100 dark:bg-gray-700/50 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
              aria-label={t("updates.download")}
            >
              {t("updates.download")}
            </button>
          </div>
        {/each}
      {/each}
    {/if}
  {/if}

  {#if viewMode === "digest"}
    {#if digestLoading}
      <div class="flex-1 flex items-center justify-center">
        <div class="animate-spin w-8 h-8 border-2 border-gray-300 border-t-blue-500 rounded-full mx-auto mb-3"></div>
      </div>
    {:else if filteredWeeklyReleases.length === 0 && filteredQuietRepos.length === 0}
      <EmptyState message={t("updates.empty")} />
    {:else}
      {#if filteredWeeklyReleases.length > 0}
        <div class="mb-4">
          <h3 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t("dashboard.thisWeeksReleases")}</h3>
          <div class="space-y-1.5">
            {#each filteredWeeklyReleases as release}
              <div
                class="flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors cursor-pointer"
                onclick={() => {
                  const [o, r] = release.repoFullName.split("/");
                  setSelectedDetailRepo({
                    id: release.repoId, full_name: release.repoFullName, name: r || "",
                    owner: { login: o || "" }, description: "", language: null,
                    stars: 0, forks: 0, open_issues: 0,
                    html_url: "", source: release.source,
                    default_branch: "main", topics: [], license: null,
                    pushed_at: "", updated_at: "", created_at: "",
                  } as any);
                }}
              >
                <span class="text-sm font-medium text-gray-900 dark:text-gray-100">{release.repoFullName}</span>
                <span class="text-xs text-gray-500">{release.tagName}</span>
                <span class="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500">
                  {release.source === "github" ? "GitHub" : release.source === "gitlab" ? "GitLab" : release.source === "gitee" ? "Gitee" : release.source}
                </span>
                <span class="text-xs text-gray-400 ml-auto">{timeAgo(release.publishedAt)}</span>
                {#if starDeltas[release.repoId] !== undefined}
                  <span class="text-xs {starDeltas[release.repoId] >= 0 ? 'text-green-500' : 'text-red-500'}">
                    {starDeltas[release.repoId] >= 0 ? t("updates.starChange", { count: starDeltas[release.repoId] }) : t("updates.starChangeNegative", { count: -starDeltas[release.repoId] })}
                  </span>
                {:else if starDeltasLoading}
                  <span class="text-xs text-gray-300 animate-pulse">...</span>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {/if}
      {#if filteredQuietRepos.length > 0}
        <div class="mb-4">
          <h3 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">{t("dashboard.quietRepos")}</h3>
          <div class="space-y-1">
            {#each filteredQuietRepos as repo}
              <div class="flex items-center gap-2 px-2.5 py-1.5 text-sm text-gray-700 dark:text-gray-300">
                <span class="font-medium">{repo.repoFullName}</span>
                <span class="text-xs text-gray-400">{t("dashboard.noReleaseDays", { d: repo.daysSinceLastRelease })}</span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    {/if}
  {/if}
  {/if}
</div>
