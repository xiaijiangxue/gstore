---
title: feat: Add internationalization (i18n) with English and Chinese support
type: feat
status: active
date: 2026-05-16
---

# feat: Add internationalization (i18n) with English and Chinese support

## Summary

Add a lightweight, custom i18n system to GHunter with English as default and Chinese as the secondary language. All ~51 hardcoded UI strings across 13 Svelte components will be extracted into 7 core requirements and 10 implementation units. A language switcher will be added to the Settings page, and the language preference will be persisted via the existing Tauri plugin-store.

---

## Problem Frame

GHunter currently has all UI strings hardcoded in English. The `index.html` has `lang="zh-CN"`, suggesting Chinese users are the target audience. There is no i18n infrastructure, no language switching, no mechanism to add additional languages without touching every component. This prevents the app from serving non-English users and makes the hardcoded Chinese locale settings inconsistent with the English UI text.

---

## Requirements

- R1. All user-visible strings must be extracted into centralized translation dictionaries
- R2. English (en) must be the default language
- R3. Chinese (zh-CN) must be available as a switchable language
- R4. Language preference must persist across app restarts
- R5. Language switching must be reactive — no page reload required
- R6. The language switcher must be accessible from the Settings page
- R7. The `<html lang="...">` attribute must update dynamically with the selected language
- **R8. Date/time formatting should respect the selected language (nice-to-have, deferred to minimal v1)**

---

## Scope Boundaries

- This plan covers only English and Chinese translations. Adding more languages is deferred.
- This plan does not add i18n to the Rust backend (no user-facing strings there).
- This plan does NOT translate console error messages (`client.ts`) — those are developer-facing.
- Translation key structure and dictionary format are designed to be easily extensible for future languages.

### Deferred to Follow-Up Work

- Localized keyboard shortcut hints (currently none exist)
- RTL language support (not needed for en/zh-CN)
- Automated translation testing or CI checks

---

## Context & Research

### Relevant Code and Patterns

**Settings store** (`src/lib/stores/settings.ts`): Uses `@tauri-apps/plugin-store` with `getSetting`/`setSetting` key-value API. Can be extended with a `"language"` key.

**Svelte 5 Runes pattern**: The app uses `$state`, `$derived`, `$effect` throughout. The i18n store will use `$state` for reactivity.

**Component pattern**: All components use `<script lang="ts">` with Svelte 5 `$props()` and `$state()`. Strings are used directly in templates (e.g., `<button>Retry</button>`) or in script functions (e.g., `timeAgo()`).

**`toLocaleDateString("zh-CN")`** in `ReleasesList.svelte:38`: Hardcoded locale needs to be dynamic.

### Institutional Learnings

- No relevant learnings found in `docs/solutions/`.

### External References

