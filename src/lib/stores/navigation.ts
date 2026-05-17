import { writable } from "svelte/store";
import type { Repo } from "../adapters/types";

export const selectedDetailRepo = writable<Repo | null>(null);

export function setSelectedDetailRepo(repo: Repo) {
  selectedDetailRepo.set(repo);
}

export function clearSelectedDetailRepo() {
  selectedDetailRepo.set(null);
}

let backHandler: (() => void) | null = null;

export function setBackHandler(handler: (() => void) | null) {
  backHandler = handler;
}

export function goBack() {
  backHandler?.();
}

export function hasBackHandler(): boolean {
  return backHandler !== null;
}
