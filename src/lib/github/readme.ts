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
  const escapedOwner = owner.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedRepo = repo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // Rewrite absolute GitHub blob URLs used in images to raw.githubusercontent.com
  // e.g. ![](https://github.com/owner/repo/blob/main/docs/img/pic.png)
  const githubBlobImgRe = new RegExp(
    `(!\\[.*?\\])\\(https://github\\.com/${escapedOwner}/${escapedRepo}/blob/[^/]+/(.*?)\\)`,
    "g"
  );
  content = content.replace(githubBlobImgRe, (_match, alt, path) => {
    return `${alt}(${rawBase}/${path})`;
  });

  // Rewrite relative image/asset URLs in markdown
  content = content.replace(
    /(!\[.*?\])\((?!https?:\/\/)(.*?)\)/g,
    (_match, alt, path) => {
      return `${alt}(${rawBase}/${path.replace(/^\.\//, "")})`;
    }
  );

  // Rewrite relative non-image links to GitHub
  content = content.replace(
    /\[([^\]]*)\]\((?!https?:\/\/)(.*?)\)/g,
    (_match, text, path) => {
      const cleanPath = path.replace(/^\.\//, "");
      if (cleanPath.endsWith(".md") || cleanPath.startsWith("#")) {
        return _match;
      }
      return `[${text}](${githubBase}/blob/${branch}/${cleanPath})`;
    }
  );

  // Rewrite src attributes in HTML <img> tags
  // Handles: relative paths, /-rooted paths, and GitHub blob URLs
  content = content.replace(
    /<img\s[^>]*?src="([^"]+)"[^>]*?\/?>/g,
    (_match, src) => {
      // Already an absolute URL to a different host — leave it
      if (src.startsWith("http://") || src.startsWith("https://")) {
        // GitHub blob URL for this repo — rewrite to raw
        const blobRe = new RegExp(
          `^https://github\\.com/${escapedOwner}/${escapedRepo}/blob/[^/]+/(.+)$`
        );
        const blobMatch = src.match(blobRe);
        if (blobMatch) {
          return _match.replace(src, `${rawBase}/${blobMatch[1]}`);
        }
        // Other absolute URL — leave as-is
        return _match;
      }
      // Relative or /-rooted path — rewrite to raw
      const relativePath = src.startsWith("/") ? src.slice(1) : src.replace(/^\.\//, "");
      return _match.replace(src, `${rawBase}/${relativePath}`);
    }
  );

  return content;
}
