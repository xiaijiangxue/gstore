import type { SourceAdapter, Repo, Release, ReleaseAsset, SearchResults, SearchFilters, HealthResult } from "./types";
import { SourceError } from "./types";
import { fetch } from "@tauri-apps/plugin-http";
import { getSetting } from "../stores/settings";

const BASE = "https://gitlab.com/api/v4";

async function getToken(): Promise<string | null> {
  return getSetting("gitlabToken");
}

async function gitlabFetch<T>(path: string, token?: string): Promise<T> {
  const t = token ?? (await getToken());
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "GHunter/0.1",
  };
  if (t) {
    headers["PRIVATE-TOKEN"] = t;
  }

  const url = `${BASE}${path}`;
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
      body ? `GitLab API error: ${body.slice(0, 200)}` : `GitLab API error: ${response.status}`,
      "gitlab",
      response.status,
      isRL
    );
  }

  return response.json();
}

interface GitLabProject {
  id: number;
  path_with_namespace: string;
  name: string;
  namespace: { path: string; avatar_url?: string };
  description: string | null;
  star_count: number;
  forks_count: number;
  open_issues_count: number;
  topics: string[];
  tag_list: string[];
  license?: { name?: string };
  web_url: string;
  last_activity_at: string;
  default_branch: string;
}

interface GitLabRelease {
  tag_name: string;
  name: string | null;
  description: string | null;
  released_at: string;
  _links?: { self?: string };
  assets?: {
    links?: { id: number; name: string; url: string; direct_asset_url?: string; link_type?: string }[];
    sources?: { format: string; url: string }[];
  };
}

interface GitLabProjectListItem {
  id: number;
  path_with_namespace: string;
  name: string;
  namespace: { path?: string; avatar_url?: string };
  description: string | null;
  star_count: number;
  forks_count: number;
  open_issues_count: number;
  topics?: string[];
  tag_list?: string[];
  web_url?: string;
  last_activity_at?: string;
  default_branch?: string;
  avatar_url?: string;
}

function encodePath(owner: string, repo: string): string {
  return encodeURIComponent(`${owner}/${repo}`);
}

function mapSearchItem(item: GitLabSearchResult): Repo {
  const parts = item.path_with_namespace.split("/");
  const owner = parts.length > 1 ? parts.slice(0, -1).join("/") : item.namespace?.path || parts[0];
  return {
    id: item.id,
    full_name: item.path_with_namespace,
    name: item.name,
    owner: {
      login: owner,
      avatar_url: item.avatar_url || "",
      html_url: `https://gitlab.com/${owner}`,
    },
    description: item.description,
    language: null,
    stars: item.star_count || 0,
    forks: item.forks_count || 0,
    open_issues: 0,
    topics: [...(item.topics ?? []), ...(item.tag_list ?? [])],
    license: null,
    html_url: item.web_url || `https://gitlab.com/${item.path_with_namespace}`,
    updated_at: item.last_activity_at || "",
    default_branch: item.default_branch,
    source: "gitlab",
  };
}

function mapRepoFromProject(p: GitLabProject): Repo {
  const parts = p.path_with_namespace.split("/");
  const owner = parts.length > 1 ? parts.slice(0, -1).join("/") : p.namespace?.path || parts[0];
  return {
    id: p.id,
    full_name: p.path_with_namespace,
    name: p.name,
    owner: {
      login: owner,
      avatar_url: p.namespace?.avatar_url || "",
      html_url: `https://gitlab.com/${owner}`,
    },
    description: p.description,
    language: null,
    stars: p.star_count,
    forks: p.forks_count,
    open_issues: p.open_issues_count,
    topics: [...(p.topics ?? []), ...(p.tag_list ?? [])],
    license: p.license ? { spdx_id: p.license.name || "OTHER" } : null,
    html_url: p.web_url,
    updated_at: p.last_activity_at,
    default_branch: p.default_branch || "HEAD",
    source: "gitlab",
  };
}

