import { computed, ref } from "vue";
import { LS } from "../constants/storage";
import type { DownloadRecord, DownloadStatus, Track } from "../types/music";
import { loadJson, saveJson } from "../utils/storage";

function normalizeRecord(raw: any): DownloadRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const status = raw.status;
  if (status !== "preparing" && status !== "downloading" && status !== "success" && status !== "failed") {
    return null;
  }
  return {
    id: String(raw.id || ""),
    trackUid: String(raw.trackUid || ""),
    title: String(raw.title || ""),
    artist: String(raw.artist || ""),
    source: raw.source || "migu",
    status,
    progress: Number.isFinite(Number(raw.progress)) ? Number(raw.progress) : 0,
    savedPath: raw.savedPath ? String(raw.savedPath) : null,
    errorMessage: raw.errorMessage ? String(raw.errorMessage) : null,
    createdAt: Number(raw.createdAt || Date.now()),
    updatedAt: Number(raw.updatedAt || Date.now()),
  };
}

export function useDownloadHistory() {
  const records = ref<DownloadRecord[]>([]);

  function persist() {
    saveJson(LS.downloadHistory, records.value);
  }

  function load() {
    records.value = loadJson<any[]>(LS.downloadHistory, [])
      .map(normalizeRecord)
      .filter(Boolean) as DownloadRecord[];
  }

  function createRecord(track: Track) {
    const now = Date.now();
    const record: DownloadRecord = {
      id: `${track.uid}-${now}`,
      trackUid: track.uid,
      title: track.title || "Unknown",
      artist: track.artist || "Unknown",
      source: track.source,
      status: "preparing",
      progress: 0,
      savedPath: null,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    };
    records.value.unshift(record);
    records.value = records.value.slice(0, 50);
    persist();
    return record.id;
  }

  function updateRecord(id: string, patch: Partial<DownloadRecord> & { status?: DownloadStatus }) {
    const index = records.value.findIndex((item) => item.id === id);
    if (index < 0) return;
    records.value[index] = {
      ...records.value[index],
      ...patch,
      updatedAt: Date.now(),
    };
    persist();
  }

  function clearCompleted() {
    records.value = records.value.filter((item) => item.status === "preparing" || item.status === "downloading");
    persist();
  }

  const activeDownloads = computed(() => records.value.filter((item) => item.status === "preparing" || item.status === "downloading"));

  function findActiveRecordByTrackUid(trackUid: string | null | undefined) {
    if (!trackUid) return null;
    return records.value.find((item) => item.trackUid === trackUid && (item.status === "preparing" || item.status === "downloading")) ?? null;
  }

  function isTrackDownloading(track: Track | null | undefined) {
    return !!findActiveRecordByTrackUid(track?.uid);
  }

  return {
    records,
    activeDownloads,
    load,
    createRecord,
    updateRecord,
    clearCompleted,
    findActiveRecordByTrackUid,
    isTrackDownloading,
  };
}
