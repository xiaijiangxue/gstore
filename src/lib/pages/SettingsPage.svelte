<script lang="ts">
  import { getSetting, setSetting } from "../stores/settings";
  import { t, setLocale, getLocale } from "../i18n/index";
  import { getAdapter } from "../adapters/index";
  import type { HealthResult } from "../adapters/types";

  let token = $state("");
  let downloadDir = $state("");
  let loading = $state(true);
  let saved = $state(false);
  let saveTimeout: ReturnType<typeof setTimeout> | null = null;
  let currentLang = $state("en");
  let langOpen = $state(false);
  let langRef = $state<HTMLElement | null>(null);
  let startPage = $state("search");
  let startPageOpen = $state(false);
  let startPageRef = $state<HTMLElement | null>(null);

  // GitHub
  let githubTesting = $state(false);
  let githubHealthResult: HealthResult | null = $state(null);

  // GitLab
  let gitlabToken = $state("");
  let gitlabTesting = $state(false);
  let gitlabHealthResult: HealthResult | null = $state(null);

  // Gitee
  let giteeToken = $state("");
  let giteeTesting = $state(false);
  let giteeHealthResult: HealthResult | null = $state(null);

  $effect(() => {
    loading = true;
    Promise.all([
      getSetting("token").then((v) => { if (v) token = v; }),
      getSetting("gitlabToken").then((v) => { if (v) gitlabToken = v; }),
      getSetting("giteeToken").then((v) => { if (v) giteeToken = v; }),
      getSetting("downloadDir").then((v) => { if (v) downloadDir = v; }),
      getSetting("defaultTab").then((v) => { if (v) startPage = v; }),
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

  $effect(() => {
    if (!startPageOpen || !startPageRef) return;
    function onPointerDown(e: PointerEvent) {
      if (startPageRef && !startPageRef.contains(e.target as Node)) {
        startPageOpen = false;
      }
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  });

  async function saveToken() {
    await setSetting("token", token);
    showSaved();
  }

  async function saveGitlabToken() {
    await setSetting("gitlabToken", gitlabToken);
    showSaved();
  }

  async function saveGiteeToken() {
    await setSetting("giteeToken", giteeToken);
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

  const pageOptions = ["search", "favorites", "trending", "dashboard", "history", "downloads", "updates"];

  async function setPageLang(locale: string) {
    await setLocale(locale);
    currentLang = locale;
    langOpen = false;
    showSaved();
  }

  async function saveStartPage(value: string) {
    startPage = value;
    startPageOpen = false;
    await setSetting("defaultTab", value);
    showSaved();
  }

  function showSaved() {
    saved = true;
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => { saved = false; }, 2000);
  }

  async function testGithubConnection() {
    githubTesting = true;
    githubHealthResult = null;
    try {
      const result = await getAdapter("github").testConnection(token || undefined);
      githubHealthResult = {
        login: result.login,
        rateLimitRemaining: result.rateLimitRemaining,
        error: result.error,
      };
    } finally {
      githubTesting = false;
    }
  }

  async function testGitlabConnection() {
    gitlabTesting = true;
    gitlabHealthResult = null;
    try {
      const result = await getAdapter("gitlab").testConnection(gitlabToken || undefined);
      gitlabHealthResult = {
        login: result.login,
        rateLimitRemaining: result.rateLimitRemaining,
        error: result.error,
      };
    } finally {
      gitlabTesting = false;
    }
  }

  async function testGiteeConnection() {
    giteeTesting = true;
    giteeHealthResult = null;
    try {
      const result = await getAdapter("gitee").testConnection(giteeToken || undefined);
      giteeHealthResult = {
        login: result.login,
        rateLimitRemaining: result.rateLimitRemaining,
        error: result.error,
      };
    } finally {
      giteeTesting = false;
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
      <!-- GitHub Token -->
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
        {#if !githubTesting && githubHealthResult}
          {#if githubHealthResult.login}
            <p class="text-sm text-green-500 mt-2">{t("settings.connectionSuccess", { login: githubHealthResult.login, remaining: githubHealthResult.rateLimitRemaining })}</p>
          {:else}
            <p class="text-sm text-red-400 mt-2">{t("settings.connectionFailed", { error: githubHealthResult.error || "Unknown error" })}</p>
          {/if}
        {/if}
        <button
          onclick={testGithubConnection}
          disabled={githubTesting || !token}
          class="mt-2 px-3.5 py-2 rounded-lg text-sm border transition-all {githubTesting || !token ? 'bg-gray-200 dark:bg-gray-800/30 text-gray-400 dark:text-gray-600 border-gray-200 dark:border-gray-700 cursor-not-allowed' : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/40 active:scale-95'}"
        >
          {githubTesting ? t("settings.testingConnection") : t("settings.testConnection")}
        </button>
        <p class="text-xs text-gray-400 mt-1">{t("settings.connectionNote")}</p>
      </div>

      <!-- GitLab Token -->
      <div>
        <label for="gitlab-token-input" class="block text-sm font-medium text-gray-500 dark:text-gray-400 mb-1.5">{t("settings.gitlabTokenLabel")}</label>
        <input
          id="gitlab-token-input"
          type="password"
          placeholder={t("settings.gitlabTokenPlaceholder")}
          bind:value={gitlabToken}
          onblur={saveGitlabToken}
          class="w-full px-3.5 py-2.5 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
        />
        <p class="text-xs text-gray-500 mt-1">
          {t("settings.gitlabTokenHelp")}
          {#if gitlabToken}
            <span class="text-green-400">{t("settings.gitlabTokenConfigured")}</span>
          {/if}
        </p>
        {#if !gitlabTesting && gitlabHealthResult}
          {#if gitlabHealthResult.login}
            <p class="text-sm text-green-500 mt-2">{t("settings.connectionSuccess", { login: gitlabHealthResult.login, remaining: gitlabHealthResult.rateLimitRemaining })}</p>
          {:else}
            <p class="text-sm text-red-400 mt-2">{t("settings.connectionFailed", { error: gitlabHealthResult.error || "Unknown error" })}</p>
          {/if}
        {/if}
        <button
          onclick={testGitlabConnection}
          disabled={gitlabTesting || !gitlabToken}
          class="mt-2 px-3.5 py-2 rounded-lg text-sm border transition-all {gitlabTesting || !gitlabToken ? 'bg-gray-200 dark:bg-gray-800/30 text-gray-400 dark:text-gray-600 border-gray-200 dark:border-gray-700 cursor-not-allowed' : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/40 active:scale-95'}"
        >
          {gitlabTesting ? t("settings.testingConnection") : t("settings.testConnection")}
        </button>
        <p class="text-xs text-gray-400 mt-1">{t("settings.connectionNote")}</p>
      </div>

      <!-- Gitee Token -->
      <div>
        <label for="gitee-token-input" class="block text-sm font-medium text-gray-500 dark:text-gray-400 mb-1.5">{t("settings.giteeTokenLabel")}</label>
        <input
          id="gitee-token-input"
          type="password"
          placeholder={t("settings.giteeTokenPlaceholder")}
          bind:value={giteeToken}
          onblur={saveGiteeToken}
          class="w-full px-3.5 py-2.5 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
        />
        <p class="text-xs text-gray-500 mt-1">
          {t("settings.giteeTokenHelp")}
          {#if giteeToken}
            <span class="text-green-400">{t("settings.giteeTokenConfigured")}</span>
          {/if}
        </p>
        {#if !giteeTesting && giteeHealthResult}
          {#if giteeHealthResult.login}
            <p class="text-sm text-green-500 mt-2">{t("settings.connectionSuccess", { login: giteeHealthResult.login, remaining: giteeHealthResult.rateLimitRemaining })}</p>
          {:else}
            <p class="text-sm text-red-400 mt-2">{t("settings.connectionFailed", { error: giteeHealthResult.error || "Unknown error" })}</p>
          {/if}
        {/if}
        <button
          onclick={testGiteeConnection}
          disabled={giteeTesting || !giteeToken}
          class="mt-2 px-3.5 py-2 rounded-lg text-sm border transition-all {giteeTesting || !giteeToken ? 'bg-gray-200 dark:bg-gray-800/30 text-gray-400 dark:text-gray-600 border-gray-200 dark:border-gray-700 cursor-not-allowed' : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/40 active:scale-95'}"
        >
          {giteeTesting ? t("settings.testingConnection") : t("settings.testConnection")}
        </button>
        <p class="text-xs text-gray-400 mt-1">{t("settings.connectionNote")}</p>
      </div>

      <!-- Download Directory -->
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

      <!-- Language Selector -->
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
              onclick={() => setPageLang("en")}
              class="w-full px-3 py-2 text-left text-sm transition-colors {currentLang === 'en' ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50'}"
              role="option"
              aria-selected={currentLang === "en"}
            >{t("settings.languageEn")}</button>
            <button
              onclick={() => setPageLang("zh-CN")}
              class="w-full px-3 py-2 text-left text-sm transition-colors {currentLang === 'zh-CN' ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50'}"
              role="option"
              aria-selected={currentLang === "zh-CN"}
            >{t("settings.languageZh")}</button>
          </div>
        {/if}
      </div>

      <!-- Start Page Selector -->
      <div bind:this={startPageRef} class="relative">
        <label class="block text-sm font-medium text-gray-500 dark:text-gray-400 mb-1.5">{t("settings.startPage")}</label>
        <button
          onclick={() => startPageOpen = !startPageOpen}
          onkeydown={(e) => { if (e.key === "Escape") startPageOpen = false; }}
          class="relative w-full px-3.5 py-2.5 pr-8 bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 text-left focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer text-sm"
        >
          {t(`sidebar.${startPage}`)}
          <svg
            class="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none transition-transform {startPageOpen ? 'rotate-180' : ''}"
            fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        {#if startPageOpen}
          <div class="absolute z-10 mt-1 w-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg overflow-hidden" role="listbox">
            {#each pageOptions as page}
              <button
                onclick={() => saveStartPage(page)}
                class="w-full px-3 py-2 text-left text-sm transition-colors {startPage === page ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50'}"
                role="option"
                aria-selected={startPage === page}
              >{t(`sidebar.${page}`)}</button>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Security Note -->
      <p class="text-xs text-gray-400">{t("settings.securityNote")}</p>

      {#if saved}
        <p class="text-green-400 text-sm transition-opacity">{t("settings.saved")}</p>
      {/if}
    </div>
  {/if}
</div>
