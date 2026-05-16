import type { SourceAdapter, Repo, Release, ReleaseAsset, SearchResults, SearchFilters, HealthResult } from "./types";
import { SourceError } from "./types";
import { fetch } from "@tauri-apps/plugin-http";
import { getSetting } from "../stores/settings";

const BASE = "https://gitee.com/api/v5";

async function getToken(): Promise<string | null> {
  return getSetting("giteeToken");
}

function buildUrl(path: string, token?: string): string {
  const separator = path.includes("?") ? "&" : "?";
  const t = token ?? undefined;
  const accessToken = t || "";
  return `${BASE}${path}${accessToken ? `${separator}access_token=${accessToken}` : ""}`;
}

async function giteeFetch<T>(path: string, token?: string): Promise<T> {
  const t = token ?? (await getToken());
  const url = buildUrl(path, t || undefined);
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "GHunter/0.1",
  };

  let response = await fetch(url, { headers });

  let retries = 0;
  while ((response.status === 429 || response.status === 503) && retries < 2) {
    const retryAfter = parseInt(
      response.headers.get("Retry-After") || "2",
      10
    );
    await new Promise((r) => setTimeout(r, retryAfter * 1000));
    response = await fetch(url, { headers });
    retries++;
  }

  if (!response.ok) {
    const isRL = response.status === 429;
    const body = await response.text().catch(() => "");
    throw new SourceError(
      body ? `Gitee API error: ${body.slice(0, 200)}` : `Gitee API error: ${response.status}`,
      "gitee",
      response.status,
      isRL
    );
  }

  return response.json();
}

interface GiteeRepo {
  id: number;
  full_name: string;
  name: string;
  owner: { login: string; avatar_url: string; html_url: string };
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  topics: string[];
  license: { name?: string } | null;
  html_url: string;
  updated_at: string;
  default_branch: string;
}

interface GiteeRelease {
  id: number;
  tag_name: string;
  name: string | null;
  body: string | null;
  published_at: string;
  html_url: string;
  assets: GiteeReleaseAsset[];
}

interface GiteeReleaseAsset {
  id: number;
  name: string;
  size: number;
  browser_download_url: string;
  upload_at?: string;
}

interface GiteeSearchResult {
  items: GiteeRepo[];
  total_count: number;
}

function mapRepo(r: GiteeRepo): Repo {
  return {
    id: r.id,
    full_name: r.full_name,
    name: r.name,
    owner: {
      login: r.owner.login,
      avatar_url: r.owner.avatar_url,
      html_url: r.owner.html_url,
    },
    description: r.description,
    language: r.language,
    stars: r.stargazers_count,
    forks: r.forks_count,
    open_issues: r.open_issues_count,
    topics: r.topics ?? [],
    license: r.license ? { spdx_id: r.license.name || "OTHER" } : null,
    html_url: r.html_url,
    updated_at: r.updated_at,
    default_branch: r.default_branch,
    source: "gitee",
  };
}

function mapRelease(r: GiteeRelease): Release {
  return {
    id: r.id,
    tag_name: r.tag_name,
    name: r.name,
    body: r.body,
    published_at: r.published_at,
    html_url: r.html_url,
    assets: (r.assets ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      size: a.size,
      browser_download_url: a.browser_download_url,
      content_type: "application/octet-stream",
    })),
    source: "gitee",
  };
}

const README_PATHS = [
  "/contents/README.md",
  "/contents/readme.md",
  "/contents/README.cn.md",
  "/contents/readme.cn.md",
  "/contents/README_CN.md",
];

export class GiteeAdapter implements SourceAdapter {
  readonly source = "gitee" as const;

  async search(query: string, page: number = 1, filters?: SearchFilters): Promise<SearchResults> {
    let q = encodeURIComponent(query.trim());
    if (filters?.language) {
      q += `+language:${encodeURIComponent(filters.language)}`;
    }
    let sortParam = "";
    if (filters?.sort) {
      sortParam = `&sort=${filters.sort}&order=${filters.order || "desc"}`;
    }
    const data = await giteeFetch<any>(
      `/search/repositories?q=${q}&page=${page}&per_page=30${sortParam}`
    );
    if (!data || typeof data !== "object") {
      return { items: [], total_count: 0 };
    }
    // Gitee API v5 returns { items, total_count }, but without auth may return { message } or flat array
    const items = Array.isArray(data.items) ? data.items : (Array.isArray(data) ? data : []);
    return {
      items: items.map(mapRepo),
      total_count: data.total_count ?? items.length,
    };
  }

  async getRepo(owner: string, repo: string): Promise<Repo> {
    const data = await giteeFetch<GiteeRepo>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
    return mapRepo(data);
  }

  async getReleases(owner: string, repo: string, page: number = 1): Promise<Release[]> {
    const data = await giteeFetch<GiteeRelease[]>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?page=${page}&per_page=10`
    );
    return data.map(mapRelease);
  }

  async getReadme(owner: string, repo: string): Promise<string | null> {
    for (const readmePath of README_PATHS) {
      try {
        const data = await giteeFetch<{ content: string; encoding: string; type: string }>(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${readmePath}`
        );
        if (data.type === "file" && data.encoding === "base64") {
          const decoded = new TextDecoder("utf-8").decode(
            Uint8Array.from(atob(data.content), (c) => c.charCodeAt(0))
          );
          return decoded;
        }
        if (data.type === "file") {
          return data.content;
        }
      } catch {
        continue;
      }
    }
    return null;
  }

  async testConnection(token?: string): Promise<HealthResult> {
    try {
      const t = token ?? (await getToken());
      const url = buildUrl("/user", t || undefined);
      const headers: Record<string, string> = {
        Accept: "application/json",
        "User-Agent": "GHunter/0.1",
      };
      const response = await fetch(url, { headers });
      if (!response.ok) {
        return { login: null, rateLimitRemaining: 0, error: `HTTP ${response.status}` };
      }
      const data = await response.json();
      return { login: data.login || data.name || "unknown", rateLimitRemaining: -1 };
    } catch (e: any) {
      return { login: null, rateLimitRemaining: 0, error: e.message || String(e) };
    }
  }
}
