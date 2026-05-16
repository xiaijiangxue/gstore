<script lang="ts">
  import { getDownloadHistory } from "../db/downloads";
  import type { DownloadRecord } from "../db/downloads";
  import EmptyState from "./EmptyState.svelte";
  import { t, getLocale } from "../i18n/index";

  let records = $state<DownloadRecord[]>([]);
  let loading = $state(true);

  $effect(() => {
    loading = true;
    getDownloadHistory()
      .then((r) => {
        records = r;
      })
      .catch(() => {
        records = [];
      })
      .finally(() => {
        loading = false;
      });
  });

  function formatDate(date: string): string {
    return new Date(date).toLocaleDateString(getLocale(), {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function formatSize(path: string): string {
    // No direct file size access from SQLite, show path info instead
    return path;
  }
</script>

<div class="p-4 h-full flex flex-col overflow-y-auto">
  <h2 class="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">{t("downloads.title")}</h2>

  {#if loading}
    <div class="space-y-2">
      {#each Array(3) as _}
        <div class="animate-pulse h-16 bg-gray-100 dark:bg-gray-800/30 rounded-lg"></div>
      {/each}
    </div>
  {:else if records.length === 0}
    <EmptyState message={t("downloads.empty")} />
  {:else}
    <div class="space-y-2">
      {#each records as record (record.id)}
        <div class="p-3 rounded-lg bg-white dark:bg-gray-800/30 border border-gray-200 dark:border-gray-800">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{record.repo_full_name}</p>
              <p class="text-xs text-gray-500 mt-0.5">{record.version} — {record.asset_name}</p>
              <p class="text-xs text-gray-400 mt-0.5 truncate">{record.file_path}</p>
              <p class="text-xs text-gray-500 mt-0.5">{formatDate(record.downloaded_at)}</p>
            </div>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>
