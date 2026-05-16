import en from "./en";
import zhCN from "./zh-CN";
import { getSetting, setSetting } from "../stores/settings";

const dictionaries: Record<string, typeof en> = { en, "zh-CN": zhCN };

let _locale: string = "en";
const _listeners = new Set<() => void>();

export function subscribe(fn: () => void): () => void {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}

function notify() {
  _listeners.forEach((fn) => fn());
}

export function t(key: string, params?: Record<string, string | number>): string {
  const dict = dictionaries[_locale] || dictionaries["en"];
  const parts = key.split(".");
  let cur: unknown = dict;
  for (const part of parts) {
    if (cur == null || typeof cur !== "object") return `??${key}??`;
    cur = (cur as Record<string, unknown>)[part];
  }
  if (typeof cur !== "string") return `??${key}??`;
  if (params) {
    return cur.replace(/\{(\w+)\}/g, (_, k: string) =>
      String(params[k] ?? `{${k}}`)
    );
  }
  return cur;
}

export function getLocale(): string {
  return _locale;
}

export async function setLocale(localeCode: string) {
  if (!dictionaries[localeCode] || localeCode === _locale) return;
  _locale = localeCode;
  notify();
  await setSetting("i18n:language", localeCode);
}

export async function initLocale() {
  const saved = await getSetting("i18n:language");
  if (saved && dictionaries[saved] && saved !== _locale) {
    _locale = saved;
    notify();
  }
}
