import { githubFetch } from "./client";
import type { SearchResult } from "./types";

export async function searchRepositories(
  query: string,
  page: number = 1
): Promise<SearchResult> {
  if (!query.trim()) {
    return { items: [], total_count: 0 };
  }
  const encoded = encodeURIComponent(query.trim());
  return githubFetch<SearchResult>(
    `/search/repositories?q=${encoded}&page=${page}&per_page=30`
  );
}
