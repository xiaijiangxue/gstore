<script lang="ts">
  import type { GitHubRelease } from "../github/types";
  import { downloadAsset } from "../downloads";
  import { getDownloads, subscribe } from "../stores/downloads";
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

  let downloading = $state<Map<string, boolean>>(new Map());

  $effect(() => {
    const unsub = subscribe(() => {
      downloading = new Map();
      const states = getDownloads();
      for (const [url] of states) {
        if (states.get(url)?.status === "downloading") {
          downloading.set(url, true);
        }
      }
    });
    return unsub;
  });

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
    <p class="text-sm text-gray-500 text-center py-8">No releases found</p>
  {:else}
    {#each releases as release (release.id)}
      <div class="p-3 rounded-lg bg-gray-800/30 border border-gray-800">
        <div class="flex items-center gap-2">
          <span class="text-sm font-medium text-gray-100">{release.tag_name}</span>
          {#if release.name && release.name !== release.tag_name}
            <span class="text-xs text-gray-500">— {release.name}</span>
          {/if}
          <span class="text-xs text-gray-600 ml-auto">{formatDate(release.published_at)}</span>
        </div>

        {#if release.body}
          <p class="text-xs text-gray-400 mt-1 line-clamp-3">{release.body}</p>
        {/if}

        {#if release.assets.length > 0}
          <div class="mt-2 space-y-1">
            {#each release.assets as asset}
              <div class="flex items-center gap-2 text-xs">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 text-gray-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span class="text-gray-400 truncate flex-1">{asset.name}</span>
                <span class="text-gray-600">{formatSize(asset.size)}</span>
                {#if downloading.has(asset.browser_download_url)}
                  <DownloadProgress state={getDownloads().get(asset.browser_download_url)!} />
                {:else}
                  <button
                    class="px-2 py-1 bg-blue-600 hover:bg-blue-500 rounded text-white transition-colors text-xs"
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
