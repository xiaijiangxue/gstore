<script lang="ts">
  import { fade, fly } from "svelte/transition";
  import { t, localeStore } from "../i18n/index";

  let { message, type, onDismiss }: { message: string; type?: "success" | "error" | "info"; onDismiss: () => void } = $props();

  const bgColors: Record<string, string> = {
    success: "bg-green-800 border-green-600",
    error: "bg-red-800 border-red-600",
    info: "bg-blue-800 border-blue-600",
  };
let _localeTrigger = $localeStore;
</script>

{#key message}
  <div
    transition:fly={{ y: -20, duration: 200 }}
    class="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-lg border shadow-lg text-sm text-white {bgColors[type || 'info']}"
    role="alert"
  >
    <div class="flex items-center gap-2">
      <span>{message}</span>
      <button onclick={onDismiss} class="ml-2 opacity-70 hover:opacity-100" aria-label={t("common.dismiss")}>&times;</button>
    </div>
  </div>
{/key}
