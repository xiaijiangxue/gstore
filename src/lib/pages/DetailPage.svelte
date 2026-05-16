<script lang="ts">
  import type { Repo, Release } from "../adapters/types";
  import { getAdapter } from "../adapters/index";
  import ReadmeViewer from "./ReadmeViewer.svelte";
  import ReleasesList from "./ReleasesList.svelte";
  import TrendsPanel from "./TrendsPanel.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import { t } from "../i18n/index";
  import { loadFavorites, subscribe as subscribeFavorites, toggleFavorite as toggleFavoriteStore } from "../stores/favorites";

  let { repo, onBack }: { repo: Repo; onBack: () => void } = $props();

  let detail = $state<Repo | null>(null);
  let readme = $state<string | null>(null);
  let releases = $state<Release[]>([]);
  let loading = $state(true);
  let readmeLoading = $state(true);
  let releasesLoading = $state(true);
  let tab = $state<"readme" | "releases" | "trends">("readme");
  let isFav = $state(false);
  let readmeError = $state(false);
  let favLabel = $derived(isFav ? t("card.removeFav") : t("card.addFav"));

  async function refreshFavoriteState() {
    const favs = await loadFavorites();
    isFav = favs.some((fav) => fav.repo_id === repo.id);
  }

  $effect(() => {
    loading = true;
    readmeLoading = true;
    releasesLoading = true;
    readmeError = false;

    const adapter = getAdapter(repo.source);

    adapter.getRepo(repo.owner.login, repo.name)
      .then((r) => {
        detail = r;
        loading = false;
        return r.default_branch;
      })
      .catch(() => {
        detail = repo;
        loading = false;
        return undefined;
      })
      .then((branch) => {
        return adapter.getReadme(repo.owner.login, repo.name, branch);
      })
      .then((r) => {
        readme = r;
        readmeLoading = false;
      })
      .catch(() => {
        readmeError = true;
        readmeLoading = false;
      });

    adapter.getReleases(repo.owner.login, repo.name)
      .then((r) => {
        releases = r;
        releasesLoading = false;
      })
      .catch(() => {
        releasesLoading = false;
      });

    refreshFavoriteState().catch(() => {
      isFav = false;
    });
    const unsub = subscribeFavorites(() => {
      refreshFavoriteState().catch(() => {
        isFav = false;
      });
    });
    return unsub;
  });

  async function toggleFav() {
    isFav = await toggleFavoriteStore(repo.id, {
      full_name: repo.full_name,
      owner: repo.owner.login,
      avatar_url: repo.owner.avatar_url,
      description: repo.description,
      language: repo.language,
      stars: detail?.stars ?? repo.stars,
      html_url: repo.html_url,
    }, repo.source);
  }

  function formatNumber(value: number): string {
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
    return `${value}`;
  }

  function timeAgo(date: string): string {
    const days = Math.floor(
      (Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24)
    );
    if (days === 0) return t("time.today");
    if (days === 1) return t("time.yesterday");
    if (days < 30) return t("time.daysAgo", { days });
    if (days < 365) return t("time.monthsAgo", { months: Math.floor(days / 30) });
    return t("time.yearsAgo", { years: Math.floor(days / 365) });
  }
</script>

