export type SourceMetrics = {
  attempts: number;
  success: number;
  error: number;
  timeout: number;
};

export type DayBucket = {
  attempts: number;
  success: number;
  error: number;
  timeout: number;
  bySource: Record<string, SourceMetrics>;
};

export type SourceSummary = {
  attempts: number;
  success: number;
  error: number;
  timeout: number;
  failureRate: number;
  timeoutRate: number;
};

type PersistedMetrics = {
  version: 1;
  buckets: Record<string, DayBucket>;
  updated_at: string;
};

const STORE_KEY = "drink_music_m2_metrics_v1";
const MAX_DAYS = 7;

function dayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function emptyBucket(): DayBucket {
  return { attempts: 0, success: 0, error: 0, timeout: 0, bySource: {} };
}

function ensureSource(bucket: DayBucket, source: string): SourceMetrics {
  const key = source.trim() || "unknown";
  if (!bucket.bySource[key]) {
    bucket.bySource[key] = { attempts: 0, success: 0, error: 0, timeout: 0 };
  }
  return bucket.bySource[key];
}

function safeParse(raw: string): PersistedMetrics | null {
  try {
    const obj = JSON.parse(raw) as PersistedMetrics;
    if (obj && obj.version === 1 && obj.buckets && typeof obj.buckets === "object") {
      return obj;
    }
  } catch {
    // ignored
  }
  return null;
}

export const playMetricsStore = {
  buckets: {} as Record<string, DayBucket>,
  persistentEnabled: true,
  storageWarning: "",

  load() {
    this.buckets = {};
    this.persistentEnabled = true;
    this.storageWarning = "";

    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const parsed = safeParse(raw);
      if (!parsed) {
        localStorage.removeItem(STORE_KEY);
        return;
      }
      this.buckets = parsed.buckets;
      this.prune();
    } catch {
      this.persistentEnabled = false;
      this.storageWarning = "\u64ad\u653e\u7edf\u8ba1\u4e34\u65f6\u5b58\u50a8\uff08localStorage \u4e0d\u53ef\u7528\uff09";
    }
  },

  getOrCreateBucket(): DayBucket {
    const key = dayKey();
    if (!this.buckets[key]) this.buckets[key] = emptyBucket();
    return this.buckets[key];
  },

  prune() {
    const keys = Object.keys(this.buckets).sort();
    if (keys.length <= MAX_DAYS) return;
    const stale = keys.slice(0, keys.length - MAX_DAYS);
    for (const key of stale) delete this.buckets[key];
  },

  persist() {
    if (!this.persistentEnabled) return;
    this.prune();
    const payload: PersistedMetrics = {
      version: 1,
      buckets: this.buckets,
      updated_at: new Date().toISOString(),
    };

    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(payload));
      return;
    } catch {
      const keys = Object.keys(this.buckets).sort();
      if (keys.length > 0) delete this.buckets[keys[0]];
      try {
        localStorage.setItem(
          STORE_KEY,
          JSON.stringify({
            ...payload,
            buckets: this.buckets,
            updated_at: new Date().toISOString(),
          }),
        );
        return;
      } catch {
        this.persistentEnabled = false;
        this.storageWarning = "\u64ad\u653e\u7edf\u8ba1\u5df2\u56de\u9000\u5185\u5b58\u6a21\u5f0f\uff08localStorage \u914d\u989d\u4e0d\u8db3\uff09";
      }
    }
  },

  addAttempt(source: string) {
    const bucket = this.getOrCreateBucket();
    const sourceMetrics = ensureSource(bucket, source);
    bucket.attempts += 1;
    sourceMetrics.attempts += 1;
    this.persist();
  },

  addSuccess(source: string) {
    const bucket = this.getOrCreateBucket();
    const sourceMetrics = ensureSource(bucket, source);
    bucket.success += 1;
    sourceMetrics.success += 1;
    this.persist();
  },

  addError(source: string, code: string) {
    const bucket = this.getOrCreateBucket();
    const sourceMetrics = ensureSource(bucket, source);
    bucket.error += 1;
    sourceMetrics.error += 1;
    if (code === "PLAY_NETWORK_TIMEOUT") {
      bucket.timeout += 1;
      sourceMetrics.timeout += 1;
    }
    this.persist();
  },

  sourceFailureRate(source: string): number {
    return this.sourceSummary(source).failureRate;
  },

  sourceSummary(source: string): SourceSummary {
    let attempts = 0;
    let success = 0;
    let error = 0;
    let timeout = 0;

    for (const key of Object.keys(this.buckets)) {
      const one = this.buckets[key].bySource[source];
      if (!one) continue;
      attempts += one.attempts;
      success += one.success;
      error += one.error;
      timeout += one.timeout;
    }

    const failureRate = attempts > 0 ? error / attempts : 0;
    const timeoutRate = attempts > 0 ? timeout / attempts : 0;
    return { attempts, success, error, timeout, failureRate, timeoutRate };
  },

  shouldWarnSource(source: string): boolean {
    const s = this.sourceSummary(source);
    if (s.attempts < 30) return false;
    return s.failureRate > 0.2 || s.timeoutRate > 0.15;
  },
};
