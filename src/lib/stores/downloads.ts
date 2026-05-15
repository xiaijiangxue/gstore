export interface DownloadState {
  assetUrl: string;
  assetName: string;
  version: string;
  progress: number;
  total: number;
  status: "idle" | "downloading" | "completed" | "error";
  errorMessage?: string;
}

let downloads: Map<string, DownloadState> = new Map();
let listeners: Set<() => void> = new Set();

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  listeners.forEach((fn) => fn());
}

export function getDownloads(): Map<string, DownloadState> {
  return downloads;
}

export function startDownload(state: DownloadState) {
  downloads.set(state.assetUrl, state);
  notify();
}

export function updateProgress(assetUrl: string, progress: number, total: number) {
  const current = downloads.get(assetUrl);
  if (current) {
    current.progress = progress;
    current.total = total;
    current.status = "downloading";
    notify();
  }
}

export function completeDownload(assetUrl: string) {
  const current = downloads.get(assetUrl);
  if (current) {
    current.status = "completed";
    current.progress = current.total;
    notify();
  }
}

export function failDownload(assetUrl: string, error: string) {
  const current = downloads.get(assetUrl);
  if (current) {
    current.status = "error";
    current.errorMessage = error;
    notify();
  }
}

export function resetDownload(assetUrl: string) {
  downloads.delete(assetUrl);
  notify();
}
