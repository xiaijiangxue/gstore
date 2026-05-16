import { invoke } from "@tauri-apps/api/core";

export type Platform = "macos" | "windows" | "linux";

export async function getPlatform(): Promise<Platform> {
  const os = await invoke<string>("get_platform");
  if (os !== "macos" && os !== "windows" && os !== "linux") {
    return "linux";
  }
  return os;
}
