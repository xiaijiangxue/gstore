import { invoke } from "@tauri-apps/api/core";
import { homeDir } from "@tauri-apps/api/path";
import { listen } from "@tauri-apps/api/event";
import { getSetting } from "./stores/settings";
import { addDownloadRecord } from "./db/downloads";
import { updateProgress, completeDownload, failDownload, startDownload } from "./stores/downloads";

let listenersReady = false;

function ensureEventListeners() {
  if (listenersReady) return;
  listenersReady = true;
  try {
    const unlisten = listen("download:progress", (event) => {
      const payload = event.payload;
      updateProgress(payload.asset_url, payload.progress, payload.total);
    });
    return unlisten;
  } catch {
    // Outside Tauri (browser dev mode) — no progress events, but invoke still works.
  }
}

async function resolvePath(path: string): Promise<string> {
  if (path.startsWith("~")) {
    const home = await homeDir();
    return path.replace("~", home);
  }
  return path;
}

export async function downloadAsset(
  assetUrl: string,
  assetName: string,
  version: string,
  repoId: number,
  repoFullName: string
): Promise<void> {
  // Must call startDownload BEFORE any async work so the UI reacts immediately
  // even if the download setup fails.
  startDownload({
    assetUrl,
    assetName,
    version,
    progress: 0,
    total: 0,
    status: "downloading",
  });

  ensureEventListeners();

  try {
    const saveDir = await resolvePath(
      (await getSetting("downloadDir")) || "~/Downloads"
    );

    const filePath = await invoke("download_asset", {
      assetUrl,
      fileName: assetName,
      saveDir,
      repoId,
      repoFullName,
      version,
    });

    await addDownloadRecord({
      repo_id: repoId,
      repo_full_name: repoFullName,
      version,
      asset_name: assetName,
      file_path: filePath,
    });

    completeDownload(assetUrl);
  } catch (e) {
    failDownload(assetUrl, String(e));
    throw e;
  }
}
