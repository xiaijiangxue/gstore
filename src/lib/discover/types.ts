import type { Source } from "../adapters/types";

export interface DiscoverParams {
  language?: string;
  starsMin?: number;
  starsMax?: number;
  updatedRecency?: "week" | "month" | "6months" | "year" | "any";
  topics?: string[];
  source: Source;
}

export interface DiscoverPreset {
  id: string;
  name: string;
  params: DiscoverParams;
}
