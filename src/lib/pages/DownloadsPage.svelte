<script lang="ts">
  import EmptyState from "./EmptyState.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import DownloadProgress from "./DownloadProgress.svelte";
  import { t, getLocale } from "../i18n/index";
  import { cancelAssetDownload, downloadAsset, revealDownloadInFileManager } from "../downloads";
  import { clearDownloadHistory, removeDownloadRecord, removeDownloadRecordByAssetUrl } from "../db/downloads";
  import { getDownloads, subscribe, initDownloads, clearHistoryDownloads, removeHistoryDownload } from "../stores/downloads";
  import type { DownloadState } from "../stores/downloads";

  let loading = $state(true);
  let downloads = $state<Map<string, DownloadState>>(new Map());

  function refreshDownloads() {
    downloads = new Map(getDownloads());
  }

  function statusLabel(status: DownloadState["status"]): string {
    switch (status) {
      case "downloading":
        return t("downloads.active");
      case "completed":
        return t("downloads.completed");
      case "cancelled":
        return t("downloads.cancelled");
      case "failed":
        return t("downloads.failed");
      default:
        return t("downloads.failed");
    }
  }

  function formatDate(date: string): string {
    return new Date(date).toLocaleDateString(getLocale(), {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function sortByUpdatedAt(a: DownloadState, b: DownloadState): number {
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  }

  function terminalItems() {
    return Array.from(downloads.values())
      .filter((item) => item.status !== "downloading")
      .sort(sortByUpdatedAt);
  }

  function activeItems() {
    return Array.from(downloads.values())
      .filter((item) => item.status === "downloading")
      .sort(sortByUpdatedAt);
  }

  async function handleRetry(item: DownloadState) {
    await downloadAsset(
      item.assetUrl,
      item.assetName,
      item.version,
      item.repoId,
      item.repoFullName
    );
  }

  async function handleReveal(item: DownloadState) {
    if (!item.filePath) return;
    await revealDownloadInFileManager(item.filePath);
  }

  async function handleCancel(item: DownloadState) {
    await cancelAssetDownload(item.assetUrl);
  }

  async function handleRemove(item: DownloadState) {
    if (item.recordId != null) {
      await removeDownloadRecord(item.recordId);
    } else {
      await removeDownloadRecordByAssetUrl(item.assetUrl);
    }
    removeHistoryDownload(item.assetUrl);
    refreshDownloads();
  }

  async function handleClearAll() {
    await clearDownloadHistory();
    clearHistoryDownloads();
    refreshDownloads();
  }

  $effect(() => {
    void initDownloads().finally(() => {
      refreshDownloads();
      loading = false;
    });

    const unsub = subscribe(() => {
      refreshDownloads();
    });

    return unsub;
  });
</script>

<div class="p-4 h-full flex flex-col overflow-y-auto">
  <div class="flex items-center justify-between mb-4">
    <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100">{t("downloads.title")}</h2>
    {#if terminalItems().length > 0}
      <button
        onclick={handleClearAll}
        class="text-xs px-2.5 py-1 rounded bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors"
      >
        {t("downloads.clearAll")}
      </button>
    {/if}
  </div>

  {#if loading}
    <div class="space-y-2">
      {#each Array(3) as _}
        <div class="animate-pulse h-16 bg-gray-100 dark:bg-gray-800/30 rounded-lg"></div>
      {/each}
    </div>
  {:else if activeItems().length === 0 && terminalItems().length === 0}
    <EmptyState message={t("downloads.empty")} />
  {:else}
    <div class="space-y-5">
      {#if activeItems().length > 0}
        <section>
          <h3 class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">{t("downloads.active")}</h3>
          <div class="space-y-2">
            {#each activeItems() as item (item.assetUrl)}
              <div class="p-3 rounded-lg bg-white dark:bg-gray-800/30 border border-gray-200 dark:border-gray-800">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{item.repoFullName}</p>
                    <p class="text-xs text-gray-500 mt-0.5">{item.version} — {item.assetName}</p>
                    <p class="text-xs text-gray-500 mt-0.5">{statusLabel(item.status)} · {formatDate(item.updatedAt)}</p>
                  </div>
                  <button
                    onclick={() => handleCancel(item)}
                    class="px-2.5 py-1 rounded bg-gray-100 dark:bg-gray-700/60 text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                  >
                    {t("downloads.cancel")}
                  </button>
                </div>
                <div class="mt-3">
                  <DownloadProgress state={item} />
                </div>
              </div>
            {/each}
          </div>
        </section>
      {/if}

      {#if terminalItems().length > 0}
        <section>
          <h3 class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">{t("downloads.history")}</h3>
          <div class="space-y-2">
            {#each terminalItems() as item (item.assetUrl)}
              <div class="p-3 rounded-lg bg-white dark:bg-gray-800/30 border border-gray-200 dark:border-gray-800">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{item.repoFullName}</p>
                    <p class="text-xs text-gray-500 mt-0.5">{item.version} — {item.assetName}</p>
                    <p class="text-xs text-gray-500 mt-0.5">{statusLabel(item.status)} · {formatDate(item.updatedAt)}</p>
                    {#if item.filePath}
                      <p class="text-xs text-gray-400 mt-0.5 truncate">{item.filePath}</p>
                    {/if}
                    {#if item.errorMessage && item.status === "failed"}
                      <p class="text-xs text-red-500 mt-0.5 truncate">{item.errorMessage}</p>
                    {/if}
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    {#if item.status === "completed" && item.filePath}
                      <button
                        onclick={() => handleReveal(item)}
                        class="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs transition-colors"
                      >
                        {t("downloads.reveal")}
                      </button>
                    {:else if (item.status === "failed" || item.status === "cancelled") && !item.assetUrl.startsWith("legacy:")}
                      <button
                        onclick={() => handleRetry(item)}
                        class="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs transition-colors"
                      >
                        {t("downloads.retry")}
                      </button>
                    {/if}
                    <button
                      onclick={() => handleRemove(item)}
                      class="px-2.5 py-1 rounded bg-gray-100 dark:bg-gray-700/60 text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                    >
                      {t("common.dismiss")}
                    </button>
                  </div>
                </div>
              </div>
            {/each}
          </div>
        </section>
      {/if}
    </div>
  {/if}
</div>
