export type Source = "github" | "gitlab" | "gitee";

export interface RepoOwner {
  login: string;
  avatar_url: string;
  html_url?: string;
}

export interface RepoLicense {
  spdx_id: string;
}

export interface Repo {
  id: number;
  full_name: string;
  name: string;
  owner: RepoOwner;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  open_issues: number;
  topics: string[];
  license: RepoLicense | null;
  html_url: string;
  updated_at: string;
  default_branch?: string;
  source: Source;
}

export interface ReleaseAsset {
  id: number;
  name: string;
  size: number;
  browser_download_url: string;
  content_type?: string;
  auth?: { header: string; value: string };
}

export interface Release {
  id: number;
  tag_name: string;
  name: string | null;
  body: string | null;
  published_at: string;
  html_url: string;
  assets: ReleaseAsset[];
  source: Source;
}

export interface Readme {
  content: string;
  encoding: string;
  download_url: string | null;
}

export interface SearchResults {
  items: Repo[];
  total_count: number;
}

export interface HealthResult {
  login: string | null;
  rateLimitRemaining: number;
  error?: string;
}

export interface SearchFilters {
  language?: string;
  sort?: string;
  order?: "asc" | "desc";
}

export class SourceError extends Error {
  constructor(
    message: string,
    public source: Source,
    public status: number,
    public isRateLimit: boolean = false
  ) {
    super(message);
    this.name = "SourceError";
  }
}

export interface SourceAdapter {
  readonly source: Source;

  search(query: string, page?: number, filters?: SearchFilters): Promise<SearchResults>;

  getRepo(owner: string, repo: string): Promise<Repo>;

  getReleases(owner: string, repo: string, page?: number): Promise<Release[]>;

  getReadme(owner: string, repo: string, defaultBranch?: string): Promise<string | null>;

  testConnection(token?: string): Promise<HealthResult>;
}
