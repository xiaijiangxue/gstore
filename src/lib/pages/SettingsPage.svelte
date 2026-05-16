<script lang="ts">
  import { getSetting, setSetting } from "../stores/settings";
  import { t, setLocale, getLocale } from "../i18n/index";
  import { checkTokenHealth } from "../github/health";

  let token = $state("");
  let downloadDir = $state("");
  let loading = $state(true);
  let saved = $state(false);
  let saveTimeout: ReturnType<typeof setTimeout> | null = null;
  let currentLang = $state("en");
  let langOpen = $state(false);
  let langRef = $state<HTMLElement | null>(null);
  let testing = $state(false);
  let healthResult: { login: string | null; rateLimitRemaining: number; error?: string } | null = $state(null);

  $effect(() => {
    loading = true;
    Promise.all([
      getSetting("token").then((v) => { if (v) token = v; }),
      getSetting("downloadDir").then((v) => { if (v) downloadDir = v; }),
    ]).then(() => {
      currentLang = getLocale();
      loading = false;
    });
  });

  $effect(() => {
    if (!langOpen || !langRef) return;
    function onPointerDown(e: PointerEvent) {
      if (langRef && !langRef.contains(e.target as Node)) {
        langOpen = false;
      }
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  });

  async function saveToken() {
    await setSetting("token", token);
    showSaved();
  }

  async function saveDownloadDir() {
    await setSetting("downloadDir", downloadDir);
    showSaved();
  }

  async function browseFolder() {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({ directory: true, multiple: false });
      if (selected) {
        downloadDir = selected;
        await saveDownloadDir();
      }
    } catch {
      // Fallback: manual input
    }
  }

  function showSaved() {
    saved = true;
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => { saved = false; }, 2000);
  }

  async function testConnection() {
    testing = true;
    healthResult = null;
    try {
      const result = await checkTokenHealth(token || undefined);
      healthResult = {
        login: result.login,
        rateLimitRemaining: result.rateLimitRemaining,
        error: result.error,
      };
    } finally {
      testing = false;
    }
  }
</script>

<div class="p-6 h-full overflow-y-auto">
  <h2 class="text-lg font-semibold mb-6 text-gray-900 dark:text-gray-100">{t("settings.title")}</h2>

  {#if loading}
    <div class="space-y-4">
      {#each Array(2) as _}
        <div class="animate-pulse h-20 bg-gray-200 dark:bg-gray-800/30 rounded-lg"></div>
      {/each}
    </div>
  {:else}
    <div class="space-y-6 max-w-md">
      <div>
        <label for="token-input" class="block text-sm font-medium text-gray-500 dark:text-gray-400 mb-1.5">{t("settings.tokenLabel")}</label>
        <input
          id="token-input"
          type="password"
          placeholder={t("settings.tokenPlaceholder")}
          bind:value={token}
          onblur={saveToken}
          class="w-full px-3.5 py-2.5 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
        />
        <p class="text-xs text-gray-500 mt-1">
          {t("settings.tokenHelp")}
          {#if token}
            <span class="text-green-400">{t("settings.tokenConfigured")}</span>
          {/if}
        </p>
        {#if !testing && healthResult}
          {#if healthResult.login}
            <p class="text-sm text-green-500 mt-2">{t("settings.connectionSuccess", { login: healthResult.login, remaining: healthResult.rateLimitRemaining })}</p>
          {:else}
            <p class="text-sm text-red-400 mt-2">{t("settings.connectionFailed", { error: healthResult.error || "Unknown error" })}</p>
          {/if}
        {/if}
        <button
          onclick={testConnection}
          disabled={testing || !token}
          class="mt-2 px-3.5 py-2 rounded-lg text-sm border transition-all {testing || !token ? 'bg-gray-200 dark:bg-gray-800/30 text-gray-400 dark:text-gray-600 border-gray-200 dark:border-gray-700 cursor-not-allowed' : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/40 active:scale-95'}"
        >
          {testing ? t("settings.testingConnection") : t("settings.testConnection")}
        </button>
        <p class="text-xs text-gray-400 mt-1">{t("settings.connectionNote")}</p>
      </div>

      <div>
        <label for="download-dir-input" class="block text-sm font-medium text-gray-500 dark:text-gray-400 mb-1.5">{t("settings.downloadDirLabel")}</label>
        <div class="flex gap-2">
          <input
            id="download-dir-input"
            type="text"
            placeholder={t("settings.downloadDirPlaceholder")}
            bind:value={downloadDir}
            onblur={saveDownloadDir}
            class="flex-1 px-3.5 py-2.5 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
          />
          <button
            onclick={browseFolder}
            class="px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 active:scale-95 transition-all"
          >
            {t("settings.browse")}
          </button>
        </div>
      </div>

      <div bind:this={langRef} class="relative">
        <label class="block text-sm font-medium text-gray-500 dark:text-gray-400 mb-1.5">{t("settings.languageLabel")}</label>
        <button
          onclick={() => langOpen = !langOpen}
          onkeydown={(e) => { if (e.key === "Escape") langOpen = false; }}
          class="relative w-full px-3.5 py-2.5 pr-8 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 text-left focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer text-sm"
        >
          {currentLang === "en" ? t("settings.languageEn") : t("settings.languageZh")}
          <svg
            class="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none transition-transform {langOpen ? 'rotate-180' : ''}"
            fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        {#if langOpen}
          <div class="absolute z-10 mt-1 w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg overflow-hidden" role="listbox">
            <button
              onclick={async () => { await setLocale("en"); currentLang = "en"; langOpen = false; showSaved(); }}
              class="w-full px-3 py-2 text-left text-sm transition-colors {currentLang === 'en' ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50'}"
              role="option"
              aria-selected={currentLang === "en"}
            >{t("settings.languageEn")}</button>
            <button
              onclick={async () => { await setLocale("zh-CN"); currentLang = "zh-CN"; langOpen = false; showSaved(); }}
              class="w-full px-3 py-2 text-left text-sm transition-colors {currentLang === 'zh-CN' ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50'}"
              role="option"
              aria-selected={currentLang === "zh-CN"}
            >{t("settings.languageZh")}</button>
          </div>
        {/if}
      </div>

      {#if saved}
        <p class="text-green-400 text-sm transition-opacity">{t("settings.saved")}</p>
      {/if}
    </div>
  {/if}
</div>
