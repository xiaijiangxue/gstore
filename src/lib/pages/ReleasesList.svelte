<script lang="ts">
  import type { GitHubRelease } from "../github/types";
  import type { DownloadState } from "../stores/downloads";
  import { downloadAsset } from "../downloads";
  import { getDownloads, subscribe } from "../stores/downloads";
  import { getPlatform, type Platform } from "../platform";
  import { findAssetForPlatform } from "../releases";
  import DownloadProgress from "./DownloadProgress.svelte";

  let {
    releases,
    repoId,
    repoFullName,
  }: {
    releases: GitHubRelease[];
    repoId: number;
    repoFullName: string;
  } = $props();

  let platform = $state<Platform | null>(null);
  let downloadStates = $state<Map<string, DownloadState>>(new Map());

  $effect(() => {
    getPlatform().then((p) => (platform = p));
  });

  function retryDownload(assetUrl: string, assetName: string, version: string) {
    downloadAsset(assetUrl, assetName, version, repoId, repoFullName);
  }

  $effect(() => {
    const unsub = subscribe(() => {
      downloadStates = new Map(getDownloads());
    });
    return unsub;
  });

  function platformLabel(p: Platform): string {
    if (p === "macos") return " macOS";
    if (p === "windows") return "⊞ Windows";
    return "✦ Linux";
  }

  function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatDate(date: string): string {
    return new Date(date).toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }
</script>

<div class="p-4 space-y-3">
  {#if releases.length === 0}
    <p class="text-sm text-gray-500 dark:text-gray-500 text-center py-8">No releases found</p>
  {:else}
    {#each releases as release (release.id)}
      {@const matchingAsset = platform ? findAssetForPlatform(release.assets, platform) : null}
      <div class="p-3 rounded-lg bg-white dark:bg-gray-800/30 border border-gray-200 dark:border-gray-800 shadow-sm">
        <div class="flex items-center gap-2">
          <span class="text-sm font-medium text-gray-900 dark:text-gray-100">{release.tag_name}</span>
          {#if release.name && release.name !== release.tag_name}
            <span class="text-xs text-gray-500">— {release.name}</span>
          {/if}
          <span class="text-xs text-gray-500 dark:text-gray-600 ml-auto">{formatDate(release.published_at)}</span>
        </div>

        {#if matchingAsset}
          {@const state = downloadStates.get(matchingAsset.browser_download_url)}
          <div class="mt-2">
            {#if state?.status === "downloading"}
              <div class="flex items-center gap-2 px-3 py-2 rounded bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
                <DownloadProgress {state} />
              </div>
            {:else if state?.status === "completed"}
              <div class="flex items-center gap-2 px-3 py-2 rounded bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                <span class="text-xs text-green-600 dark:text-green-400 font-medium">{matchingAsset.name} — Downloaded</span>
              </div>
            {:else if state?.status === "error"}
              <div class="flex items-center gap-2 px-3 py-2 rounded bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-red-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span class="text-xs text-red-600 dark:text-red-400 flex-1 truncate">{state.errorMessage}</span>
                <button
                  onclick={() => retryDownload(matchingAsset.browser_download_url, matchingAsset.name, release.tag_name)}
                  class="px-2 py-1 bg-red-600 hover:bg-red-500 rounded text-white transition-colors text-xs cursor-pointer flex-shrink-0"
                >
                  Retry
                </button>
              </div>
            {:else}
              <button
                onclick={() => downloadAsset(matchingAsset.browser_download_url, matchingAsset.name, release.tag_name, repoId, repoFullName)}
                class="w-full flex items-center justify-center gap-2 px-3 py-2 rounded bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Download for {platformLabel(platform!)}
              </button>
            {/if}
          </div>
        {:else if platform === null && release.assets.length > 0}
          <div class="mt-2">
            <div class="h-9 rounded bg-gray-200 dark:bg-gray-700 animate-pulse"></div>
          </div>
        {/if}

        {#if release.body}
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-3">{release.body}</p>
        {/if}

        {#if release.assets.length > 0}
          <div class="mt-2 space-y-1">
            {#each release.assets as asset}
              <div class="flex items-center gap-2 text-xs">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 text-gray-500 dark:text-gray-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span class="text-gray-500 dark:text-gray-400 truncate flex-1">{asset.name}</span>
                <span class="text-gray-600 dark:text-gray-600">{formatSize(asset.size)}</span>
                {#if downloadStates.get(asset.browser_download_url)?.status === "downloading"}
                  <DownloadProgress state={downloadStates.get(asset.browser_download_url)!} />
                {:else if downloadStates.get(asset.browser_download_url)?.status === "error"}
                  <button
                    onclick={() => retryDownload(asset.browser_download_url, asset.name, release.tag_name)}
                    class="px-2 py-1 bg-red-600 hover:bg-red-500 rounded text-white transition-colors text-xs cursor-pointer"
                  >
                    Retry
                  </button>
                {:else if downloadStates.get(asset.browser_download_url)?.status === "completed"}
                  <span class="text-xs text-green-500">Downloaded</span>
                {:else}
                  <button
                    class="px-2 py-1 bg-blue-600 hover:bg-blue-500 rounded text-white transition-colors text-xs cursor-pointer"
                    onclick={() => downloadAsset(asset.browser_download_url, asset.name, release.tag_name, repoId, repoFullName)}
                  >
                    Download
                  </button>
                {/if}
              </div>
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  {/if}
</div>
