import { githubFetch } from "./client";
import type { GitHubRepo } from "./types";

export async function getStarredRepos(page: number = 1): Promise<GitHubRepo[]> {
  return githubFetch<GitHubRepo[]>(
    `/user/starred?page=${page}&per_page=100&sort=created&direction=desc`
  );
}
