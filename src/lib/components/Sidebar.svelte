<script lang="ts">
  let { activeTab, onTabChange, unreadCount = 0 }: { activeTab: string; onTabChange: (tab: "search" | "favorites" | "history" | "trending" | "downloads" | "updates" | "dashboard" | "settings") => void; unreadCount?: number } = $props();

  import { toggleTheme } from "../stores/theme";
  import { t } from "../i18n/index";

  let tabs = $derived([
    { id: "search" as const, label: t("sidebar.search"), icon: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" },
    { id: "favorites" as const, label: t("sidebar.favorites"), icon: "M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" },
    { id: "trending" as const, label: t("sidebar.trending"), icon: "M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" },
    { id: "downloads" as const, label: t("sidebar.downloads"), icon: "M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" },
    { id: "history" as const, label: t("sidebar.history"), icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" },
    { id: "updates" as const, label: t("sidebar.updates"), icon: "M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" },
    { id: "dashboard" as const, label: t("sidebar.dashboard"), icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" },
    { id: "settings" as const, label: t("sidebar.settings"), icon: "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" },
  ]);
</script>

<div class="relative z-[110] flex flex-col w-16 bg-gray-100 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 py-4 items-center gap-2" role="tablist" aria-label={t("sidebar.navAriaLabel")}>
  {#each tabs as tab}
    <button
      role="tab"
      aria-selected={activeTab === tab.id}
      aria-label={tab.label}
      class="w-10 h-10 flex items-center justify-center rounded-lg transition-colors"
      class:bg-gray-200={activeTab === tab.id}
      class:dark:bg-gray-700={activeTab === tab.id}
      class:text-gray-900={activeTab === tab.id}
      class:dark:text-gray-100={activeTab === tab.id}
      class:text-gray-500={activeTab !== tab.id}
      class:hover:bg-gray-200={activeTab !== tab.id}
      class:dark:hover:bg-gray-800={activeTab !== tab.id}
      onclick={() => onTabChange(tab.id)}
    >
      <div class="relative">
        <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d={tab.icon} />
        </svg>
        {#if tab.id === "updates" && unreadCount > 0}
          <span class="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold min-w-[14px] h-[14px] rounded-full flex items-center justify-center px-0.5 leading-none">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        {/if}
      </div>
    </button>
  {/each}

  <div class="flex-1"></div>

  <button
    role="tab"
    aria-label={t("sidebar.toggleTheme")}
    onclick={toggleTheme}
    class="w-10 h-10 flex items-center justify-center rounded-lg transition-colors text-gray-500 hover:text-gray-900 hover:bg-gray-200 dark:hover:text-gray-100 dark:hover:bg-gray-800"
  >
    <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
      <path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
    </svg>
  </button>
</div>