- [Svelte 5 Runes documentation](https://svelte.dev/docs/svelte/what-are-runes) for `$state` reactivity pattern

---

## Key Technical Decisions

- **Custom lightweight i18n over a library**: A custom solution is chosen over `svelte-i18n`, `typesafe-i18n`, or similar because:
  - Only 2 languages (en, zh-CN) with clear path to add more
  - Simple string-by-key lookup covers most needs without library overhead
  - Svelte 5 `$state` provides reactive stores without library overhead
  - Zero additional dependencies keeps the Tauri bundle small
  - The pattern is simple enough that any developer can immediately understand and extend it
- **File must use `.svelte.ts` extension**: Svelte 5 runes (`$state`, `$derived`) require the compiler, which only processes `.svelte`, `.svelte.ts`, and `.svelte.js` files. The i18n store module must be `index.svelte.ts`, not `index.ts`.
- **Simple key-value interpolation for timeAgo**: The system supports optional `{param}` template variable substitution via `t(key, params)`. English plural forms (e.g., "1 day ago" vs "2 days ago") are handled via separate dictionary keys per form, avoiding a full pluralization system.
- **Static dictionary imports**: All dictionaries are statically imported during module initialization and stored in a `Record<string, TranslationDict>` map. Adding a new language means creating a new file and registering it in the map.
- **Language key namespace in plugin-store**: The language preference is stored under the key `"i18n:language"` to avoid collision with other settings.

- **Type-safe translation keys**: Translation dictionaries will share a TypeScript interface so missing keys cause compile-time errors.

- **Store pattern**: A `locale` `$state` store + a `$derived` translation function will make all components automatically re-render when language changes.

- **Language config stored in Tauri plugin-store**: Reuses the existing `settings.ts` store with a `"i18n:language"` key (namespaced to avoid collision).

---

## Open Questions

### Resolved During Planning

- **Where should the language switcher live?** Settings page — it's a user preference. This keeps the Sidebar clean and groups all configuration in one place.
- **How to handle date formatting?** Use `toLocaleDateString` with the current locale from the i18n store, replacing the hardcoded `"zh-CN"` in `ReleasesList.svelte`.

### Deferred to Implementation

- **Exact file structure for translation dictionaries**: Defined during implementation (see U1). The interface may be adjusted if ergonomic issues surface.
- **Interpolation template syntax**: `{param}` substitution is the placeholder convention. Exact matching and edge cases (e.g., literal `{` character) handled during implementation.
- **Toast message translation pattern**: Dynamically generated toasts from `showToast()` call sites need auditing to determine which messages should use translation keys vs raw strings. This applies to cross-component toast invocations where the message is not inside a `.svelte` template but is generated imperatively.
- **localStorage as synchronous fallback**: Consider whether to also write language preference to `localStorage` for instant resolution on startup, following the existing `ghunter-theme` pattern.

---

## High-Level Technical Design

> *This illustrates the intended approach and is directional guidance for review, not implementation specification. The implementing agent should treat it as context, not code to reproduce.*

```
src/lib/i18n/
├── index.svelte.ts  # Reactive i18n store (export t() function, setLocale(), current locale)
├── en.ts            # English dictionary
└── zh-CN.ts         # Chinese dictionary
```

**Data flow:**

```
settings.ts (persisted "language" key)
    ↓
i18n store (loads locale on init, exposes reactive $state)
    ↓
Components call t("key.name") — returns the translated string
    ↓
When language changes, store updates $state → all components re-render
```

**Type system:**

```typescript
interface TranslationDict {
  sidebar: {
    search: string;
    favorites: string;
    history: string;
    settings: string;
  };
  search: {
    placeholder: string;
    loadMore: string;
    noResults: string;
    emptyPrompt: string;
    rateLimitError: string;
    networkError: string;
    loadMoreFailed: string;
  };
  // ... more sections
}
```

**Usage in components:**

```svelte
<script lang="ts">
  import { t } from "../i18n/index.svelte";
</script>

<button>{t("detail.back")}</button>
```

---

## Implementation Units

- U1. **[Create i18n foundation]**

**Goal:** Create the core i18n system: translation dictionaries, TypeScript types, and the reactive store.

**Requirements:** R1, R2, R3, R4

**Dependencies:** None

**Files:**
- Create: `src/lib/i18n/index.svelte.ts`
- Create: `src/lib/i18n/en.ts`
- Create: `src/lib/i18n/zh-CN.ts`

**Approach:**
- Define a `TranslationDict` interface in `index.svelte.ts` with a nested key structure and dot-notation traversal covering all UI strings
- `en.ts` exports a `TranslationDict` with all English strings
- `zh-CN.ts` exports a `TranslationDict` with all Chinese translations
- The i18n store in `index.ts`:
  - Uses Svelte 5 `$state` for the current `locale` and `dictionary` (note: `.svelte.ts` extension is required for the Svelte compiler to process runes — plain `.ts` will not work)
  - Both dictionaries are statically imported during module init and stored in a `Record<string, TranslationDict>` map
  - Loads saved locale from settings store on init (defaulting to `"en"`)
  - Exports a `t(key: string): string` function that traverses the dictionary (e.g., `t("sidebar.search")`). Supports optional `Record<string, string | number>` interpolation params for template strings (e.g., `t("time.daysAgo", { days: 5 })` → renders `"{days} days ago"` with the `{days}` placeholder replaced)
  - Exports `setLocale(locale: string)` that saves to settings store and updates reactive state
  - Exports a reactive `currentLocale` for date formatting
- The `t()` function should split the key by dots and traverse the dict, returning a fallback string or the key itself if not found

**Patterns to follow:**
- Settings persistence pattern from `src/lib/stores/settings.ts`

**Test scenarios:**
- Happy path: `t("sidebar.search")` returns "Search" for English, "搜索" for Chinese
- Edge case: `t("nonexistent.key")` returns fallback string gracefully (e.g., the key itself or "??")
- Edge case: missing key in zh-CN dictionary falls back to English
- State: setting locale to "zh-CN" updates the reactive dictionary
- Persistence: setting locale saves to store, reloading reads saved value

**Verification:**
- `src/lib/i18n/` directory exists with 3 files
- Importing `{ t, setLocale, currentLocale }` from `../i18n` works
- `t("key")` returns correct strings for both languages
- Language persists across simulated reload

---

- U2. **[Add language switcher to Settings page]**

**Goal:** Add a dropdown or toggle on the Settings page to switch between English and Chinese.

**Requirements:** R6

**Dependencies:** U1

**Files:**
- Modify: `src/lib/pages/SettingsPage.svelte`
- Modify: `src/lib/stores/settings.ts` (if store keys need to be exported differently — likely no changes needed)

**Approach:**
- Add a language selector section below the existing settings sections
- Use a `<select>` dropdown with options "English" / "中文"
- On change, call `setLocale("en")` or `setLocale("zh-CN")`
- The heading and labels in this section use `t()` calls with keys seeded in the dictionary from U1 (e.g., `t("settings.language")`, `t("settings.languageEn")`, `t("settings.languageZh")`)
- After switching language, show a toast notification: `showToast(t("settings.languageSwitched"), "success")`

**Patterns to follow:**
- Existing Settings page layout pattern (section with label + input)
- The save behavior on change should be immediate (no "Save" button needed)

**Test scenarios:**
- Happy path: selecting "中文" from dropdown triggers language switch immediately
- State: dropdown reflects the current language on page load
- Persistence: switching language, then reloading the app, shows the correct language selected
- Edge case: dropdown should show labels that are readable regardless of current language (hardcoded "English" / "中文" in the option labels, not translated)

**Verification:**
- Language dropdown renders on Settings page
- Switching language immediately updates the UI
- Refreshing the app preserves the language choice

---

- U3. **[Translate Sidebar and Toast components]**

**Goal:** Replace hardcoded strings in `Sidebar.svelte` and `Toast.svelte` with `t()` calls.

**Requirements:** R1, R5

**Dependencies:** U1

**Files:**
- Modify: `src/lib/components/Sidebar.svelte`
- Modify: `src/lib/components/Toast.svelte`

**Approach:**
- import `{ t }` from `../i18n/index.svelte` in both components
- **Critical: Convert the `tabs` array in Sidebar from `const` to `$derived`** — the current `const tabs` array is evaluated once at component init and would not update when language changes. Wrap it in `$derived` so Svelte 5 tracks the `$state` dependency and re-renders labels when the locale switches.
- Replace nav labels (`"Search"`, `"Favorites"`, `"History"`, `"Settings"`) with `t("sidebar.search")` etc.
- Replace `aria-label` strings: `"Main navigation"` → `t("sidebar.navAriaLabel")`, `"Switch to light mode"` / `"Switch to dark mode"` → switch based on theme logic
- Toast dismiss `aria-label`: `"Dismiss"` → `t("common.dismiss")`

**Test scenarios:**
- Happy path: Sidebar shows correct nav labels for each language
- Happy path: Toast dismiss aria-label is localized
- State: switching language updates sidebar labels without page reload
- Edge case: theme toggle aria-label reflects both current theme AND correct language

**Verification:**
- Sidebar labels update reactively on language switch
- Toast dismiss button has localized aria-label

---

- U4. **[Translate SearchPage]**

**Goal:** Replace all hardcoded strings in `SearchPage.svelte` with `t()` calls.

**Requirements:** R1, R5

**Dependencies:** U1

**Files:**
- Modify: `src/lib/pages/SearchPage.svelte`
- Modify: `src/lib/pages/SearchResultCard.svelte`

**Approach:**
- Import `{ t }` from `../i18n`
- Replace `placeholder="Search GitHub projects..."` with bind: `{t("search.placeholder")}`
- Replace error messages: rate limit, network error, load more failed
- Replace empty state messages: "No repositories found", "Enter a keyword..."
- Replace "Load more" button text
- Replace `aria-label` strings on SearchResultCard's favorite toggle: `"Add to favorites"` / `"Remove from favorites"` with `t()` calls based on current state (accessibility, nice-to-have — these have no visible impact)

**Test scenarios:**
- Happy path: placeholder, empty states, and errors render in correct language
- Happy path: SearchResultCard favorite toggle has correct aria-label for each language and state
- State: switching language while on SearchPage updates texts reactively
- Edge case: error messages show in correct language when they appear
- Edge case: if language is switched while an error is visible, the error should update to show the new language (store error type identifiers rather than pre-rendered strings, and use `$derived` to re-evaluate `t()` when locale changes)

**Verification:**
- All user-facing strings on SearchPage and SearchResultCard come from translation dictionary

---

- U5. **[Translate FavoritesPage and HistoryPage]**

**Goal:** Replace hardcoded strings in `FavoritesPage.svelte` and `HistoryPage.svelte`.

**Requirements:** R1, R5

**Dependencies:** U1

**Files:**
- Modify: `src/lib/pages/FavoritesPage.svelte`
- Modify: `src/lib/pages/HistoryPage.svelte`

**Approach:**
- FavoritesPage: Replace heading `"Favorites"`, empty state message
- HistoryPage: Replace heading `"History"`, "Clear History" button, empty state message

**Test scenarios:**
- Happy path: headings and empty states are translated correctly
- Happy path: "Clear History" button text is translated

**Verification:**
- All user-facing strings on both pages come from translation dictionary

---

- U7. **[Translate SettingsPage]**

**Goal:** Replace hardcoded strings in `SettingsPage.svelte` with `t()` calls.

**Requirements:** R1, R5

**Dependencies:** U1

**Files:**
- Modify: `src/lib/pages/SettingsPage.svelte`

**Approach:**
- Replace heading `"Settings"`, labels (`"GitHub Token (optional)"`, `"Download Directory"`), placeholders (`"github_pat_..."`, `"~/Downloads"`), help text (`"Without a token..."`), status text (`"Token configured"`, `"Saved"`), and button text (`"Browse"`)

**Test scenarios:**
- Happy path: all labels, placeholders, help text, and status messages translate correctly
- State: switching language updates all elements reactively

**Verification:**
- All user-facing strings on Settings page come from translation dictionary

---

- U8. **[Translate DetailPage]**

**Goal:** Replace all hardcoded strings in `DetailPage.svelte`.

**Requirements:** R1, R5, R8

**Dependencies:** U1

**Files:**
- Modify: `src/lib/pages/DetailPage.svelte`

**Approach:**
- Replace `aria-label` "Back" with `t("detail.back")`
- Replace favorite button `aria-label` with `t()` calls based on state
- Replace "stars", "forks", "issues" labels with `t("detail.stars")` etc.
- Replace "View on GitHub →" with `t("detail.viewOnGitHub")`
- Replace tab labels "README" and "Releases" with `t("detail.tabReadme")`, `t("detail.tabReleases")`
- Replace "No README available" with `t("detail.noReadme")`
- Refactor `timeAgo()` to accept a locale parameter and use the translation dictionary for time words ("today", "yesterday", "days ago", "months ago", "years ago") — e.g., `t("time.today")`, `t("time.daysAgo", { days: 5 })`. Note: since `t()` is called inside a function used in templates, Svelte 5's dependency tracking handles reactivity automatically. Use separate singular and plural keys in English (e.g., `time.dayAgo`, `time.daysAgo`). Chinese uses a single form without plural distinction.

**Test scenarios:**
- Happy path: all labels, tabs, aria-labels translate correctly
- Happy path: timeAgo strings are in correct language
- State: switching language updates all elements reactively including timeAgo output
- Edge case: timeAgo with variable counts (e.g., "1 day ago" vs "2 days ago") handles Chinese which has no plural distinction

**Verification:**
- All user-facing strings and time labels on DetailPage come from translation dictionary

---

- U9. **[Translate ReleasesList and ErrorState]**

**Goal:** Replace hardcoded strings in `ReleasesList.svelte` and `ErrorState.svelte`.

**Requirements:** R1, R5, R8

**Dependencies:** U1

**Files:**
- Modify: `src/lib/pages/ReleasesList.svelte`
- Modify: `src/lib/pages/ErrorState.svelte`

**Approach:**
- ReleasesList: Replace "No releases found", "Retry", "Downloaded", "Download" with `t()` calls
- Replace `toLocaleDateString("zh-CN")` dynamic locale using the `currentLocale` from the i18n store
- ErrorState: Replace "Retry" button text with `t("common.retry")`

**Test scenarios:**
- Happy path: release status labels translate correctly
- Happy path: date format follows the selected language locale
- State: switching language updates date format reactively

**Verification:**
- All user-facing strings and date formats on ReleasesList and ErrorState come from translation dictionary

---

- U10. **[Update App.svelte and index.html for dynamic locale]**

**Goal:** Make the `<html lang="...">` attribute dynamic based on the selected language. Also verify ReadmeViewer's breadcrumb (`{repoName}/README.md`) is fine in both languages as-is (likely unchanged since it's a code/file path).

