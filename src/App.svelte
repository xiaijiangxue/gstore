<script lang="ts">
  import type { Repo } from "./lib/adapters/types";
  import Sidebar from "./lib/components/Sidebar.svelte";
  import SearchPage from "./lib/pages/SearchPage.svelte";
  import FavoritesPage from "./lib/pages/FavoritesPage.svelte";
  import HistoryPage from "./lib/pages/HistoryPage.svelte";
  import TrendingPage from "./lib/pages/TrendingPage.svelte";
  import DownloadsPage from "./lib/pages/DownloadsPage.svelte";
  import SettingsPage from "./lib/pages/SettingsPage.svelte";
  import UpdatesPage from "./lib/pages/UpdatesPage.svelte";
  import DashboardPage from "./lib/pages/DashboardPage.svelte";
  import DetailPage from "./lib/pages/DetailPage.svelte";
  import Toast from "./lib/components/Toast.svelte";
  import { initTheme } from "./lib/stores/theme";
  import { initLocale, getLocale, subscribe, t } from "./lib/i18n/index";
  import { initDownloads } from "./lib/stores/downloads";

  import { goBack, setBackHandler, selectedDetailRepo, clearSelectedDetailRepo } from "./lib/stores/navigation";
  import { checkForUpdates } from "./lib/updateChecker";
  import { getUnreadCount } from "./lib/db/release_inbox";
  import { getSetting } from "./lib/stores/settings";

  type Tab = "search" | "favorites" | "history" | "trending" | "downloads" | "updates" | "settings" | "dashboard";

  let activeTab = $state<Tab>("search");
  let mountedTabs = $state<Record<Tab, boolean>>({
    search: true,
    favorites: false,
    history: false,
    trending: false,
    downloads: false,
    updates: false,
    settings: false,
    dashboard: false,
  });
  let localeTick = $state(0);
  let unreadCount = $state(0);
  let updatesRefreshKey = $state(0);
  let historyRefreshKey = $state(0);
  let dashboardRefreshKey = $state(0);
  let detailRepo = $state<Repo | null>(null);

  $effect(() => {
    const unsub = selectedDetailRepo.subscribe((val) => {
      detailRepo = val;
    });
    return unsub;
  });

  $effect(() => {
    if (detailRepo) {
      setBackHandler(clearSelectedDetailRepo);
    } else {
      setBackHandler(null);
    }
  });

  $effect(() => {
    const unsub = subscribe(() => localeTick++);
    return unsub;
  });

  $effect(() => {
    void initLocale();
  });

  $effect(() => {
    void initDownloads();
  });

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

  function switchTab(tab: Tab) {
    activeTab = tab;
    mountedTabs = { ...mountedTabs, [tab]: true };
    setBackHandler(null);
    if (tab === "updates") {
      updatesRefreshKey++;
    }
    if (tab === "history") {
      historyRefreshKey++;
    }
    if (tab === "dashboard") {
      dashboardRefreshKey++;
    }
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
          case "5":
            e.preventDefault();
            switchTab("downloads");
            break;
          case "6":
            e.preventDefault();
            switchTab("trending");
            break;
          case "7":
            e.preventDefault();
            switchTab("dashboard");
            break;
          case "k":
            e.preventDefault();
            const searchInput = document.querySelector<HTMLInputElement>("input[type='text']");
            searchInput?.focus();
            break;
        }
      } else if (e.key === "Escape") {
        goBack();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  // Initialize persisted theme
  $effect(() => {
    initTheme();
  });

  // Load default start page
  $effect(() => {
    getSetting("defaultTab").then((tab) => {
      if (tab && tab !== "search") {
        const timer = window.setTimeout(() => {
          switchTab(tab as Tab);
        }, 100);
        return () => window.clearTimeout(timer);
      }
    });
  });

  // Check favorited projects for new releases on startup
  $effect(() => {
    const timer = window.setTimeout(() => {
      checkForUpdates()
        .then((updates) => {
          if (updates.length > 0) {
            showToast(
              t("favorites.updatesFound", { count: updates.length }) + ": " + updates.join(", "),
              "info"
            );
          }
        })
        .catch(() => {});
    }, 1200);

    return () => window.clearTimeout(timer);
  });

  // Keep html lang attribute in sync with locale
  $effect(() => {
    localeTick;
    document.documentElement.lang = getLocale();
  });

  // Expose showToast globally for child components
  (window as any).showToast = showToast;
</script>

<div class="flex h-screen overflow-hidden bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-colors">
{#key localeTick}
  <Sidebar {activeTab} {unreadCount} onTabChange={switchTab} />

  <div class="flex-1 min-w-0 relative">
    <main class="h-full overflow-hidden">
      {#if mountedTabs.search}
        <div class="h-full" class:hidden={activeTab !== "search"}>
          <SearchPage />
        </div>
      {/if}
      {#if mountedTabs.favorites}
        <div class="h-full" class:hidden={activeTab !== "favorites"}>
          <FavoritesPage />
        </div>
      {/if}
      {#if mountedTabs.trending}
        <div class="h-full" class:hidden={activeTab !== "trending"}>
          <TrendingPage />
        </div>
      {/if}
      {#if mountedTabs.downloads}
        <div class="h-full" class:hidden={activeTab !== "downloads"}>
          <DownloadsPage />
        </div>
      {/if}
      {#if mountedTabs.history}
        <div class="h-full" class:hidden={activeTab !== "history"}>
          <HistoryPage refreshKey={historyRefreshKey} />
        </div>
      {/if}
      {#if mountedTabs.settings}
        <div class="h-full" class:hidden={activeTab !== "settings"}>
          <SettingsPage />
        </div>
      {/if}
      {#if mountedTabs.updates}
        <div class="h-full" class:hidden={activeTab !== "updates"}>
          <UpdatesPage onReadChange={(n) => { unreadCount = n; }} refreshKey={updatesRefreshKey} />
        </div>
      {/if}
      {#if mountedTabs.dashboard}
        <div class="h-full" class:hidden={activeTab !== "dashboard"}>
          <DashboardPage refreshKey={dashboardRefreshKey} />
        </div>
      {/if}
    </main>

    {#if detailRepo}
      <div class="absolute inset-0 z-30 bg-white dark:bg-gray-950 overflow-hidden">
        <DetailPage repo={detailRepo} onBack={clearSelectedDetailRepo} />
      </div>
    {/if}
  </div>
{/key}
</div>

{#each toastQueue as toast (toast.id)}
  <Toast
    message={toast.message}
    type={toast.type}
    onDismiss={() => dismissToast(toast.id)}
  />
{/each}
