import { PermissionsAndroid, Platform, type Permission } from "react-native";
import { requireNativeModule } from "expo";

export type SmsPermissionState = {
  readGranted: boolean;
  sendGranted: boolean;
  denied: boolean;
};

export type SmsThread = {
  id: string;
  address: string;
  snippet: string;
  date: number;
  unread: number;
  kind: "sms" | "mms";
};

export type SmsMessage = {
  id: string;
  threadId: string;
  address: string;
  body: string;
  date: number;
  direction: "in" | "out";
  kind: "sms" | "mms";
  attachmentCount?: number;
};

export type SmsThreadListResult = {
  threads: SmsThread[];
  total: number;
  denied: boolean;
};

export type SmsMessageListResult = {
  messages: SmsMessage[];
  total: number;
  denied: boolean;
};

export type SmsSendResult = {
  ok: boolean;
  error?: string;
};

export type SmsMmsPart = {
  partId: string;
  name: string;
  mimeType: string;
  size: number;
};

export type SmsMmsExportResult = {
  ok: boolean;
  error?: string;
  path?: string;
  name?: string;
  mimeType?: string;
  size?: number;
};

type InvxSmsNative = {
  permissionState(): Promise<SmsPermissionState>;
  listThreads(offset: number, limit: number): Promise<SmsThreadListResult>;
  listMessages(
    threadId: string,
    offset: number,
    limit: number,
  ): Promise<SmsMessageListResult>;
  sendSms(address: string, body: string): Promise<SmsSendResult>;
  latestIncoming(): Promise<SmsMessage | null>;
  listMmsParts(messageId: string): Promise<SmsMmsPart[]>;
  exportMmsPart(messageId: string, partId: string): Promise<SmsMmsExportResult>;
};

let native: InvxSmsNative | null = null;

try {
  native = requireNativeModule<InvxSmsNative>("InvxSms");
} catch {
  native = null;
}

export async function getSmsPermissionState(): Promise<SmsPermissionState> {
  if (Platform.OS !== "android" || !native) {
    return { readGranted: false, sendGranted: false, denied: true };
  }
  return native.permissionState();
}

export async function requestSmsPermission(): Promise<SmsPermissionState> {
  if (Platform.OS !== "android") {
    return { readGranted: false, sendGranted: false, denied: true };
  }
  const perms: Permission[] = [
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    PermissionsAndroid.PERMISSIONS.SEND_SMS,
    PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
  ];
  await PermissionsAndroid.requestMultiple(perms);
  return getSmsPermissionState();
}

export async function listSmsThreads(opts?: {
  offset?: number;
  limit?: number;
}): Promise<SmsThreadListResult> {
  if (Platform.OS !== "android" || !native) {
    return { threads: [], total: 0, denied: true };
  }
  return native.listThreads(opts?.offset ?? 0, opts?.limit ?? 8);
}

export async function listSmsMessages(
  threadId: string,
  opts?: { offset?: number; limit?: number },
): Promise<SmsMessageListResult> {
  if (Platform.OS !== "android" || !native) {
    return { messages: [], total: 0, denied: true };
  }
  return native.listMessages(threadId, opts?.offset ?? 0, opts?.limit ?? 12);
}

export async function sendPhoneSms(
  address: string,
  body: string,
): Promise<SmsSendResult> {
  if (Platform.OS !== "android" || !native?.sendSms) {
    return { ok: false, error: "sms module unavailable" };
  }
  return native.sendSms(address, body);
}

export async function latestIncomingSms(): Promise<SmsMessage | null> {
  if (Platform.OS !== "android" || !native?.latestIncoming) return null;
  return native.latestIncoming();
}

export async function listMmsParts(messageId: string): Promise<SmsMmsPart[]> {
  if (Platform.OS !== "android" || !native?.listMmsParts) return [];
  return native.listMmsParts(messageId);
}

export async function exportMmsPart(
  messageId: string,
  partId: string,
): Promise<SmsMmsExportResult> {
  if (Platform.OS !== "android" || !native?.exportMmsPart) {
    return { ok: false, error: "sms module unavailable" };
  }
  return native.exportMmsPart(messageId, partId);
}
