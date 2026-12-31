import { PermissionsAndroid, Platform, type Permission } from "react-native";
import { requireNativeModule } from "expo";

export type CallPermissionState = {
  stateGranted: boolean;
  logGranted: boolean;
  dialGranted: boolean;
  denied: boolean;
};

export type CallLiveState = "idle" | "ringing" | "offhook";
export type CallDirection = "in" | "out";
export type CallLogKind =
  "incoming" | "outgoing" | "missed" | "rejected" | "blocked" | "voicemail";

export type PhoneCallState = {
  state: CallLiveState;
  direction: CallDirection;
  number: string;
  name: string;
  ts: number;
};

export type PhoneCallLogRow = {
  id: string;
  number: string;
  name: string;
  date: number;
  durationSec: number;
  kind: CallLogKind;
};

export type CallHistoryResult = {
  calls: PhoneCallLogRow[];
  total: number;
  denied: boolean;
};

export type CallDialResult = {
  ok: boolean;
  error?: string;
};

type InvxCallsNative = {
  permissionState(): Promise<CallPermissionState>;
  currentState(): Promise<PhoneCallState>;
  listHistory(offset: number, limit: number): Promise<CallHistoryResult>;
  dial(number: string): Promise<CallDialResult>;
  startWatch(): Promise<boolean>;
  stopWatch(): Promise<boolean>;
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
      stateGranted: false,
      logGranted: false,
      dialGranted: false,
      denied: true,
    };
  }
  return native.permissionState();
}

export async function requestCallPermission(): Promise<CallPermissionState> {
  if (Platform.OS !== "android") {
    return {
      stateGranted: false,
      logGranted: false,
      dialGranted: false,
      denied: true,
    };
  }
  const perms: Permission[] = [
    PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE,
    PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,
    PermissionsAndroid.PERMISSIONS.CALL_PHONE,
  ];
  await PermissionsAndroid.requestMultiple(perms);
  return getCallPermissionState();
}

export async function currentPhoneCallState(): Promise<PhoneCallState | null> {
  if (Platform.OS !== "android" || !native?.currentState) return null;
  return native.currentState();
}

export async function listCallHistory(opts?: {
  offset?: number;
  limit?: number;
}): Promise<CallHistoryResult> {
  if (Platform.OS !== "android" || !native) {
    return { calls: [], total: 0, denied: true };
  }
  return native.listHistory(opts?.offset ?? 0, opts?.limit ?? 12);
}

export async function dialPhoneNumber(number: string): Promise<CallDialResult> {
  if (Platform.OS !== "android" || !native?.dial) {
    return { ok: false, error: "calls module unavailable" };
  }
  return native.dial(number);
}

export async function startCallWatch(): Promise<boolean> {
  if (Platform.OS !== "android" || !native?.startWatch) return false;
  return native.startWatch();
}

export async function stopCallWatch(): Promise<boolean> {
  if (Platform.OS !== "android" || !native?.stopWatch) return false;
  return native.stopWatch();
}
