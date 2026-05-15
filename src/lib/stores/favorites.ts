import { getFavorites, addFavorite, removeFavorite } from "../db/favorites";
import type { Favorite } from "../db/favorites";

let cache: Favorite[] | null = null;
let callbacks: Set<() => void> = new Set();

export function subscribe(cb: () => void) {
  callbacks.add(cb);
  return () => callbacks.delete(cb);
}

function notify() {
  cache = null;
  callbacks.forEach((cb) => cb());
}

export async function loadFavorites(): Promise<Favorite[]> {
  if (!cache) {
    cache = await getFavorites();
  }
  return cache;
}

export async function toggleFavorite(
  repoId: number,
  input: {
    full_name: string;
    owner: string;
    avatar_url?: string;
    description?: string;
    language?: string;
    stars?: number;
    html_url?: string;
  }
): Promise<boolean> {
  const existing = cache?.find((f) => f.repo_id === repoId);
  if (existing) {
    await removeFavorite(repoId);
    notify();
    return false;
  } else {
    await addFavorite({ repo_id: repoId, ...input });
    notify();
    return true;
  }
}
