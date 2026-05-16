<script lang="ts">
  import type { Favorite } from "../db/favorites";
  import { getFavorites } from "../db/favorites";
  import { toggleFavorite } from "../stores/favorites";
  import type { GitHubRepo } from "../github/types";
  import SearchResultCard from "./SearchResultCard.svelte";
  import EmptyState from "./EmptyState.svelte";
  import LoadingSkeleton from "./LoadingSkeleton.svelte";
  import DetailPage from "./DetailPage.svelte";
  import { t } from "../i18n/index.svelte";
  import { setBackHandler } from "../stores/navigation";

  let favorites = $state<Favorite[]>([]);
  let loading = $state(true);
  let selectedRepo = $state<GitHubRepo | null>(null);

  $effect(() => {
    loading = true;
    getFavorites().then((f) => {
      favorites = f;
      loading = false;
    });
  });

  function openDetail(fav: Favorite) {
    setBackHandler(backToList);
    selectedRepo = {
      id: fav.repo_id,
      full_name: fav.full_name,
      name: fav.full_name.split("/")[1] || fav.full_name,
      owner: {
        login: fav.owner,
        avatar_url: fav.avatar_url || "",
        html_url: `https://github.com/${fav.owner}`,
      },
      description: fav.description,
      html_url: fav.html_url || `https://github.com/${fav.full_name}`,
      homepage: null,
      language: fav.language,
      stargazers_count: fav.stars,
      forks_count: 0,
      open_issues_count: 0,
      topics: [],
      license: null,
      updated_at: fav.added_at,
    } as GitHubRepo;
  }

  function backToList() {
    selectedRepo = null;
    setBackHandler(null);
  }

  async function handleToggleFavorite(repo: { id: number; full_name: string; owner: string }) {
    const isNowFav = await toggleFavorite(repo.id, {
      full_name: repo.full_name,
      owner: repo.owner,
    });
    if (!isNowFav) {
      favorites = favorites.filter((f) => f.repo_id !== repo.id);
    }
  }
</script>

<div class="h-full">
  {#if selectedRepo}
    <div class="h-full min-h-0">
      <DetailPage repo={selectedRepo} onBack={backToList} />
    </div>
  {:else}
    <div class="p-4 h-full flex flex-col overflow-y-auto">
      <h2 class="text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">{t("favorites.title")}</h2>

      {#if loading}
        <LoadingSkeleton count={4} />
      {:else if favorites.length === 0}
        <EmptyState message={t("favorites.empty")} />
      {:else}
        <div class="space-y-2">
          {#each favorites as fav (fav.repo_id)}
            <SearchResultCard
              repo={{
                id: fav.repo_id,
                full_name: fav.full_name,
                name: fav.full_name.split("/")[1] || fav.full_name,
                owner: {
                  login: fav.owner,
                  avatar_url: fav.avatar_url || "",
                  html_url: `https://github.com/${fav.owner}`,
                },
                description: fav.description,
                html_url: fav.html_url || `https://github.com/${fav.full_name}`,
                homepage: null,
                language: fav.language,
                stargazers_count: fav.stars,
                forks_count: 0,
                open_issues_count: 0,
                topics: [],
                license: null,
                updated_at: fav.added_at,
              } as any}
              isFavorite={true}
              onToggleFavorite={() => handleToggleFavorite({ id: fav.repo_id, full_name: fav.full_name, owner: fav.owner })}
              onSelect={() => openDetail(fav)}
            />
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>
