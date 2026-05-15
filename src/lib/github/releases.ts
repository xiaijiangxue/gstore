import { githubFetch } from "./client";
import type { GitHubRelease } from "./types";

export async function getReleases(
  owner: string,
  repo: string,
  page: number = 1
): Promise<GitHubRelease[]> {
  return githubFetch<GitHubRelease[]>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?page=${page}&per_page=10`
  );
}
