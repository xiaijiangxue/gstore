<script lang="ts">
  import type { Release } from "../adapters/types";
  import { t } from "../i18n/index";

  let { releases }: { releases: Release[] } = $props();

  function formatDate(dateStr: string): string {
    const d = new Date(dateStr);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
</script>

<div class="space-y-2">
  {#each releases as release}
    <div class="flex items-start gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
      <div class="mt-1 flex-shrink-0 w-2 h-2 rounded-full bg-blue-400 dark:bg-blue-500" />
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2">
          <a
            href={release.html_url}
            target="_blank"
            class="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline truncate"
          >
            {release.tag_name}
          </a>
          {#if release.name && release.name !== release.tag_name}
            <span class="text-xs text-gray-500 truncate">— {release.name}</span>
          {/if}
        </div>
        <p class="text-xs text-gray-400 mt-0.5">{formatDate(release.published_at)}</p>
      </div>
    </div>
  {/each}
</div>
