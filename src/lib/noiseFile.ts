import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./env";

/**
 * Lets the user pick a local audio file with the system file manager. Returns
 * the file path on desktop/mobile (persisted in settings) or a data URL in the
 * browser preview (so the feature can be tested without a Tauri runtime).
 */
export async function pickLocalAudio(): Promise<string | null> {
  if (isTauri()) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const picked = await open({
      title: "选择背景音频",
      multiple: false,
      filters: [{ name: "音频", extensions: ["mp3", "wav", "ogg", "m4a", "flac", "aac"] }],
    });
    return typeof picked === "string" ? picked : null;
  }
  return pickAudioFileInBrowser();
}

function pickAudioFileInBrowser(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "audio/*";
    const cleanup = () => input.remove();
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        cleanup();
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        cleanup();
        resolve(typeof reader.result === "string" ? reader.result : null);
      };
      reader.onerror = () => {
        cleanup();
        resolve(null);
      };
      reader.readAsDataURL(file);
    };
    input.oncancel = () => {
      cleanup();
      resolve(null);
    };
    input.click();
  });
}

/** Resolves a stored path (or in-memory data URL) to a data URL for decoding. */
export async function loadAudioDataUrl(path: string): Promise<string> {
  if (path.startsWith("data:")) return path;
  return invoke<string>("read_audio_data_url", { path });
}

/** Pretty file name for the settings row; data URLs only live in the browser. */
export function audioFileName(path: string): string {
  if (path.startsWith("data:")) return "本地音频";
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}
