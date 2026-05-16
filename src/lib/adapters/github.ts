import type { SourceAdapter, Repo, Release, ReleaseAsset, SearchResults, SearchFilters, HealthResult } from "./types";
import type { GitHubRepo, GitHubRelease, GitHubReleaseAsset, GitHubReadme, SearchResult } from "../github/types";
import { githubFetch, GitHubError } from "../github/client";
import { searchRepositories } from "../github/search";
import { getRepo as gitHubGetRepo } from "../github/repo";
import { getReleases as gitHubGetReleases } from "../github/releases";
import { getReadme as gitHubGetReadme } from "../github/readme";
import { checkTokenHealth } from "../github/health";

function mapRepo(r: GitHubRepo, source: "github"): Repo {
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
    license: r.license ? { spdx_id: r.license.spdx_id } : null,
    html_url: r.html_url,
    updated_at: r.updated_at,
    default_branch: r.default_branch,
    source,
  };
}

function mapRelease(r: GitHubRelease, source: "github"): Release {
  return {
    id: r.id,
    tag_name: r.tag_name,
    name: r.name,
    body: r.body,
    published_at: r.published_at,
    html_url: r.html_url,
    assets: (r.assets ?? []).map(mapAsset),
    source,
  };
}

function mapAsset(a: GitHubReleaseAsset): ReleaseAsset {
  return {
    id: a.id,
    name: a.name,
    size: a.size,
    browser_download_url: a.browser_download_url,
    content_type: a.content_type,
  };
}

export class GitHubAdapter implements SourceAdapter {
  readonly source = "github" as const;

  async search(query: string, page: number = 1, filters?: SearchFilters): Promise<SearchResults> {
    const result = await searchRepositories(query, page, filters as any);
    return {
      items: result.items.map((r) => mapRepo(r, "github")),
      total_count: result.total_count,
    };
  }

  async getRepo(owner: string, repo: string): Promise<Repo> {
    const raw = await gitHubGetRepo(owner, repo);
    return mapRepo(raw, "github");
  }

  async getReleases(owner: string, repo: string, page: number = 1): Promise<Release[]> {
    const raw = await gitHubGetReleases(owner, repo, page);
    return raw.map((r) => mapRelease(r, "github"));
  }

  async getReadme(owner: string, repo: string, defaultBranch?: string): Promise<string | null> {
    return gitHubGetReadme(owner, repo, defaultBranch);
  }

  async testConnection(token?: string): Promise<HealthResult> {
    return checkTokenHealth(token);
  }
}
