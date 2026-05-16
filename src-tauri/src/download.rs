use std::collections::HashMap;
use std::path::Path;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use tokio::io::AsyncWriteExt;

use tauri::{AppHandle, Emitter};

fn cancel_flags() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    static FLAGS: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();
    FLAGS.get_or_init(|| Mutex::new(HashMap::new()))
}

struct CancelFlagGuard {
    asset_url: String,
}

impl Drop for CancelFlagGuard {
    fn drop(&mut self) {
        cancel_flags().lock().unwrap().remove(&self.asset_url);
    }
}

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
struct DownloadCancelled {
    asset_url: String,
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

    // Register cancellation flag
    let cancel_flag = Arc::new(AtomicBool::new(false));
    {
        let mut flags = cancel_flags().lock().unwrap();
        flags.insert(asset_url.clone(), cancel_flag.clone());
    }
    let _cancel_flag_guard = CancelFlagGuard {
        asset_url: asset_url.clone(),
    };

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
        // Check for cancellation
        if cancel_flag.load(Ordering::Relaxed) {
            drop(file);
            let _ = tokio::fs::remove_file(&temp_path).await;
            let _ = app.emit(
                "download:cancelled",
                DownloadCancelled {
                    asset_url: asset_url.clone(),
                },
            );
            return Err("Download cancelled".into());
        }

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

#[tauri::command]
pub async fn cancel_download(asset_url: String) -> Result<(), String> {
    let flags = cancel_flags().lock().unwrap();
    if let Some(flag) = flags.get(&asset_url) {
        flag.store(true, Ordering::Relaxed);
        Ok(())
    } else {
        Err("No active download found for this asset".into())
    }
}

#[tauri::command]
pub fn reveal_download(file_path: String) -> Result<(), String> {
    let path = Path::new(&file_path);
    if !path.exists() {
        return Err("File no longer exists".into());
    }

    #[cfg(target_os = "macos")]
    {
      Command::new("open")
            .arg("-R")
            .arg(&file_path)
            .spawn()
            .map_err(|e| format!("Failed to reveal file: {}", e))?;
    }

    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(format!("/select,{}", file_path))
            .spawn()
            .map_err(|e| format!("Failed to reveal file: {}", e))?;
    }

    #[cfg(any(target_os = "linux", target_os = "freebsd"))]
    {
        let parent = path.parent().ok_or_else(|| "File has no parent directory".to_string())?;
        Command::new("xdg-open")
            .arg(parent)
            .spawn()
            .map_err(|e| format!("Failed to reveal file: {}", e))?;
    }

    Ok(())
}
