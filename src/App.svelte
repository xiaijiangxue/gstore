<script lang="ts">
  import Sidebar from "./lib/components/Sidebar.svelte";
  import SearchPage from "./lib/pages/SearchPage.svelte";
  import FavoritesPage from "./lib/pages/FavoritesPage.svelte";
  import SettingsPage from "./lib/pages/SettingsPage.svelte";

  let activeTab = $state<"search" | "favorites" | "settings">("search");
</script>

<div class="flex h-screen overflow-hidden bg-gray-950 text-gray-100">
  <Sidebar {activeTab} onTabChange={(t) => (activeTab = t)} />

  <main class="flex-1 overflow-hidden">
    {#if activeTab === "search"}
      <SearchPage />
    {:else if activeTab === "favorites"}
      <FavoritesPage />
    {:else if activeTab === "settings"}
      <SettingsPage />
    {/if}
  </main>
</div>
