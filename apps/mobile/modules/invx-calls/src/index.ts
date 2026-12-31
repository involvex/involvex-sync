import { PermissionsAndroid, Platform, type Permission } from "react-native";
import { requireNativeModule } from "expo";

export type CallPermissionState = {
  callLogGranted: boolean;
  phoneStateGranted: boolean;
  callGranted: boolean;
  denied: boolean;
};

export type CallLogRow = {
  id: string;
  number: string;
  name?: string;
  date: number;
  durationSec: number;
  kind:
    "in" | "out" | "missed" | "rejected" | "blocked" | "voicemail" | "other";
};

export type CallLogListResult = {
  calls: CallLogRow[];
  total: number;
  denied: boolean;
};

export type CallLiveState = {
  number: string;
  name?: string;
  direction: "in" | "out";
  phase: "ringing" | "offhook" | "idle";
  ts: number;
};

export type CallDialResult = {
  ok: boolean;
  error?: string;
};

type InvxCallsNative = {
  permissionState(): Promise<CallPermissionState>;
  listCalls(offset: number, limit: number): Promise<CallLogListResult>;
  currentState(): Promise<CallLiveState>;
  startWatch(): Promise<boolean>;
  stopWatch(): Promise<void>;
  dial(number: string): Promise<CallDialResult>;
};

let native: InvxCallsNative | null = null;

try {
  native = requireNativeModule<InvxCallsNative>("InvxCalls");
} catch {
  native = null;
}

export async function getCallPermissionState(): Promise<CallPermissionState> {
  if (Platform.OS !== "android" || !native) {
    return {
      callLogGranted: false,
      phoneStateGranted: false,
      callGranted: false,
      denied: true,
    };
  }
  return native.permissionState();
}

export async function requestCallPermission(): Promise<CallPermissionState> {
  if (Platform.OS !== "android") {
    return {
      callLogGranted: false,
      phoneStateGranted: false,
      callGranted: false,
      denied: true,
    };
  }
  const perms: Permission[] = [
    PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,
    PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE,
    PermissionsAndroid.PERMISSIONS.CALL_PHONE,
  ];
  await PermissionsAndroid.requestMultiple(perms);
  return getCallPermissionState();
}

export async function listPhoneCalls(opts?: {
  offset?: number;
  limit?: number;
}): Promise<CallLogListResult> {
  if (Platform.OS !== "android" || !native) {
    return { calls: [], total: 0, denied: true };
  }
  return native.listCalls(opts?.offset ?? 0, opts?.limit ?? 12);
}

export async function getPhoneCallState(): Promise<CallLiveState | null> {
  if (Platform.OS !== "android" || !native) return null;
  return native.currentState();
}

export async function startCallWatch(): Promise<boolean> {
  if (Platform.OS !== "android" || !native?.startWatch) return false;
  return native.startWatch();
}

export async function stopCallWatch(): Promise<void> {
  if (Platform.OS !== "android" || !native?.stopWatch) return;
  await native.stopWatch();
}

export async function dialPhoneNumber(number: string): Promise<CallDialResult> {
  if (Platform.OS !== "android" || !native?.dial) {
    return { ok: false, error: "calls module unavailable" };
  }
  return native.dial(number);
}