<div class="flex flex-col h-full min-h-0">
  <div class="flex-shrink-0 bg-white/95 dark:bg-gray-950/95 z-10 px-4 pt-3 pb-2 flex items-center gap-2 border-b border-gray-200 dark:border-gray-800">
    <button onclick={onBack} class="p-1 hover:bg-gray-200 dark:hover:bg-gray-800 rounded transition-colors" aria-label={t("detail.back")}>
      <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
      </svg>
    </button>
    <h1 class="text-sm font-medium truncate flex-1">{repo.full_name}</h1>
    <button
      onclick={toggleFav}
      class="p-1.5 rounded transition-colors"
      class:text-yellow-400={isFav}
      class:text-gray-400={!isFav}
      class:hover:text-yellow-400={!isFav}
      class:hover:bg-gray-800={!isFav}
      aria-label={favLabel}
    >
      <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" viewBox="0 0 24 24" fill={isFav ? "currentColor" : "none"} stroke="currentColor" stroke-width="2">
        <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
      </svg>
    </button>
  </div>

  {#if loading}
    <div class="p-4">
      <LoadingSkeleton count={2} />
    </div>
  {:else if detail}
    <div class="flex-shrink-0 px-4 py-3 border-b border-gray-200 dark:border-gray-800">
      <div class="flex flex-wrap items-center gap-3 text-xs">
        <span class="text-gray-900 dark:text-gray-100 font-medium">{formatNumber(detail.stars)}</span>
        <span class="text-gray-500">{t("detail.stars")}</span>
        <span class="text-gray-900 dark:text-gray-100 font-medium">{formatNumber(detail.forks)}</span>
        <span class="text-gray-500">{t("detail.forks")}</span>
        <span class="text-gray-900 dark:text-gray-100 font-medium">{detail.open_issues}</span>
        <span class="text-gray-500">{t("detail.issues")}</span>
        {#if detail.language}
          <span class="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">{detail.language}</span>
        {/if}
        {#if detail.license}
          <span class="text-gray-500">{detail.license.spdx_id}</span>
        {/if}
      </div>
      {#if detail.topics && detail.topics.length > 0}
        <div class="flex flex-wrap gap-1.5 mt-2">
          {#each detail.topics as topic}
            <span class="px-2 py-0.5 text-xs rounded-full bg-blue-900/50 text-blue-300">{topic}</span>
          {/each}
        </div>
      {/if}
      <div class="flex items-center gap-2 mt-2 text-xs text-gray-500">
        <a
          href={detail.html_url}
          target="_blank"
          class="hover:text-blue-400 transition-colors"
        >
          {t("detail.viewOn", { source: repo.source === "gitlab" ? "GitLab" : repo.source === "gitee" ? "Gitee" : "GitHub" })}
        </a>
        <span>{t("detail.updated")} {timeAgo(detail.updated_at)}</span>
      </div>
    </div>

    <div class="flex-shrink-0 flex border-b border-gray-200 dark:border-gray-800">
      <button
        onclick={() => (tab = "readme")}
        class="px-4 py-2 text-xs font-medium transition-colors"
        class:text-blue-400={tab === "readme"}
        class:text-gray-500={tab !== "readme"}
        class:border-b-2={tab === "readme"}
        class:border-blue-400={tab === "readme"}
      >
        {t("detail.tabReadme")}
      </button>
      <button
        onclick={() => (tab = "releases")}
        class="px-4 py-2 text-xs font-medium transition-colors flex-1"
        class:text-blue-400={tab === "releases"}
        class:text-gray-500={tab !== "releases"}
        class:border-b-2={tab === "releases"}
        class:border-blue-400={tab === "releases"}
      >
        {t("detail.tabReleases")}
      </button>
      {#if repo.source !== "gitee"}
        <button
          onclick={() => (tab = "trends")}
          class="px-4 py-2 text-xs font-medium transition-colors flex-1"
          class:text-blue-400={tab === "trends"}
          class:text-gray-500={tab !== "trends"}
          class:border-b-2={tab === "trends"}
          class:border-blue-400={tab === "trends"}
        >
          {t("trends.tab")}
        </button>
      {/if}
    </div>

    <div class="flex-1 overflow-y-auto min-h-0">
    {#if tab === "readme"}
      {#if readmeLoading}
        <div class="p-4">
          <LoadingSkeleton count={3} />
        </div>
      {:else if readmeError || !readme}
        <div class="p-4 text-sm text-gray-500 text-center">{t("detail.noReadme")}</div>
      {:else}
        <ReadmeViewer content={readme} repoName={repo.full_name} />
      {/if}
    {:else if tab === "releases"}
      {#if releasesLoading}
        <div class="p-4">
          <LoadingSkeleton count={2} />
        </div>
      {:else}
        <ReleasesList releases={releases} repoId={repo.id} repoFullName={repo.full_name} />
      {/if}
    {:else if tab === "trends"}
      <TrendsPanel {repo} {releases} />
    {/if}
    </div>
  {/if}
</div>
