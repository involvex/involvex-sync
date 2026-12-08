import * as Battery from "expo-battery";
import { clampBatteryPercent } from "@involvex/protocol";

export type DeviceStatusReading = {
  batteryPercent: number;
  charging: boolean;
  ts: number;
};

/** Map expo BatteryState to a simple charging flag. */
export function chargingFromBatteryState(state: Battery.BatteryState): boolean {
  return (
    state === Battery.BatteryState.CHARGING ||
    state === Battery.BatteryState.FULL
  );
}

/** Read current battery percent + charging, or null when unavailable. */
export async function readDeviceStatus(): Promise<DeviceStatusReading | null> {
  try {
    const available = await Battery.isAvailableAsync();
    if (!available) return null;
    const [level, state] = await Promise.all([
      Battery.getBatteryLevelAsync(),
      Battery.getBatteryStateAsync(),
    ]);
    // expo returns 0–1; -1 means unknown.
    const percent = clampBatteryPercent(level < 0 ? -1 : level * 100);
    if (percent == null) return null;
    return {
      batteryPercent: percent,
      charging: chargingFromBatteryState(state),
      ts: Date.now(),
    };
  } catch {
    return null;
  }
}

export type DeviceStatusReporterHandle = {
  stop: () => void;
  /** Force a fresh read + publish (e.g. after first pong). */
  refresh: () => Promise<void>;
};

/**
 * Poll / listen for battery changes and push readings to `onReading`.
 * Interval is a fallback; significant level/state events also refresh.
 */
export function startDeviceStatusReporter(
  onReading: (reading: DeviceStatusReading) => void,
  opts?: { intervalMs?: number },
): DeviceStatusReporterHandle {
  const intervalMs = opts?.intervalMs ?? 60_000;
  let stopped = false;
  const subs: { remove: () => void }[] = [];

  const publish = async (): Promise<void> => {
    if (stopped) return;
    const reading = await readDeviceStatus();
    if (!reading || stopped) return;
    onReading(reading);
  };

  void publish();
  const timer = setInterval(() => {
    void publish();
  }, intervalMs);

  try {
    subs.push(
      Battery.addBatteryLevelListener(() => {
        void publish();
      }),
    );
    subs.push(
      Battery.addBatteryStateListener(() => {
        void publish();
      }),
    );
  } catch {
    /* listeners unavailable (simulator / web) — interval still runs */
  }

  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
      for (const s of subs) {
        try {
          s.remove();
        } catch {
          /* already removed */
        }
      }
      subs.length = 0;
    },
    refresh: publish,
  };
}
