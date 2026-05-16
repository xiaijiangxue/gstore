export type { Source } from "./types";
import type { Source, SourceAdapter } from "./types";
import { GitHubAdapter } from "./github";
import { GitLabAdapter } from "./gitlab";
import { GiteeAdapter } from "./gitee";

const adapters = new Map<Source, SourceAdapter>();

export function getAdapter(source: Source): SourceAdapter {
  let instance = adapters.get(source);
  if (!instance) {
    switch (source) {
      case "github":
        instance = new GitHubAdapter();
        break;
      case "gitlab":
        instance = new GitLabAdapter();
        break;
      case "gitee":
        instance = new GiteeAdapter();
        break;
    }
    adapters.set(source, instance!);
  }
  return instance!;
}
