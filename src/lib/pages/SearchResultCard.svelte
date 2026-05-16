<script lang="ts">
  import type { GitHubRepo } from "../github/types";
  import { t, localeStore } from "../i18n/index";

  let {
    repo,
    isFavorite,
    onToggleFavorite,
    onSelect,
  }: {
    repo: GitHubRepo;
    isFavorite: boolean;
    onToggleFavorite: () => void;
    onSelect: () => void;
  } = $props();

  let favLabel = $derived(
    isFavorite ? t("card.removeFav") : t("card.addFav")
  );

  const languageColors: Record<string, string> = {
    JavaScript: "bg-yellow-400",
    TypeScript: "bg-blue-500",
    Python: "bg-green-500",
    Rust: "bg-orange-600",
    Go: "bg-cyan-500",
    Java: "bg-red-500",
    "C++": "bg-pink-500",
    C: "bg-gray-500",
    Ruby: "bg-red-600",
    PHP: "bg-purple-500",
    Swift: "bg-orange-500",
    Kotlin: "bg-purple-400",
    Shell: "bg-green-600",
    HTML: "bg-orange-400",
    CSS: "bg-blue-400",
  };
let _localeTrigger = $localeStore;
</script>

<button
  onclick={onSelect}
  class="w-full text-left p-3 rounded-lg bg-white dark:bg-gray-800/50 hover:bg-gray-50 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 transition-all group"
>
  <div class="flex items-start gap-3">
    <img
      src={repo.owner.avatar_url}
      alt={repo.owner.login}
      class="w-8 h-8 rounded-full mt-0.5 flex-shrink-0"
      loading="lazy"
    />
    <div class="flex-1 min-w-0">
      <div class="flex items-center gap-2">
        <span class="font-medium text-sm text-gray-900 dark:text-gray-100 truncate">{repo.full_name}</span>
        <span
          role="button"
          tabindex="0"
          onclick={(e) => { e.stopPropagation(); onToggleFavorite(); }}
          onkeydown={(e) => e.key === "Enter" && (e.stopPropagation(), onToggleFavorite())}
          class="flex-shrink-0 p-0.5 transition-colors cursor-pointer"
          class:text-yellow-400={isFavorite}
          class:text-gray-500={!isFavorite}
          class:hover:text-yellow-400={!isFavorite}
          aria-label={favLabel}
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill={isFavorite ? "currentColor" : "none"} stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </span>
      </div>
      {#if repo.description}
        <p class="text-xs text-gray-400 mt-0.5 line-clamp-2">{repo.description}</p>
      {/if}
      <div class="flex items-center gap-3 mt-1.5 text-xs text-gray-500">
        {#if repo.language}
          <span class="flex items-center gap-1">
            <span class={`w-2.5 h-2.5 rounded-full ${languageColors[repo.language] || "bg-gray-400"}`}></span>
            {repo.language}
          </span>
        {/if}
        <span class="flex items-center gap-1">
          <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
          {repo.stargazers_count >= 1000 ? `${(repo.stargazers_count / 1000).toFixed(1)}k` : repo.stargazers_count}
        </span>
        {#if repo.license}
          <span class="truncate">{repo.license.spdx_id}</span>
        {/if}
      </div>
    </div>
  </div>
</button>
