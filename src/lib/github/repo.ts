import { githubFetch } from "./client";
import type { GitHubRepo } from "./types";

export async function getRepo(owner: string, repo: string): Promise<GitHubRepo> {
  return githubFetch<GitHubRepo>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
}
