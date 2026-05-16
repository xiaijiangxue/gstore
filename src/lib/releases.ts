import type { GitHubReleaseAsset } from "./github/types";

type Platform = "macos" | "windows" | "linux";

interface PlatformMatchRules {
  extensions: string[];
  keywords: string[];
}

const PLATFORM_RULES: Record<Platform, PlatformMatchRules> = {
  macos: { extensions: [".dmg", ".app", ".pkg"], keywords: ["macos", "darwin", "osx"] },
  windows: { extensions: [".exe", ".msi"], keywords: ["windows", "win32", "win64", "win"] },
  linux: {
    extensions: [".appimage", ".deb", ".rpm"],
    keywords: ["linux", "ubuntu", "debian", "amd64", "x86_64"],
  },
};

export function findAssetForPlatform(
  assets: GitHubReleaseAsset[],
  platform: string
): GitHubReleaseAsset | null {
  const rules = PLATFORM_RULES[platform as Platform];
  if (!rules) return null;

  const name = (a: GitHubReleaseAsset) => a.name.toLowerCase();

  const byExtension = assets.filter((a) =>
    rules.extensions.some((ext) => name(a).endsWith(ext))
  );

  if (byExtension.length > 0) return byExtension[0];

  const byKeyword = assets.filter((a) =>
    rules.keywords.some((kw) => name(a).includes(kw))
  );

  if (byKeyword.length > 0) return byKeyword[0];

  return null;
}
