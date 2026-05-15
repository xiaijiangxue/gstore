<script lang="ts">
  let favorites = $state<any[]>([]);
</script>

<div class="p-4 h-full flex flex-col">
  <h2 class="text-lg font-semibold mb-4">Favorites</h2>

  {#if favorites.length === 0}
    <div class="flex-1 flex items-center justify-center text-gray-500">
      <p>No favorites yet</p>
    </div>
  {/if}
</div>
