import { invoke } from "@tauri-apps/api/core";
import { homeDir } from "@tauri-apps/api/path";
import { listen } from "@tauri-apps/api/event";
import { getSetting } from "./stores/settings";
import { addDownloadRecord } from "./db/downloads";
import { updateProgress, completeDownload, failDownload, startDownload, cancelDownload } from "./stores/downloads";

let listenersReady = false;

function ensureEventListeners() {
  if (listenersReady) return;
  listenersReady = true;
  try {
    listen("download:progress", (event) => {
      const payload = event.payload as { asset_url: string; progress: number; total: number };
      updateProgress(payload.asset_url, payload.progress, payload.total);
    });
    listen("download:cancelled", (event) => {
      const payload = event.payload as { asset_url: string };
      cancelDownload(payload.asset_url);
    });
  } catch {
    // Outside Tauri (browser dev mode)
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

export async function cancelAssetDownload(assetUrl: string) {
  try {
    await invoke("cancel_download", { assetUrl });
  } catch {
    // Command may fail if download already finished, that's fine
  }
}
