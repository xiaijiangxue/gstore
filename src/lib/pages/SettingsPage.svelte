<script lang="ts">
  import { getSetting, setSetting } from "../stores/settings";

  let token = $state("");
  let downloadDir = $state("");
  let loading = $state(true);
  let saved = $state(false);
  let saveTimeout: ReturnType<typeof setTimeout> | null = null;

  $effect(() => {
    loading = true;
    Promise.all([
      getSetting("token").then((v) => { if (v) token = v; }),
      getSetting("downloadDir").then((v) => { if (v) downloadDir = v; }),
    ]).then(() => {
      loading = false;
    });
  });

  async function saveToken() {
    await setSetting("token", token);
    showSaved();
  }

  async function saveDownloadDir() {
    await setSetting("downloadDir", downloadDir);
    showSaved();
  }

  async function browseFolder() {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({ directory: true, multiple: false });
      if (selected) {
        downloadDir = selected;
        await saveDownloadDir();
      }
    } catch {
      // Fallback: manual input
    }
  }

  function showSaved() {
    saved = true;
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => { saved = false; }, 2000);
  }
</script>

<div class="p-6 h-full overflow-y-auto">
  <h2 class="text-lg font-semibold mb-6 text-gray-900 dark:text-gray-100">Settings</h2>

  {#if loading}
    <div class="space-y-4">
      {#each Array(2) as _}
        <div class="animate-pulse h-20 bg-gray-800/30 rounded-lg"></div>
      {/each}
    </div>
  {:else}
    <div class="space-y-6 max-w-md">
      <div>
        <label for="token-input" class="block text-sm font-medium text-gray-500 dark:text-gray-400 mb-1.5">GitHub Token (optional)</label>
        <input
          id="token-input"
          type="password"
          placeholder="github_pat_..."
          bind:value={token}
          onblur={saveToken}
          class="w-full px-3 py-2 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
        />
        <p class="text-xs text-gray-500 mt-1">
          Without a token, API rate limit is 60 requests/hour.
          {#if token}
            <span class="text-green-400">Token configured</span>
          {/if}
        </p>
      </div>

      <div>
        <label for="download-dir-input" class="block text-sm font-medium text-gray-500 dark:text-gray-400 mb-1.5">Download Directory</label>
        <div class="flex gap-2">
          <input
            id="download-dir-input"
            type="text"
            placeholder="~/Downloads"
            bind:value={downloadDir}
            onblur={saveDownloadDir}
            class="flex-1 px-3 py-2 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
          <button
            onclick={browseFolder}
            class="px-3 py-2 bg-gray-200 dark:bg-gray-700 rounded text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
          >
            Browse
          </button>
        </div>
      </div>

      {#if saved}
        <p class="text-green-400 text-sm transition-opacity">Saved</p>
      {/if}
    </div>
  {/if}
</div>
