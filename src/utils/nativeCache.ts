import { invoke } from "@tauri-apps/api/core";

interface CacheReadResult {
  found: boolean;
  value: string | null;
}

export async function readCacheText(cacheDir: string, namespace: string, key: string): Promise<string | null> {
  try {
    const result = await invoke<CacheReadResult>("read_cache_text", {
      cacheDir: cacheDir || null,
      namespace,
      key,
    });
    return result.found ? result.value || null : null;
  } catch (error) {
    console.warn("read cache failed", namespace, key, error);
    return null;
  }
}

export async function writeCacheText(cacheDir: string, namespace: string, key: string, value: string): Promise<void> {
  try {
    await invoke("write_cache_text", {
      cacheDir: cacheDir || null,
      namespace,
      key,
      value,
    });
  } catch (error) {
    console.warn("write cache failed", namespace, key, error);
  }
}
