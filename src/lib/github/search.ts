import { githubFetch } from "./client";
import type { SearchResult } from "./types";

export interface SearchFilters {
  language?: string;
  sort?: "stars" | "forks" | "updated" | "";
  order?: "asc" | "desc";
}

export async function searchRepositories(
  query: string,
  page: number = 1,
  filters: SearchFilters = {}
): Promise<SearchResult> {
  if (!query.trim()) {
    return { items: [], total_count: 0 };
  }

  let q = encodeURIComponent(query.trim());

  if (filters.language) {
    q += `+language:${encodeURIComponent(filters.language)}`;
  }

  let sortParam = "";
  if (filters.sort) {
    sortParam = `&sort=${filters.sort}&order=${filters.order || "desc"}`;
  }

  return githubFetch<SearchResult>(
    `/search/repositories?q=${q}&page=${page}&per_page=30${sortParam}`
  );
}
