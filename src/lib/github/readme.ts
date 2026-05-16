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

  // Rewrite image src in HTML <img> and <source> tags
  // Handles: relative paths, /-rooted paths, and GitHub blob URLs
  function rewriteImgAttr(url: string): string {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      const blobRe = new RegExp(
        `^https://github\\.com/${escapedOwner}/${escapedRepo}/blob/[^/]+/(.+)$`
      );
      const m = url.match(blobRe);
      if (m) return `${rawBase}/${m[1]}`;
      return url;
    }
    const relativePath = url.startsWith("/") ? url.slice(1) : url.replace(/^\.\//, "");
    return `${rawBase}/${relativePath}`;
  }

  content = content.replace(
    /(<(?:img|source)\s[^>]*?)src="([^"]+)"/g,
    (_match, before, src) => {
      const rewritten = rewriteImgAttr(src);
      return rewritten === src ? _match : `${before}src="${rewritten}"`;
    }
  );

  content = content.replace(
    /(<source\s[^>]*?)srcset="([^"]+)"/g,
    (_match, before, srcset) => {
      const rewritten = rewriteImgAttr(srcset);
      return rewritten === srcset ? _match : `${before}srcset="${rewritten}"`;
    }
  );

  return content;
}
