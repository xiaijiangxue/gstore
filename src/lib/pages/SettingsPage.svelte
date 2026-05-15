<script lang="ts">
  let token = $state("");
  let downloadDir = $state("");
  let saved = $state(false);
</script>

<div class="p-4 h-full overflow-y-auto">
  <h2 class="text-lg font-semibold mb-6">Settings</h2>

  <div class="space-y-6 max-w-md">
    <div>
      <label for="token-input" class="block text-sm font-medium text-gray-400 mb-1.5">GitHub Token (optional)</label>
      <input
        id="token-input"
        type="password"
        placeholder="ghp_..."
        bind:value={token}
        class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500"
      />
      <p class="text-xs text-gray-500 mt-1">Improves API rate limit from 60 to 5000 requests/hour</p>
    </div>

    <div>
      <label for="download-dir-input" class="block text-sm font-medium text-gray-400 mb-1.5">Download Directory</label>
      <div class="flex gap-2">
        <input
          id="download-dir-input"
          type="text"
          placeholder="~/Downloads"
          bind:value={downloadDir}
          class="flex-1 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500"
        />
        <button class="px-3 py-2 bg-gray-700 rounded hover:bg-gray-600 text-sm">
          Browse
        </button>
      </div>
    </div>

    {#if saved}
      <p class="text-green-400 text-sm">Settings saved</p>
    {/if}
  </div>
</div>
