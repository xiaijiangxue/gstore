import { invoke } from "@tauri-apps/api/core";
import { getSetting } from "./stores/settings";
import { addDownloadRecord } from "./db/downloads";
import { updateProgress, completeDownload, failDownload, startDownload } from "./stores/downloads";

export async function downloadAsset(
  assetUrl: string,
  assetName: string,
  version: string,
  repoId: number,
  repoFullName: string
): Promise<void> {
  const saveDir =
    (await getSetting("downloadDir")) ||
    (await getSetting("downloadDir")) ||
    "~/Downloads";

  startDownload({
    assetUrl,
    assetName,
    version,
    progress: 0,
    total: 0,
    status: "downloading",
  });

  try {
    const filePath = await invoke<string>("download_asset", {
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
  } catch (e: any) {
    failDownload(assetUrl, e.toString());
    throw e;
  }
}
