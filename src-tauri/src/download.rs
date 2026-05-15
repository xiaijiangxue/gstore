use std::path::Path;
use tokio::io::AsyncWriteExt;

use tauri::{AppHandle, Emitter};

#[derive(Clone, serde::Serialize)]
struct DownloadProgress {
    asset_url: String,
    progress: u64,
    total: u64,
}

#[derive(Clone, serde::Serialize)]
struct DownloadComplete {
    asset_url: String,
    file_path: String,
}

#[derive(Clone, serde::Serialize)]
#[allow(dead_code)]
struct DownloadError {
    asset_url: String,
    error: String,
}

#[tauri::command]
pub async fn download_asset(
    app: AppHandle,
    asset_url: String,
    file_name: String,
    save_dir: String,
    _repo_id: i64,
    _repo_full_name: String,
    _version: String,
) -> Result<String, String> {
    // Security: reject filenames with path traversal characters
    if file_name.contains('/')
        || file_name.contains('\\')
        || file_name.contains("..")
        || file_name.contains('\0')
    {
        return Err("Invalid file name: contains path separators or traversal patterns".into());
    }

    // Use Path::file_name for extra safety
    let safe_file_name = Path::new(&file_name)
        .file_name()
        .ok_or_else(|| "Invalid file name".to_string())?
        .to_str()
        .ok_or_else(|| "Invalid file name encoding".to_string())?;

    let temp_path = format!("{}/{}.ghunter.tmp", save_dir, safe_file_name);
    let final_path = format!("{}/{}", save_dir, safe_file_name);

    let client = reqwest::Client::new();

    let response = client
        .get(&asset_url)
        .send()
        .await
        .map_err(|e| format!("Download request failed: {}", e))?;

    let total = response.content_length().unwrap_or(0);
    let mut stream = response.bytes_stream();
    let mut file = tokio::fs::File::create(&temp_path)
        .await
        .map_err(|e| format!("Failed to create temp file: {}", e))?;

    let mut downloaded: u64 = 0;

    use futures_util::StreamExt;
    while let Some(chunk_result) = stream.next().await {
        let chunk = chunk_result.map_err(|e| format!("Download stream error: {}", e))?;
        file.write_all(&chunk)
            .await
            .map_err(|e| format!("File write error: {}", e))?;
        downloaded += chunk.len() as u64;

        let _ = app.emit(
            "download:progress",
            DownloadProgress {
                asset_url: asset_url.clone(),
                progress: downloaded,
                total,
            },
        );
    }

    // Atomically rename temp file to final name
    tokio::fs::rename(&temp_path, &final_path)
        .await
        .map_err(|e| format!("Failed to finalize download: {}", e))?;

    let _ = app.emit(
        "download:complete",
        DownloadComplete {
            asset_url: asset_url.clone(),
            file_path: final_path.clone(),
        },
    );

    Ok(final_path)
}
