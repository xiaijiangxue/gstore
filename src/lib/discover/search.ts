import type { Repo, Source } from "../adapters/types";
import type { GitHubRepo, SearchResult } from "../github/types";
import { githubFetch } from "../github/client";
import type { DiscoverParams } from "./types";

function buildQualifiers(params: DiscoverParams): string {
  const parts: string[] = [];

  if (params.starsMin != null && params.starsMin > 0) {
    parts.push(`stars:>=${params.starsMin}`);
  }
  if (params.starsMax != null && params.starsMax < 999999) {
    parts.push(`stars:<=${params.starsMax}`);
  }

  if (params.language) {
    parts.push(`language:${params.language.toLowerCase()}`);
  }

  if (params.updatedRecency && params.updatedRecency !== "any") {
    const now = new Date();
    let cutoff: Date;
    switch (params.updatedRecency) {
      case "week":
        cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "month":
        cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case "6months":
        cutoff = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
        break;
      case "year":
        cutoff = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
    }
    const dateStr = cutoff!.toISOString().split("T")[0];
    parts.push(`pushed:>=${dateStr}`);
  }

  if (params.topics && params.topics.length > 0) {
    for (const topic of params.topics) {
      const t = topic.trim().toLowerCase();
      if (t) parts.push(`topic:${t}`);
    }
  }

  return parts.join("+");
}

function mapRepo(r: GitHubRepo, source: Source): Repo {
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

const PER_PAGE = 30;
const MAX_TOTAL = 1000;

/**
 * Fetch total_count for a discover rule set without fetching full results.
 * Uses per_page=1 to minimize response size.
 */
export async function countDiscoverResults(
  params: DiscoverParams
): Promise<number> {
  const qualifiers = buildQualifiers(params);
  const result = await githubFetch<SearchResult>(
    `/search/repositories?q=${encodeURIComponent(qualifiers)}&sort=stars&order=desc&per_page=1`
  );
  return result.total_count;
}

/**
 * Fetch a random page of results for a discover rule set.
 * totalCount should be the cached value from countDiscoverResults().
 * Returns a single page of items mapped to Repo[].
 */
export async function fetchRandomPage(
  params: DiscoverParams,
  totalCount: number
): Promise<{ items: Repo[]; total_count: number }> {
  const qualifiers = buildQualifiers(params);

  // Determine random page within capped range
  const maxPage = Math.min(Math.ceil(totalCount / PER_PAGE), Math.floor(MAX_TOTAL / PER_PAGE));
  const page = maxPage > 0 ? Math.floor(Math.random() * maxPage) + 1 : 1;

  const result = await githubFetch<SearchResult>(
    `/search/repositories?q=${encodeURIComponent(qualifiers)}&sort=stars&order=desc&page=${page}&per_page=${PER_PAGE}`
  );

  return {
    items: result.items.map((r) => mapRepo(r, params.source)),
    total_count: result.total_count,
  };
}

/**
 * Try fetching with topic qualifiers. If total < 50, retry without topics.
 */
export async function discoverWithTopicFallback(
  params: DiscoverParams
): Promise<{ items: Repo[]; total_count: number }> {
  const topicsPresent = params.topics && params.topics.length > 0;

  // First pass: with topics
  const total = await countDiscoverResults(params);
  const totalCapped = Math.min(total, MAX_TOTAL);
  const effectiveTotal = Math.max(totalCapped, 1);

  if (topicsPresent && total < 50) {
    // Fallback: retry without topics
    const relaxed: DiscoverParams = { ...params, topics: [] };
    const result = await fetchRandomPage(relaxed, effectiveTotal);
    return result;
  }

  return fetchRandomPage(params, effectiveTotal);
}
