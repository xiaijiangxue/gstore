<script lang="ts">
  let query = $state("");
  let results = $state<any[]>([]);
  let loading = $state(false);

  async function handleSearch() {
    if (!query.trim()) return;
    loading = true;
    // Will be implemented in U3/U4
    loading = false;
  }
</script>

<div class="p-4 h-full flex flex-col">
  <div class="relative mb-4">
    <input
      type="text"
      placeholder="Search GitHub projects..."
      bind:value={query}
      onkeydown={(e) => e.key === "Enter" && handleSearch()}
      class="w-full px-4 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500"
    />
  </div>

  {#if loading}
    <div class="space-y-3">
      {#each Array(5) as _}
        <div class="animate-pulse bg-gray-800 rounded-lg h-24 p-4">
          <div class="h-4 bg-gray-700 rounded w-3/4 mb-2"></div>
          <div class="h-3 bg-gray-700 rounded w-1/2"></div>
        </div>
      {/each}
    </div>
  {:else}
    <div class="flex-1 flex items-center justify-center text-gray-500">
      <p>Enter a keyword to search GitHub repositories</p>
    </div>
  {/if}
</div>
