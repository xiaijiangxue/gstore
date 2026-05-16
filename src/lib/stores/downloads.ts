export interface DownloadState {
  recordId?: number;
  assetUrl: string;
  assetName: string;
  version: string;
  repoId: number;
  repoFullName: string;
  progress: number;
  total: number;
  status: "idle" | "downloading" | "cancelled" | "completed" | "failed";
  errorMessage?: string;
  filePath?: string | null;
  updatedAt: string;
}

let downloads: Map<string, DownloadState> = new Map();
let listeners: Set<() => void> = new Set();
let hydrated = false;
let hydrationPromise: Promise<void> | null = null;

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
    downloads.set(assetUrl, {
      ...current,
      progress,
      total,
      status: "downloading",
      updatedAt: new Date().toISOString(),
    });
    notify();
  }
}

export function completeDownload(assetUrl: string, filePath?: string | null) {
  const current = downloads.get(assetUrl);
  if (current) {
    downloads.set(assetUrl, {
      ...current,
      status: "completed",
      progress: current.total,
      filePath: filePath ?? current.filePath ?? null,
      updatedAt: new Date().toISOString(),
    });
    notify();
  }
}

export function failDownload(assetUrl: string, errorMessage: string) {
  const current = downloads.get(assetUrl);
  if (current) {
    downloads.set(assetUrl, {
      ...current,
      status: "failed",
      errorMessage,
      updatedAt: new Date().toISOString(),
    });
    notify();
  }
}

export function cancelDownload(assetUrl: string) {
  const current = downloads.get(assetUrl);
  if (current) {
    downloads.set(assetUrl, {
      ...current,
      status: "cancelled",
      errorMessage: "Download cancelled",
      updatedAt: new Date().toISOString(),
    });
    notify();
  }
}

export function resetDownload(assetUrl: string) {
  downloads.delete(assetUrl);
  notify();
}

export function removeHistoryDownload(assetUrl: string) {
  const current = downloads.get(assetUrl);
  if (current && current.status !== "downloading") {
    downloads.delete(assetUrl);
    notify();
  }
}

export function clearHistoryDownloads() {
  const next = new Map<string, DownloadState>();
  for (const [assetUrl, state] of downloads) {
    if (state.status === "downloading") {
      next.set(assetUrl, state);
    }
  }
  downloads = next;
  notify();
}

export async function initDownloads() {
  if (hydrated) return;
  if (!hydrationPromise) {
    hydrationPromise = (async () => {
      const { getDownloadHistory } = await import("../db/downloads");
      const records = await getDownloadHistory();
      const next = new Map<string, DownloadState>();
      for (const record of records) {
        const assetUrl = record.asset_url || `legacy:${record.id}`;
        next.set(assetUrl, {
          recordId: record.id,
          assetUrl,
          assetName: record.asset_name,
          version: record.version,
          repoId: record.repo_id,
          repoFullName: record.repo_full_name,
          progress: 0,
          total: 0,
          status:
            record.status === "failed"
              ? "failed"
              : record.status === "cancelled"
                ? "cancelled"
                : "completed",
          errorMessage: record.error_message ?? undefined,
          filePath: record.file_path,
          updatedAt: record.downloaded_at,
        });
      }
      downloads = new Map([...next, ...downloads]);
      hydrated = true;
      notify();
    })().catch((err) => {
      hydrationPromise = null;
      throw err;
    });
  }
  await hydrationPromise;
}
