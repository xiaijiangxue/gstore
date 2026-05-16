import { invoke } from "@tauri-apps/api/core";
import { homeDir } from "@tauri-apps/api/path";
import { listen } from "@tauri-apps/api/event";
import { getSetting } from "./stores/settings";
import {
  upsertDownloadRecord,
} from "./db/downloads";
import {
  updateProgress,
  completeDownload,
  failDownload,
  startDownload,
  cancelDownload,
  getDownloads,
} from "./stores/downloads";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";

let listenersReady = false;

async function ensureEventListeners() {
  if (listenersReady) return;
  listenersReady = true;
  try {
    await listen("download:progress", (event) => {
      const payload = event.payload as { asset_url: string; progress: number; total: number };
      updateProgress(payload.asset_url, payload.progress, payload.total);
    });
    await listen("download:cancelled", (event) => {
      const payload = event.payload as { asset_url: string };
      cancelDownload(payload.asset_url);
    });
    await listen("download:complete", async (event) => {
      try {
        const payload = event.payload as { asset_url: string; file_path: string };
        const downloads = getDownloads();
        const dl = downloads.get(payload.asset_url);
        const fullName = dl?.repoFullName ?? "Unknown repo";
        const assetName = dl?.assetName ?? payload.asset_url.split("/").pop() ?? "Unknown asset";
        let granted = await isPermissionGranted();
        if (!granted) {
          const result = await requestPermission();
          granted = result === "granted";
        }
        if (granted) {
          sendNotification({
            title: `Download complete: ${fullName}`,
            body: `${assetName} has been downloaded.`,
          });
        }
      } catch (err) {
        console.warn("Failed to send download completion notification:", err);
      }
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
    repoId,
    repoFullName,
    progress: 0,
    total: 0,
    status: "downloading",
    updatedAt: new Date().toISOString(),
  });

  await ensureEventListeners();

  try {
    const saveDir = await resolvePath(
      (await getSetting("downloadDir")) || "~/Downloads"
    );

    const filePath = await invoke<string>("download_asset", {
      assetUrl,
      fileName: assetName,
      saveDir,
      repoId,
      repoFullName,
      version,
    });

    completeDownload(assetUrl, filePath as string);

    try {
      await upsertDownloadRecord({
        repo_id: repoId,
        repo_full_name: repoFullName,
        version,
        asset_name: assetName,
        asset_url: assetUrl,
        file_path: filePath,
        status: "completed",
      });
    } catch (persistError) {
      console.error("Failed to persist completed download:", persistError);
    }
  } catch (e) {
    const message = String(e);
    const status = message.toLowerCase().includes("cancel")
      ? "cancelled"
      : "failed";
    if (status === "cancelled") {
      cancelDownload(assetUrl);
    } else {
      failDownload(assetUrl, message);
    }

    try {
      await upsertDownloadRecord({
        repo_id: repoId,
        repo_full_name: repoFullName,
        version,
        asset_name: assetName,
        asset_url: assetUrl,
        file_path: null,
        status,
        error_message: status === "failed" ? message : "Download cancelled",
      });
    } catch (persistError) {
      console.error("Failed to persist terminal download state:", persistError);
    }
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

export async function revealDownloadInFileManager(filePath: string) {
  await invoke("reveal_download", { filePath });
}
