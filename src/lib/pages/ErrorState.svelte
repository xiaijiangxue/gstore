<script lang="ts">
  import { t, localeStore } from "../i18n/index";

  let { message, onRetry }: { message: string; onRetry?: () => void } = $props();
let _localeTrigger = $localeStore;
</script>

<div class="flex flex-col items-center justify-center py-12 text-gray-400">
  <svg xmlns="http://www.w3.org/2000/svg" class="w-10 h-10 mb-3 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
    <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
  </svg>
  <p class="text-sm text-center max-w-md">{message}</p>
  {#if onRetry}
    <button
      onclick={onRetry}
      class="mt-3 px-4 py-1.5 bg-gray-700 rounded text-sm text-gray-300 hover:bg-gray-600 transition-colors"
    >
      {t("common.retry")}
    </button>
  {/if}
</div>
