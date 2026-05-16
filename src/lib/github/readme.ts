import { githubFetch } from "./client";
import type { GitHubReadme } from "./types";

export async function getReadme(
  owner: string,
  repo: string,
  defaultBranch?: string
): Promise<string | null> {
  try {
    const data = await githubFetch<GitHubReadme>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`
    );
    if (data.encoding === "base64") {
      const decoded = new TextDecoder("utf-8").decode(
        Uint8Array.from(atob(data.content), (c) => c.charCodeAt(0))
      );
      return rewriteReadmeUrls(decoded, owner, repo, defaultBranch);
    }
    return data.content;
  } catch {
    return null;
  }
}

function rewriteReadmeUrls(
  content: string,
  owner: string,
  repo: string,
  defaultBranch?: string
): string {
  const branch = defaultBranch || "HEAD";
  const rawBase = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}`;
  const githubBase = `https://github.com/${owner}/${repo}`;

  // Rewrite relative image/asset URLs in markdown
  return content.replace(
    /(!\[.*?\])\((?!https?:\/\/)(.*?)\)/g,
    (match, alt, path) => {
      return `${alt}(${rawBase}/${path.replace(/^\.\//, "")})`;
    }
  ).replace(
    /\[([^\]]*)\]\((?!https?:\/\/)(.*?)\)/g,
    (match, text, path) => {
      const cleanPath = path.replace(/^\.\//, "");
      if (
        cleanPath.endsWith(".md") ||
        cleanPath.startsWith("#")
      ) {
        return match;
      }
      return `[${text}](${githubBase}/blob/${branch}/${cleanPath})`;
    }
  );
}
