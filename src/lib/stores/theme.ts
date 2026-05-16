type Theme = "light" | "dark";
type Listener = (theme: Theme) => void;

let currentTheme: Theme = "dark";
let listeners: Set<Listener> = new Set();
let initialized = false;

async function loadPersisted(): Promise<Theme | null> {
  try {
    const { getSetting } = await import("./settings");
    const v = await getSetting("theme");
    if (v === "light" || v === "dark") return v;
  } catch { /* Tauri store not available (browser dev) */ }
  return null;
}

function persist(theme: Theme) {
  import("./settings").then(({ setSetting }) => setSetting("theme", theme));
}

function apply(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  listeners.forEach((fn) => fn(theme));
}

export async function initTheme() {
  if (initialized) return;
  initialized = true;
  const saved = await loadPersisted();
  currentTheme = saved ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  apply(currentTheme);
}

export function getTheme(): Theme {
  return currentTheme;
}

export function setTheme(theme: Theme) {
  currentTheme = theme;
  apply(theme);
  persist(theme);
}

export function toggleTheme() {
  setTheme(currentTheme === "dark" ? "light" : "dark");
}

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
