import { fetch } from "@tauri-apps/plugin-http";
import { Store } from "@tauri-apps/plugin-store";

const BASE_URL = "https://api.github.com";

let settingsStore: Store | null = null;

async function getToken(): Promise<string | null> {
  if (!settingsStore) {
    settingsStore = await Store.load("settings.json");
  }
  return settingsStore.get<string>("token").then((v) => v ?? null);
}

export class GitHubError extends Error {
  constructor(
    message: string,
    public status: number,
    public isRateLimit: boolean = false
  ) {
    super(message);
    this.name = "GitHubError";
  }
}

async function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function githubFetch<T>(
  path: string
): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "GHunter/0.1",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const url = `${BASE_URL}${path}`;
  let response = await fetch(url, { headers });

  // Retry on 429/503 (rate limit / server error) up to 2 times
  let retries = 0;
  while ((response.status === 429 || response.status === 503) && retries < 2) {
    const retryAfter = parseInt(
      response.headers.get("Retry-After") || "2",
      10
    );
    await delay(retryAfter * 1000);
    response = await fetch(url, { headers });
    retries++;
  }

  // Rate limit warning
  const remaining = response.headers.get("X-RateLimit-Remaining");
  if (remaining && parseInt(remaining) < 10) {
    console.warn(
      `GitHub API rate limit low: ${remaining} remaining`
    );
  }

  if (!response.ok) {
    const isRateLimit = response.status === 403 || response.status === 429;
    const body = await response.text().catch(() => "");
    throw new GitHubError(
      body
        ? `GitHub API error: ${body.slice(0, 200)}`
        : `GitHub API error: ${response.status}`,
      response.status,
      isRateLimit
    );
  }

  return response.json();
}
