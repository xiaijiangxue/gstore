import { Store } from "@tauri-apps/plugin-store";

let store: Store | null = null;

async function getStore(): Promise<Store> {
  if (!store) {
    store = await Store.load("settings.json");
  }
  return store;
}

export async function getSetting(key: string): Promise<string | null> {
  const s = await getStore();
  return s.get<string>(key).then((v) => v ?? null);
}

export async function setSetting(key: string, value: string): Promise<void> {
  const s = await getStore();
  await s.set(key, value);
  await s.save();
}
