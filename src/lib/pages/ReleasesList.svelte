<script lang="ts">
  import type { GitHubRelease } from "../github/types";
  import type { DownloadState } from "../stores/downloads";
  import { downloadAsset } from "../downloads";
  import { getDownloads, subscribe } from "../stores/downloads";
  import { getPlatform, type Platform } from "../platform";
  import { findAssetForPlatform } from "../releases";
  import DownloadProgress from "./DownloadProgress.svelte";
  import MarkdownIt from "markdown-it";
  import { t, getLocale, localeStore } from "../i18n/index";
let __locale = $localeStore;

  const md = new MarkdownIt({ html: false, linkify: true, breaks: true });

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

  // Hover popup state
  let hoveredReleaseId = $state<number | null>(null);
  let popupAbove = $state(true);

  // Full body overlay state
  let detailRelease = $state<GitHubRelease | null>(null);

  function onReleaseHover(releaseId: number, el: HTMLElement) {
    hoveredReleaseId = releaseId;
    const rect = el.getBoundingClientRect();
    popupAbove = rect.top > 320;
  }

  function onReleaseLeave() {
    hoveredReleaseId = null;
  }

  function openDetail(release: GitHubRelease) {
    hoveredReleaseId = null;
    detailRelease = release;
  }

  function closeDetail() {
    detailRelease = null;
  }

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
    if (p === "macos") return t("releases.platformMacos");
    if (p === "windows") return t("releases.platformWindows");
    return t("releases.platformLinux");
  }

  function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} ${t("releases.bytes")}`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${t("releases.kb")}`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} ${t("releases.mb")}`;
  }

  function formatDate(date: string): string {
    return new Date(date).toLocaleDateString(getLocale(), {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function renderBody(body: string): string {
    return md.render(body);
  }
let _localeTrigger = $localeStore;
</script>

<div class="p-4 space-y-3">
  {#if releases.length === 0}
    <p class="text-sm text-gray-500 dark:text-gray-500 text-center py-8">{t("releases.noReleases")}</p>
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
            {:else if state?.status === "cancelled"}
              <div class="flex items-center gap-2 px-3 py-2 rounded bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-yellow-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
                <span class="text-xs text-yellow-600 dark:text-yellow-400">{matchingAsset.name} — {t("releases.cancelled")}</span>
              </div>
            {:else if state?.status === "completed"}
              <div class="flex items-center gap-2 px-3 py-2 rounded bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                <span class="text-xs text-green-600 dark:text-green-400 font-medium">{matchingAsset.name} — {t("releases.downloaded")}</span>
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
                  {t("releases.retry")}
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
                {t("releases.downloadFor", { platform: platformLabel(platform!) })}
              </button>
            {/if}
          </div>
        {:else if platform === null && release.assets.length > 0}
          <div class="mt-2">
            <div class="h-9 rounded bg-gray-200 dark:bg-gray-700 animate-pulse"></div>
          </div>
        {/if}

        {#if release.body}
          <div
            class="release-body relative mt-1"
            onmouseenter={(e) => onReleaseHover(release.id, e.currentTarget as HTMLElement)}
            onmouseleave={onReleaseLeave}
          >
            <div class="release-body-truncate text-xs text-gray-500 dark:text-gray-400">
              {release.body}
            </div>

            {#if hoveredReleaseId === release.id}
              <div
                class="release-body-popup"
                class:popup-above={popupAbove}
                class:popup-below={!popupAbove}
                onclick={(e) => e.stopPropagation()}
              >
                <div class="release-body-popup-scroll">
                  {@html renderBody(release.body)}
                </div>
                <div class="release-body-popup-footer">
                  <button
                    onclick={(e) => { e.stopPropagation(); openDetail(release); }}
                    class="release-body-popup-detail-btn"
                  >
                    {t("releases.fullReleaseNotes")}
                  </button>
                </div>
              </div>
            {/if}
          </div>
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
                    {t("releases.retry")}
                  </button>
                {:else if downloadStates.get(asset.browser_download_url)?.status === "completed"}
                  <span class="text-xs text-green-500">{t("releases.downloaded")}</span>
                {:else}
                  <button
                    class="px-2 py-1 bg-blue-600 hover:bg-blue-500 rounded text-white transition-colors text-xs cursor-pointer"
                    onclick={() => downloadAsset(asset.browser_download_url, asset.name, release.tag_name, repoId, repoFullName)}
                  >
                    {t("releases.download")}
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

<!-- Full release body overlay -->
{#if detailRelease}
  <div
    class="release-overlay-backdrop"
    onclick={closeDetail}
    onkeydown={(e) => e.key === "Escape" && closeDetail()}
    tabindex="0"
  >
    <div
      class="release-overlay-panel"
      onclick={(e) => e.stopPropagation()}
    >
      <div class="release-overlay-header">
        <span class="release-overlay-title">{t("releases.releaseNotesTitle", { tag: detailRelease.tag_name })}</span>
        <button onclick={closeDetail} class="release-overlay-close">
          <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div class="release-overlay-body markdown-body">
        {@html renderBody(detailRelease.body!)}
      </div>
    </div>
  </div>
{/if}

<style>
  /* --- Truncated body --- */
  .release-body-truncate {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    position: relative;
    line-height: 1.5;
  }

  .release-body-truncate::after {
    content: "";
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 1.2em;
    background: linear-gradient(to bottom, transparent, var(--truncate-fade, white));
    pointer-events: none;
  }

  :global(.dark) .release-body-truncate::after {
    --truncate-fade: #030712;
  }

  /* --- Hover popup --- */
  .release-body-popup {
    position: absolute;
    z-index: 50;
    min-width: 320px;
    max-width: 520px;
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.6;
    background: var(--popup-bg, white);
    color: var(--popup-text, #111827);
    box-shadow: 0 10px 25px rgba(0,0,0,0.15), 0 4px 10px rgba(0,0,0,0.08);
    border: 1px solid var(--popup-border, #e5e7eb);
    overflow: hidden;
  }

  :global(.dark) .release-body-popup {
    --popup-bg: #1f2937;
    --popup-text: #e5e7eb;
    --popup-border: #4b5563;
  }

  .release-body-popup.popup-above {
    bottom: 100%;
    left: 0;
    margin-bottom: 8px;
  }

  .release-body-popup.popup-below {
    top: 100%;
    left: 0;
    margin-top: 8px;
  }

  .release-body-popup-scroll {
    max-height: 260px;
    overflow-y: auto;
    padding: 12px 14px 8px;
  }

  .release-body-popup-scroll::-webkit-scrollbar {
    width: 4px;
  }
  .release-body-popup-scroll::-webkit-scrollbar-track {
    background: transparent;
  }
  .release-body-popup-scroll::-webkit-scrollbar-thumb {
    background: var(--popup-scrollbar, #d1d5db);
    border-radius: 2px;
  }
  :global(.dark) .release-body-popup-scroll::-webkit-scrollbar-thumb {
    --popup-scrollbar: #4b5563;
  }

  .release-body-popup-footer {
    border-top: 1px solid var(--popup-border, #e5e7eb);
    padding: 6px 10px;
    display: flex;
    justify-content: center;
  }

  .release-body-popup-detail-btn {
    font-size: 11px;
    padding: 4px 12px;
    border-radius: 4px;
    color: var(--popup-link, #2563eb);
    background: transparent;
    border: none;
    cursor: pointer;
    transition: background 0.15s;
  }

  :global(.dark) .release-body-popup-detail-btn {
    --popup-link: #60a5fa;
  }

  .release-body-popup-detail-btn:hover {
    background: var(--popup-btn-hover, #f3f4f6);
  }

  :global(.dark) .release-body-popup-detail-btn:hover {
    --popup-btn-hover: #374151;
  }

  /* --- Markdown content in popup --- */
  .release-body-popup-scroll :global(h1),
  .release-body-popup-scroll :global(h2),
  .release-body-popup-scroll :global(h3),
  .release-body-popup-scroll :global(h4) {
    font-size: inherit;
    font-weight: 600;
    margin: 8px 0 4px;
    color: var(--popup-text, #111827);
  }
  .release-body-popup-scroll :global(h1) { font-size: 14px; }
  .release-body-popup-scroll :global(h2) { font-size: 13px; }
  .release-body-popup-scroll :global(p) { margin: 4px 0; }
  .release-body-popup-scroll :global(ul),
  .release-body-popup-scroll :global(ol) { padding-left: 16px; margin: 4px 0; }
  .release-body-popup-scroll :global(li) { margin: 2px 0; }
  .release-body-popup-scroll :global(code) {
    background: var(--popup-code-bg, #f3f4f6);
    padding: 1px 4px;
    border-radius: 3px;
    font-size: 11px;
    color: var(--popup-text, #111827);
  }
  :global(.dark) .release-body-popup-scroll :global(code) {
    --popup-code-bg: #374151;
  }
  .release-body-popup-scroll :global(pre) {
    background: var(--popup-pre-bg, #f9fafb);
    padding: 8px;
    border-radius: 4px;
    overflow-x: auto;
    margin: 6px 0;
    border: 1px solid var(--popup-border, #e5e7eb);
  }
  :global(.dark) .release-body-popup-scroll :global(pre) {
    --popup-pre-bg: #111827;
  }
  .release-body-popup-scroll :global(pre code) { background: none; padding: 0; }
  .release-body-popup-scroll :global(a) { color: var(--popup-link, #2563eb); text-decoration: none; }
  :global(.dark) .release-body-popup-scroll :global(a) { --popup-link: #60a5fa; }
  .release-body-popup-scroll :global(a:hover) { text-decoration: underline; }
  .release-body-popup-scroll :global(blockquote) {
    border-left: 2px solid var(--popup-border, #e5e7eb);
    padding-left: 8px;
    margin: 4px 0;
    color: var(--popup-muted, #6b7280);
  }
  :global(.dark) .release-body-popup-scroll :global(blockquote) {
    --popup-muted: #9ca3af;
  }
  .release-body-popup-scroll :global(hr) {
    border: none;
    border-top: 1px solid var(--popup-border, #e5e7eb);
    margin: 8px 0;
  }
  .release-body-popup-scroll :global(img) { max-width: 100%; border-radius: 4px; }
  .release-body-popup-scroll :global(strong) { color: var(--popup-text, #111827); }

  /* --- Full overlay --- */
  .release-overlay-backdrop {
    position: fixed;
    inset: 0;
    z-index: 100;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
  }

  .release-overlay-panel {
    width: 100%;
    max-width: 720px;
    max-height: 80vh;
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    background: var(--overlay-bg, white);
    color: var(--overlay-text, #111827);
    box-shadow: 0 20px 60px rgba(0,0,0,0.3);
    overflow: hidden;
  }

  :global(.dark) .release-overlay-panel {
    --overlay-bg: #1f2937;
    --overlay-text: #e5e7eb;
  }

  .release-overlay-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 20px;
    border-bottom: 1px solid var(--overlay-border, #e5e7eb);
    flex-shrink: 0;
  }

  :global(.dark) .release-overlay-header {
    --overlay-border: #374151;
  }

  .release-overlay-title {
    font-size: 14px;
    font-weight: 600;
  }

  .release-overlay-close {
    padding: 4px;
    border-radius: 6px;
    border: none;
    background: transparent;
    color: var(--overlay-muted, #6b7280);
    cursor: pointer;
    transition: background 0.15s;
  }

  :global(.dark) .release-overlay-close {
    --overlay-muted: #9ca3af;
  }

  .release-overlay-close:hover {
    background: var(--overlay-close-hover, #f3f4f6);
  }

  :global(.dark) .release-overlay-close:hover {
    --overlay-close-hover: #374151;
  }

  .release-overlay-body {
    flex: 1;
    overflow-y: auto;
    padding: 20px;
    font-size: 13px;
    line-height: 1.7;
  }

  .release-overlay-body::-webkit-scrollbar {
    width: 5px;
  }
  .release-overlay-body::-webkit-scrollbar-track {
    background: transparent;
  }
  .release-overlay-body::-webkit-scrollbar-thumb {
    background: var(--overlay-scrollbar, #d1d5db);
    border-radius: 3px;
  }
  :global(.dark) .release-overlay-body::-webkit-scrollbar-thumb {
    --overlay-scrollbar: #4b5563;
  }

  /* Markdown in overlay */
  .release-overlay-body :global(h1) { font-size: 18px; font-weight: 700; margin: 16px 0 8px; padding-bottom: 4px; border-bottom: 1px solid var(--overlay-border, #e5e7eb); }
  .release-overlay-body :global(h2) { font-size: 16px; font-weight: 600; margin: 14px 0 6px; }
  .release-overlay-body :global(h3) { font-size: 14px; font-weight: 600; margin: 12px 0 4px; }
  .release-overlay-body :global(p) { margin: 6px 0; }
  .release-overlay-body :global(ul),
  .release-overlay-body :global(ol) { padding-left: 20px; margin: 6px 0; }
  .release-overlay-body :global(li) { margin: 3px 0; }
  .release-overlay-body :global(code) {
    background: var(--overlay-code-bg, #f3f4f6);
    padding: 2px 5px;
    border-radius: 4px;
    font-size: 12px;
  }
  :global(.dark) .release-overlay-body :global(code) {
    --overlay-code-bg: #374151;
  }
  .release-overlay-body :global(pre) {
    background: var(--overlay-pre-bg, #f9fafb);
    padding: 12px;
    border-radius: 6px;
    overflow-x: auto;
    margin: 8px 0;
    border: 1px solid var(--overlay-border, #e5e7eb);
  }
  :global(.dark) .release-overlay-body :global(pre) {
    --overlay-pre-bg: #111827;
  }
  .release-overlay-body :global(pre code) { background: none; padding: 0; }
  .release-overlay-body :global(a) { color: var(--overlay-link, #2563eb); text-decoration: none; }
  :global(.dark) .release-overlay-body :global(a) { --overlay-link: #60a5fa; }
  .release-overlay-body :global(a:hover) { text-decoration: underline; }
  .release-overlay-body :global(blockquote) {
    border-left: 3px solid var(--overlay-border, #e5e7eb);
    padding-left: 12px;
    margin: 6px 0;
    color: var(--overlay-muted, #6b7280);
  }
  :global(.dark) .release-overlay-body :global(blockquote) {
    --overlay-muted: #9ca3af;
  }
  .release-overlay-body :global(hr) {
    border: none;
    border-top: 1px solid var(--overlay-border, #e5e7eb);
    margin: 12px 0;
  }
  .release-overlay-body :global(img) { max-width: 100%; border-radius: 6px; margin: 8px 0; }
  .release-overlay-body :global(strong) { font-weight: 600; }
  .release-overlay-body :global(table) {
    border-collapse: collapse;
    width: 100%;
    margin: 8px 0;
  }
  .release-overlay-body :global(th),
  .release-overlay-body :global(td) {
    border: 1px solid var(--overlay-border, #e5e7eb);
    padding: 6px 10px;
    text-align: left;
  }
  .release-overlay-body :global(th) {
    background: var(--overlay-table-header, #f9fafb);
    font-weight: 600;
  }
  :global(.dark) .release-overlay-body :global(th) {
    --overlay-table-header: #374151;
  }
</style>
