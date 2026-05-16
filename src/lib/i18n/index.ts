import { writable, get } from "svelte/store";
import en from "./en";
import zhCN from "./zh-CN";
import { getSetting, setSetting } from "../stores/settings";

const dictionaries: Record<string, typeof en> = { en, "zh-CN": zhCN };

/** Svelte store for reactive locale. Use $localeStore in .svelte files for auto-subscription. */
export const localeStore = writable("en");

function lookup(locale: string, key: string, params?: Record<string, string | number>): string {
  const dict = dictionaries[locale] || dictionaries["en"];
  const parts = key.split(".");
  let current: unknown = dict;
  for (const part of parts) {
    if (current == null || typeof current !== "object") {
      return `??${key}??`;
    }
    current = (current as Record<string, unknown>)[part];
  }
  if (typeof current !== "string") {
    return `??${key}??`;
  }
  if (params) {
    return current.replace(/\{(\w+)\}/g, (_, k: string) =>
      String(params[k] ?? `{${k}}`)
    );
  }
  return current;
}

export function t(key: string, params?: Record<string, string | number>): string {
  return lookup(get(localeStore), key, params);
}

export function getLocale(): string {
  return get(localeStore);
}

export async function setLocale(localeCode: string) {
  if (dictionaries[localeCode]) {
    localeStore.set(localeCode);
    await setSetting("i18n:language", localeCode);
  }
}

export async function initLocale() {
  const saved = await getSetting("i18n:language");
  if (saved && dictionaries[saved]) {
    localeStore.set(saved);
  }
}
