<script lang="ts">
  import type { Repo, Release } from "../adapters/types";
  import { getAdapter } from "../adapters/index";
  import { t } from "../i18n/index";
  import LineChart from "../charts/LineChart.svelte";
  import ReleaseTimeline from "./ReleaseTimeline.svelte";
  import EmptyState from "./EmptyState.svelte";
  import ErrorState from "./ErrorState.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import { getStarHistory, type StarHistoryPoint } from "../starHistory";

  let { repo, releases = [] }: { repo: Repo; releases?: Release[] } = $props();

  let starHistory = $state<StarHistoryPoint[]>([]);
  let starHistoryLoading = $state(true);
  let starHistoryError = $state<string | null>(null);

  let isGitee = $derived(repo.source === "gitee");
  let isGitLab = $derived(repo.source === "gitlab");
  let hasStarHistory = $derived(!isGitee);

  $effect(() => {
    if (!hasStarHistory) {
      starHistoryLoading = false;
      return;
    }

    starHistoryLoading = true;
    starHistoryError = null;

    getStarHistory(repo.source, repo.owner.login, repo.name)
      .then((data) => {
        starHistory = data;
        starHistoryLoading = false;
      })
      .catch((e) => {
        starHistoryError = String(e);
        starHistoryLoading = false;
      });
  });

  function formatNumber(value: number): string {
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
    return `${value}`;
  }
</script>

<div class="p-4 space-y-5">
  {#if !hasStarHistory}
    <div class="rounded-xl border border-gray-200 dark:border-gray-800 p-6 text-center">
      <p class="text-sm text-gray-500">{t("trends.notSupported")}</p>
    </div>
  {:else}
    <!-- Star History -->
    <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
      <h3 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">{t("trends.starHistory")}</h3>
      {#if starHistoryLoading}
        <LoadingSkeleton count={1} />
      {:else if starHistoryError}
        <ErrorState message={starHistoryError} />
      {:else if starHistory.length === 0}
        <EmptyState message={t("trends.noStars")} />
      {:else}
        <div class="h-48">
          <LineChart
            labels={starHistory.map(p => p.date)}
            values={starHistory.map(p => p.count)}
          />
        </div>
      {/if}
    </div>
  {/if}

  <!-- Release Timeline -->
  <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4">
    <h3 class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">{t("trends.releaseTimeline")}</h3>
    {#if releases.length === 0}
      <EmptyState message={t("releases.noReleases")} />
    {:else}
      <ReleaseTimeline {releases} />
    {/if}
  </div>

  <!-- Health Info -->
  <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
    <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-3">
      <div class="text-lg font-bold text-gray-900 dark:text-gray-100">{formatNumber(repo.stars)}</div>
      <div class="text-xs text-gray-500">{t("detail.stars")}</div>
    </div>
    <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-3">
      <div class="text-lg font-bold text-gray-900 dark:text-gray-100">{formatNumber(repo.forks)}</div>
      <div class="text-xs text-gray-500">{t("detail.forks")}</div>
    </div>
    <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-3">
      <div class="text-lg font-bold text-gray-900 dark:text-gray-100">{repo.open_issues}</div>
      <div class="text-xs text-gray-500">{t("detail.issues")}</div>
    </div>
    <div class="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-3">
      <div class="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{repo.license?.spdx_id || "—"}</div>
      <div class="text-xs text-gray-500">{t("detail.updated")}</div>
    </div>
  </div>
</div>
