import { BiometricReading } from "@cadence/shared";

export type Signals = Required<Pick<BiometricReading, "hrvRmssdMs" | "heartRateBpm" | "sleepMinutes" | "movementLevel">>;

export const presets = {
  Descansado: { hrvRmssdMs: 60, heartRateBpm: 60, sleepMinutes: 480, movementLevel: 0.30 },
  "Post-clase": { hrvRmssdMs: 40, heartRateBpm: 75, sleepMinutes: 390, movementLevel: 0.20 },
  "Noche sin dormir": { hrvRmssdMs: 24, heartRateBpm: 80, sleepMinutes: 120, movementLevel: 0.10 },
  "Estrés examen": { hrvRmssdMs: 30, heartRateBpm: 95, sleepMinutes: 360, movementLevel: 0.10 },
} satisfies Record<string, Signals>;

export const controls = [
  { field: "hrvRmssdMs", label: "Variabilidad cardíaca", unit: "ms", min: 1, max: 150 },
  { field: "heartRateBpm", label: "Pulso en reposo", unit: "lpm", min: 30, max: 220 },
  { field: "sleepMinutes", label: "Sueño", unit: "min", min: 0, max: 1440 },
] as const;

export function createReading(signals: Signals, id: string, capturedAt: string) {
  return BiometricReading.parse({ ...signals, id, capturedAt, source: "simulator" });
}

export function createReadingPublisher(
  publish: (reading: BiometricReading) => Promise<void>,
  onStatus: (status: "pending" | "confirmed" | "rejected") => void,
) {
  let latest: BiometricReading | undefined;
  let queued: BiometricReading | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;

  async function send(reading: BiometricReading) {
    const currentAttempt = ++attempt;
    onStatus("pending");
    try {
      await publish(reading);
      if (latest === reading && currentAttempt === attempt) onStatus("confirmed");
    } catch {
      if (latest === reading && currentAttempt === attempt) onStatus("rejected");
    }
  }

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    const reading = queued;
    queued = undefined;
    if (reading) void send(reading);
  }

  return {
    change(reading: BiometricReading, deferred: boolean) {
      latest = queued = reading;
      onStatus("pending");
      if (!deferred) flush();
      else if (timer === undefined) {
        timer = setTimeout(() => {
          timer = undefined;
          flush();
        }, 150);
      }
    },
    finish() {
      flush();
    },
    retry() {
      if (latest) void send(latest);
    },
    dispose() {
      clearTimeout(timer);
      timer = undefined;
      latest = queued = undefined;
    },
  };
}
