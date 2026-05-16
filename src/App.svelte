<script lang="ts">
  import { fade } from "svelte/transition";
  import Sidebar from "./lib/components/Sidebar.svelte";
  import SearchPage from "./lib/pages/SearchPage.svelte";
  import FavoritesPage from "./lib/pages/FavoritesPage.svelte";
  import HistoryPage from "./lib/pages/HistoryPage.svelte";
  import SettingsPage from "./lib/pages/SettingsPage.svelte";
  import Toast from "./lib/components/Toast.svelte";

  let activeTab = $state<"search" | "favorites" | "history" | "settings">("search");
  let theme = $state<"dark" | "light">("dark");

  interface ToastMsg {
    id: number;
    message: string;
    type: "success" | "error" | "info";
  }
  let toastQueue = $state<ToastMsg[]>([]);
  let toastId = $state(0);

  function showToast(message: string, type: "success" | "error" | "info" = "info") {
    const id = ++toastId;
    toastQueue = [...toastQueue, { id, message, type }];
    setTimeout(() => {
      dismissToast(id);
    }, 3000);
  }

  function dismissToast(id: number) {
    toastQueue = toastQueue.filter((t) => t.id !== id);
  }

  function switchTab(tab: "search" | "favorites" | "history" | "settings") {
    activeTab = tab;
  }

  // Keyboard shortcuts
  $effect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey) {
        switch (e.key) {
          case "1":
            e.preventDefault();
            switchTab("search");
            break;
          case "2":
            e.preventDefault();
            switchTab("favorites");
            break;
          case "3":
            e.preventDefault();
            switchTab("settings");
            break;
          case "4":
            e.preventDefault();
            switchTab("history");
            break;
          case "k":
            e.preventDefault();
            const searchInput = document.querySelector<HTMLInputElement>("input[type='text']");
            searchInput?.focus();
            break;
        }
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  // Initialize theme from system preference
  $effect(() => {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    theme = prefersDark ? "dark" : "dark"; // Default dark as per R13
    document.documentElement.classList.toggle("dark", theme === "dark");
  });

  // Expose showToast globally for child components
  (window as any).showToast = showToast;
</script>

<div class="flex h-screen overflow-hidden bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-colors">
  <Sidebar {activeTab} onTabChange={(t) => (activeTab = t)} />

  <main class="flex-1 overflow-hidden">
    {#key activeTab}
      <div transition:fade={{ duration: 100 }} class="h-full">
        {#if activeTab === "search"}
          <SearchPage />
        {:else if activeTab === "favorites"}
          <FavoritesPage />
        {:else if activeTab === "history"}
          <HistoryPage />
        {:else if activeTab === "settings"}
          <SettingsPage />
        {/if}
      </div>
    {/key}
  </main>
</div>

{#each toastQueue as toast (toast.id)}
  <Toast
    message={toast.message}
    type={toast.type}
    onDismiss={() => dismissToast(toast.id)}
  />
{/each}
