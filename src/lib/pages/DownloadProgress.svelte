<script lang="ts">
  import type { DownloadState } from "../stores/downloads";

  let { state }: { state: DownloadState } = $props();

  let percent = $derived(
    state.total > 0 ? Math.round((state.progress / state.total) * 100) : 0
  );
</script>

<div class="flex items-center gap-2 text-xs">
  <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 text-blue-400 flex-shrink-0 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
    <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
  <span class="text-gray-400 truncate flex-1">{state.assetName}</span>
  <div class="flex items-center gap-2">
    <div class="w-24 h-1.5 bg-gray-700 rounded-full overflow-hidden">
      <div
        class="h-full bg-blue-500 rounded-full transition-all duration-300"
        style="width: {percent}%"
      ></div>
    </div>
    <span class="text-gray-400 w-10 text-right">{percent}%</span>
  </div>
</div>
