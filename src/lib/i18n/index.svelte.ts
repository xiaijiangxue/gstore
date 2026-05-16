import en from "./en";
import zhCN from "./zh-CN";
import { getSetting, setSetting } from "../stores/settings";

const dictionaries: Record<string, typeof en> = {
  en,
  "zh-CN": zhCN,
};

let locale = $state("en");

function getDict() {
  return dictionaries[locale] || dictionaries["en"];
}

export function t(key: string, params?: Record<string, string | number>): string {
  const parts = key.split(".");
  let current: unknown = getDict();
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

export function getLocale(): string {
  return locale;
}

export async function setLocale(localeCode: string) {
  if (dictionaries[localeCode]) {
    locale = localeCode;
    await setSetting("i18n:language", localeCode);
  }
}

export async function initLocale() {
  const saved = await getSetting("i18n:language");
  if (saved && dictionaries[saved]) {
    locale = saved;
  }
}