**Requirements:** R7

**Dependencies:** U1

**Files:**
- Modify: `src/App.svelte`
- Modify: `index.html`

**Approach:**
- In `App.svelte`: Add an `$effect` that watches `currentLocale` and sets `document.documentElement.lang` accordingly
- In `index.html`: Keep `lang="en"` as the static default (the dynamic update happens client-side in App.svelte)

**Test scenarios:**
- Happy path: `<html lang="en">` on load, updates to `<html lang="zh-CN">` when switched
- Edge case: switching back to English updates `lang` attribute correctly

**Verification:**
- Browser's lang attribute reflects the selected language

---

## System-Wide Impact

- **Interaction graph:** The i18n store is imported across 10+ components. Changing the store's API will require updating all consumers.
- **Error propagation:** The `t()` function should never throw — missing keys should return a visible fallback string (e.g., `"??key.name??"`) so the developer can spot them during development.
- **State lifecycle risks:** The i18n store initializes language from the persisted settings store, which is async. Components that use `t()` must handle the brief period before the store is initialized (default to English). To avoid a visible flash of English content on startup when the saved locale is zh-CN, use a brief loading gate in `App.svelte` (e.g., `{#if localeReady}` around the main layout) or a synchronous `localStorage` fallback for instant locale resolution.
- **Integration coverage:** All component translations should be verified together to ensure the full user flow (Search → Detail → Download) works in both languages without mixed-language output.
- **Unchanged invariants:** Console.log messages in `client.ts` remain in English (developer-facing). The Rust backend strings remain unchanged.

---

## Risks & Dependencies

| Risk | Mitigation |
|------|------------|
| Translation store init race with components | Default to English synchronously, update async when persisted locale loads. Consider localStorage fallback for instant locale resolution. |
| Missing translation keys surface as raw strings | Use descriptive fallback like `"??key.name??"` so missing keys are obvious |
| Svelte 5 `$state` reactivity doesn't work in plain `.ts` | Use `.svelte.ts` extension for the i18n store module |
| `const tabs` in Sidebar not reactive to language change | Convert `tabs` to `$derived` so Svelte 5 tracks the `t()` dependency |
| Error messages stored as plain strings won't react to locale switch | Store error type identifiers instead of pre-rendered strings; derive display text reactively |
| Settings store file corruption loses language preference | Wrap store load in try/catch defaulting to "en". Consider localStorage as synchronous backup |

---

## Sources & References

- Existing patterns: `src/lib/stores/settings.ts` — Tauri plugin-store usage
- Component location reference: `src/lib/pages/` and `src/lib/components/` for all files to modify
- Date formatting: `ReleasesList.svelte:38` — existing `toLocaleDateString` call
