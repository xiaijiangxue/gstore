<script lang="ts">
  import { t } from "../i18n/index";
  import PieChart from "../charts/PieChart.svelte";
  import BarChart from "../charts/BarChart.svelte";
  import EmptyState from "./EmptyState.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import ErrorState from "./ErrorState.svelte";
  import {
    getStats,
    getLanguageDistribution,
    getSourceDistribution,
    getRecentActivity,
    getWeeklyActivity,
    type DashboardStats,
    type LanguageDist,
    type SourceDist,
    type ActivityEvent,
    type WeeklyActivity,
  } from "../db/analytics";

  let { refreshKey = 0 }: { refreshKey?: number } = $props();

  let stats = $state<DashboardStats | null>(null);
  let langDist = $state<LanguageDist[]>([]);
  let sourceDist = $state<SourceDist[]>([]);
  let recentEvents = $state<ActivityEvent[]>([]);
  let weeklyActivity = $state<WeeklyActivity[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);

  const PIE_COLORS_LIGHT = ["#3B82F6", "#10B981", "#F59E0B", "#8B5CF6", "#EF4444", "#EC4899", "#14B8A6", "#F97316"];
  const PIE_COLORS_DARK = ["#60A5FA", "#34D399", "#FBBF24", "#A78BFA", "#F87171", "#F472B6", "#2DD4BF", "#FB923C"];

  let pieColors = $derived.by(() => {
    const isDark = document.documentElement.classList.contains("dark");
    return isDark ? PIE_COLORS_DARK : PIE_COLORS_LIGHT;
  });

  let isEmpty = $derived(
    stats !== null && stats.totalFavorites === 0 && stats.totalDownloads === 0 && stats.totalViewHistory === 0
  );

  async function loadAll() {
    loading = true;
    error = null;
    try {
      const [s, ld, sd, re, wa] = await Promise.all([
        getStats(),
        getLanguageDistribution(),
        getSourceDistribution(),
        getRecentActivity(20),
        getWeeklyActivity(4),
      ]);
      stats = s;
      langDist = ld;
      sourceDist = sd;
      recentEvents = re;
      weeklyActivity = wa;
    } catch (e) {
      error = String(e);
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    refreshKey;
    loadAll();
  });

  function timeAgo(dateStr: string): string {
    const now = Date.now();
    const d = new Date(dateStr).getTime();
    const diff = now - d;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return t("updates.justNow");
    if (mins < 60) return t("updates.minutesAgo", { m: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t("updates.hoursAgo", { h: hours });
    const days = Math.floor(hours / 24);
    if (days < 30) return t("updates.daysAgo", { d: days });
    return t("updates.monthsAgo", { mo: Math.floor(days / 30) });
  }

  function eventIcon(type: string): string {
    switch (type) {
      case "favorite": return "M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z";
      case "download": return "M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z";
      case "view": return "M15 12a3 3 0 11-6 0 3 3 0 016 0z";
      default: return "";
    }
  }
</script>

<div class="h-full flex flex-col overflow-y-auto">
  {#if loading}
    <div class="p-6 space-y-4">
      <div class="h-8 w-40 bg-gray-200 dark:bg-gray-800 rounded animate-pulse"></div>
      <div class="grid grid-cols-2 gap-3">
        {#each [1, 2, 3, 4] as _}
          <div class="h-20 bg-gray-200 dark:bg-gray-800 rounded-xl animate-pulse"></div>
        {/each}
      </div>
      <div class="h-48 bg-gray-200 dark:bg-gray-800 rounded-xl animate-pulse"></div>
      <div class="h-48 bg-gray-200 dark:bg-gray-800 rounded-xl animate-pulse"></div>
      <div class="h-32 bg-gray-200 dark:bg-gray-800 rounded-xl animate-pulse"></div>
    </div>
  {:else if error}
    <ErrorState message={error} onRetry={loadAll} />
  {:else if isEmpty}
    <EmptyState message={t("dashboard.empty")} />
  {:else}
    <div class="p-4 lg:p-6 space-y-5">
      <div class="flex items-center justify-between">
        <h1 class="text-lg font-semibold text-gray-900 dark:text-gray-100">{t("dashboard.title")}</h1>
        <button
          onclick={loadAll}
          class="px-3 py-1.5 text-xs rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
        >
          {t("dashboard.refresh")}
        </button>
      </div>

      {#if stats}
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
            <div class="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.totalFavorites}</div>
            <div class="text-xs text-gray-500 mt-1">{t("dashboard.statFavorites")}</div>
          </div>
          <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
            <div class="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.totalDownloads}</div>
            <div class="text-xs text-gray-500 mt-1">{t("dashboard.statDownloads")}</div>
          </div>
          <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
            <div class="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.unreadUpdates}</div>
            <div class="text-xs text-gray-500 mt-1">{t("dashboard.statUpdates")}</div>
          </div>
          <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
            <div class="text-2xl font-bold text-gray-900 dark:text-gray-100">{stats.totalViewHistory}</div>
            <div class="text-xs text-gray-500 mt-1">{t("dashboard.statHistory")}</div>
          </div>
        </div>
      {/if}

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {#if langDist.length > 0}
          <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
            <h2 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">{t("dashboard.languageDist")}</h2>
            <div class="h-48">
              <PieChart
                labels={langDist.map(d => d.language)}
                values={langDist.map(d => d.count)}
                colors={pieColors}
              />
            </div>
          </div>
        {/if}
        {#if sourceDist.length > 0}
          <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
            <h2 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">{t("dashboard.sourceDist")}</h2>
            <div class="h-48">
              <PieChart
                labels={sourceDist.map(d => d.source === "github" ? "GitHub" : d.source === "gitlab" ? "GitLab" : d.source === "gitee" ? "Gitee" : d.source)}
                values={sourceDist.map(d => d.count)}
                colors={pieColors}
              />
            </div>
          </div>
        {/if}
      </div>

      {#if weeklyActivity.length > 0}
        <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
          <h2 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">{t("dashboard.weeklyActivity")}</h2>
          <div class="h-40">
            <BarChart
              labels={weeklyActivity.map(w => w.week)}
              values={weeklyActivity.map(w => w.count)}
            />
          </div>
        </div>
      {/if}

      {#if recentEvents.length > 0}
        <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
          <h2 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">{t("dashboard.recentActivity")}</h2>
          <div class="space-y-1.5">
            {#each recentEvents as event}
              <div class="flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                <svg class="w-4 h-4 flex-shrink-0 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d={eventIcon(event.type)} />
                </svg>
                <span class="text-xs text-gray-700 dark:text-gray-300 flex-1 truncate">
                  {event.type === "favorite" ? t("dashboard.eventFav") : event.type === "download" ? t("dashboard.eventDownload") : t("dashboard.eventView")}
                  <span class="font-medium ml-1">{event.projectName}</span>
                </span>
                <span class="text-xs text-gray-400 flex-shrink-0">{timeAgo(event.time)}</span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>
