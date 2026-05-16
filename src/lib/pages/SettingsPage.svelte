<script lang="ts">
  import { getSetting, setSetting } from "../stores/settings";
  import { t, setLocale, getLocale, initLocale } from "../i18n/index.svelte";

  let token = $state("");
  let downloadDir = $state("");
  let loading = $state(true);
  let saved = $state(false);
  let saveTimeout: ReturnType<typeof setTimeout> | null = null;
  let currentLang = $state("en");

  $effect(() => {
    loading = true;
    Promise.all([
      getSetting("token").then((v) => { if (v) token = v; }),
      getSetting("downloadDir").then((v) => { if (v) downloadDir = v; }),
      initLocale().then(() => {
        currentLang = getLocale();
      }),
    ]).then(() => {
      loading = false;
    });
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

  async function handleLanguageChange(e: Event) {
    const select = e.target as HTMLSelectElement;
    const lang = select.value;
    await setLocale(lang);
    currentLang = lang;
    showSaved();
  }

  function showSaved() {
    saved = true;
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => { saved = false; }, 2000);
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
          class="w-full px-3 py-2 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
        />
        <p class="text-xs text-gray-500 mt-1">
          {t("settings.tokenHelp")}
          {#if token}
            <span class="text-green-400">{t("settings.tokenConfigured")}</span>
          {/if}
        </p>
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
            class="flex-1 px-3 py-2 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
          <button
            onclick={browseFolder}
            class="px-3 py-2 bg-gray-200 dark:bg-gray-700 rounded text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
          >
            {t("settings.browse")}
          </button>
        </div>
      </div>

      <div>
        <label for="language-select" class="block text-sm font-medium text-gray-500 dark:text-gray-400 mb-1.5">{t("settings.languageLabel")}</label>
        <div class="relative">
          <select
            id="language-select"
            value={currentLang}
            onchange={handleLanguageChange}
            class="w-full appearance-none px-3 py-2 pr-8 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded text-gray-900 dark:text-gray-100 focus:outline-none focus:border-blue-500 transition-colors cursor-pointer"
          >
            <option value="en">{t("settings.languageEn")}</option>
            <option value="zh-CN">{t("settings.languageZh")}</option>
          </select>
          <svg class="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {#if saved}
        <p class="text-green-400 text-sm transition-opacity">{t("settings.saved")}</p>
      {/if}
    </div>
  {/if}
</div>
