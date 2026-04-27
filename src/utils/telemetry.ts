/**
 * 埋点工具模块：在本地记录播放器关键事件，便于调试和后续接入正式上报链路。
 */

interface TelemetryEvent {
  name: string;
  timestamp: number;
  payload?: Record<string, unknown>;
}

const MAX_EVENTS = 200;
const eventBuffer: TelemetryEvent[] = [];

export function emitTelemetry(name: string, payload?: Record<string, unknown>) {
  const event: TelemetryEvent = {
    name,
    timestamp: Date.now(),
    payload,
  };

  eventBuffer.push(event);
  if (eventBuffer.length > MAX_EVENTS) eventBuffer.shift();

  console.info("[telemetry]", name, payload || {});
}

export function getTelemetryEvents() {
  return [...eventBuffer];
}

export function clearTelemetryEvents() {
  eventBuffer.length = 0;
}
