export type ProbeResult = {
  code: string;
  message: string;
  status?: number;
};

const PROBE_TIMEOUT_MS = 1500;
const PROBE_CONCURRENCY = 2;

let inflight = 0;
const waiters: Array<() => void> = [];

async function acquire() {
  if (inflight < PROBE_CONCURRENCY) {
    inflight += 1;
    return;
  }
  await new Promise<void>((resolve) => waiters.push(resolve));
  inflight += 1;
}

function release() {
  inflight = Math.max(0, inflight - 1);
  const next = waiters.shift();
  if (next) next();
}

export async function probePlaybackUrl(url: string): Promise<ProbeResult> {
  const target = String(url || "").trim();
  if (!target) {
    return { code: "PROBE_URL_EMPTY", message: "\u64ad\u653e\u94fe\u63a5\u4e3a\u7a7a" };
  }

  await acquire();
  try {
    const ac = new AbortController();
    const timer = window.setTimeout(() => ac.abort(), PROBE_TIMEOUT_MS);
    try {
      const resp = await fetch(target, {
        method: "HEAD",
        mode: "cors",
        cache: "no-store",
        signal: ac.signal,
      });
      window.clearTimeout(timer);

      if (resp.status === 401) {
        return { code: "PROBE_HTTP_401", message: "\u97f3\u6e90\u6388\u6743\u5df2\u8fc7\u671f", status: resp.status };
      }
      if (resp.status === 403) {
        return { code: "PROBE_HTTP_403", message: "\u97f3\u6e90\u62d2\u7edd\u8bbf\u95ee", status: resp.status };
      }
      if (resp.ok || resp.status === 206) {
        return { code: "PROBE_OK", message: "ok", status: resp.status };
      }
      return { code: `PROBE_HTTP_${resp.status}`, message: `http ${resp.status}`, status: resp.status };
    } catch (e: unknown) {
      window.clearTimeout(timer);
      if (e instanceof DOMException && e.name === "AbortError") {
        return { code: "PROBE_TIMEOUT", message: "\u64ad\u653e\u8bca\u65ad\u8d85\u65f6" };
      }
      return {
        code: "PROBE_UNAVAILABLE",
        message:
          "\u5f53\u524d\u97f3\u6e90\u64ad\u653e\u8bca\u65ad\u4e0d\u53ef\u7528\uff08\u7f51\u7edc\u6216\u8de8\u57df\u9650\u5236\uff09\uff0c\u5efa\u8bae\u76f4\u63a5\u91cd\u8bd5\u3001\u5207\u6362\u97f3\u6e90\u6216\u5148\u4e0b\u8f7d\u3002",
      };
    }
  } finally {
    release();
  }
}

