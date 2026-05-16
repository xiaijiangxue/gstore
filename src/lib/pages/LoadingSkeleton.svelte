<script lang="ts">
  let { count = 5 }: { count?: number } = $props();
</script>

<div class="space-y-2">
  {#each Array(count) as _}
    <div class="animate-pulse p-3 rounded-lg bg-gray-100 dark:bg-gray-800/30">
      <div class="flex items-start gap-3">
        <div class="w-8 h-8 rounded-full bg-gray-300 dark:bg-gray-700 flex-shrink-0"></div>
        <div class="flex-1 space-y-2">
          <div class="h-4 bg-gray-300 dark:bg-gray-700 rounded w-2/3"></div>
          <div class="h-3 bg-gray-300/60 dark:bg-gray-700/60 rounded w-full"></div>
          <div class="flex gap-3">
            <div class="h-3 bg-gray-300/60 dark:bg-gray-700/60 rounded w-16"></div>
            <div class="h-3 bg-gray-300/60 dark:bg-gray-700/60 rounded w-12"></div>
          </div>
        </div>
      </div>
    </div>
  {/each}
</div>