function mapRelease(r: GitLabRelease): Release {
  const assets: ReleaseAsset[] = [];
  const sourceUrls = r.assets?.sources ?? [];
  for (const s of sourceUrls) {
    assets.push({
      id: assets.length + 1,
      name: `source.${s.format}`,
      size: 0,
      browser_download_url: s.url,
      content_type: "application/octet-stream",
    });
  }
  const links = r.assets?.links ?? [];
  for (const link of links) {
    const downloadUrl = link.direct_asset_url || link.url;
    assets.push({
      id: 1000 + assets.length + 1,
      name: link.name,
      size: 0,
      browser_download_url: downloadUrl,
      content_type: "application/octet-stream",
    });
  }

  return {
    id: assets.length > 0 ? assets[0].id : 0,
    tag_name: r.tag_name,
    name: r.name,
    body: r.description,
    published_at: r.released_at,
    html_url: r._links?.self || "",
    assets,
    source: "gitlab",
  };
}

export class GitLabAdapter implements SourceAdapter {
  readonly source = "gitlab" as const;

  async search(query: string, page: number = 1): Promise<SearchResults> {
    const encoded = encodeURIComponent(query.trim());
    const data = await gitlabFetch<GitLabProjectListItem[]>(
      `/projects?search=${encoded}&page=${page}&per_page=30`
    );
    return {
      items: data.map((item) => ({
        id: item.id,
        full_name: item.path_with_namespace,
        name: item.name,
        owner: {
          login: item.path_with_namespace.split("/")[0],
          avatar_url: (item.namespace as any)?.avatar_url || item.avatar_url || "",
          html_url: `https://gitlab.com/${item.path_with_namespace.split("/")[0]}`,
        },
        description: item.description,
        language: null,
        stars: item.star_count || 0,
        forks: item.forks_count || 0,
        open_issues: item.open_issues_count || 0,
        topics: [...(item.topics ?? []), ...(item.tag_list ?? [])],
        license: null,
        html_url: item.web_url || `https://gitlab.com/${item.path_with_namespace}`,
        updated_at: item.last_activity_at || "",
        default_branch: item.default_branch,
        source: "gitlab" as const,
      })),
      total_count: data.length === 30 ? -1 : data.length,
    };
  }

  async getRepo(owner: string, repo: string): Promise<Repo> {
    const path = encodePath(owner, repo);
    const data = await gitlabFetch<GitLabProject>(`/projects/${path}`);
    return mapRepoFromProject(data);
  }

  async getReleases(owner: string, repo: string, page: number = 1): Promise<Release[]> {
    const path = encodePath(owner, repo);
    const data = await gitlabFetch<GitLabRelease[]>(
      `/projects/${path}/releases?page=${page}&per_page=10`
    );
    return data.map(mapRelease);
  }

  async getReadme(owner: string, repo: string): Promise<string | null> {
    try {
      const path = encodePath(owner, repo);
      const data = await gitlabFetch<{ content: string; encoding: string }>(
        `/projects/${path}/readme`
      );
      if (data.encoding === "base64") {
        const decoded = new TextDecoder("utf-8").decode(
          Uint8Array.from(atob(data.content), (c) => c.charCodeAt(0))
        );
        return decoded;
      }
      return data.content;
    } catch {
      return null;
    }
  }

  async testConnection(token?: string): Promise<HealthResult> {
    try {
      const t = token ?? (await getToken());
      const headers: Record<string, string> = {
        Accept: "application/json",
        "User-Agent": "GHunter/0.1",
      };
      if (t) {
        headers["PRIVATE-TOKEN"] = t;
      }
      const response = await fetch(`${BASE}/user`, { headers });
      if (!response.ok) {
        return { login: null, rateLimitRemaining: 0, error: `HTTP ${response.status}` };
      }
      const data = await response.json();
      return { login: data.username || data.login || "unknown", rateLimitRemaining: -1 };
    } catch (e: any) {
      return { login: null, rateLimitRemaining: 0, error: e.message || String(e) };
    }
  }
}
