import { Platform } from "react-native";
import { requireNativeModule } from "expo";

export type MirroredNotificationAction = {
  index: number;
  label: string;
};

export type MirroredNotification = {
  title: string;
  body: string;
  packageName?: string;
  when: number;
  notificationKey?: string;
  canReply?: boolean;
  actions?: MirroredNotificationAction[];
};

export type NotificationRemoved = {
  notificationKey: string;
  packageName?: string;
};

export type NotificationReplyResult = {
  ok: boolean;
  error?: string;
};

export type PhoneMediaState = {
  title: string;
  artist: string;
  album: string;
  playback: "playing" | "paused" | "stopped" | "none";
  packageName?: string;
  volumePercent?: number;
  ts: number;
};

export type MediaControlResult = {
  ok: boolean;
  error?: string;
};

export type PhoneRingerMode = "silent" | "vibrate" | "normal";

export type PhoneQuickState = {
  torch: boolean;
  dnd: boolean;
  ringerMode: PhoneRingerMode;
  volumePercent?: number | null;
  brightnessPercent?: number | null;
  dndAvailable?: boolean;
  brightnessAvailable?: boolean;
  ts: number;
};

export type PhoneControlResult = {
  ok: boolean;
  error?: string;
};

type Subscription = { remove: () => void };

type InvxNotifyNative = {
  isMirrorEnabled(): Promise<boolean>;
  setMirrorEnabled(enabled: boolean): Promise<boolean>;
  isListenerGranted(): Promise<boolean>;
  openListenerSettings(): Promise<boolean>;
  replyToNotification(
    notificationKey: string,
    text: string,
  ): Promise<NotificationReplyResult>;
  actOnNotification(
    notificationKey: string,
    actionIndex: number,
    label: string,
  ): Promise<NotificationReplyResult>;
  dismissNotification(
    notificationKey: string,
  ): Promise<NotificationReplyResult>;
  isMediaEnabled(): Promise<boolean>;
  setMediaEnabled(enabled: boolean): Promise<boolean>;
  getMediaState(): Promise<PhoneMediaState>;
  controlMedia(action: string): Promise<MediaControlResult>;
  isPhoneControlEnabled(): Promise<boolean>;
  setPhoneControlEnabled(enabled: boolean): Promise<boolean>;
  getPhoneQuickState(): Promise<PhoneQuickState>;
  applyPhoneControl(
    action: string,
    percent?: number,
  ): Promise<PhoneControlResult>;
  isNotificationPolicyGranted(): Promise<boolean>;
  openNotificationPolicySettings(): Promise<boolean>;
  canWriteSettings(): Promise<boolean>;
  openWriteSettings(): Promise<boolean>;
  addListener(
    event: "onNotification",
    listener: (event: MirroredNotification) => void,
  ): Subscription;
  addListener(
    event: "onNotificationRemoved",
    listener: (event: NotificationRemoved) => void,
  ): Subscription;
  addListener(
    event: "onMediaState",
    listener: (event: PhoneMediaState) => void,
  ): Subscription;
};

let native: InvxNotifyNative | null = null;

try {
  native = requireNativeModule<InvxNotifyNative>("InvxNotify");
} catch {
  native = null;
}

export async function isNotifyMirrorEnabled(): Promise<boolean> {
  if (Platform.OS !== "android" || !native) return false;
  return native.isMirrorEnabled();
}

export async function setNotifyMirrorEnabled(
  enabled: boolean,
): Promise<boolean> {
  if (!native) return false;
  return native.setMirrorEnabled(enabled);
}

export async function isNotifyListenerGranted(): Promise<boolean> {
  if (Platform.OS !== "android" || !native) return false;
  return native.isListenerGranted();
}

export async function openNotifyListenerSettings(): Promise<void> {
  if (!native) return;
  await native.openListenerSettings();
}

export async function replyToMirroredNotification(
  notificationKey: string,
  text: string,
): Promise<NotificationReplyResult> {
  if (Platform.OS !== "android" || !native?.replyToNotification) {
    return { ok: false, error: "notify module unavailable" };
  }
  return native.replyToNotification(notificationKey, text);
}

export async function actOnMirroredNotification(
  notificationKey: string,
  actionIndex: number,
  label: string,
): Promise<NotificationReplyResult> {
  if (Platform.OS !== "android" || !native?.actOnNotification) {
    return { ok: false, error: "notify module unavailable" };
  }
  return native.actOnNotification(notificationKey, actionIndex, label);
}

export async function dismissMirroredNotification(
  notificationKey: string,
): Promise<NotificationReplyResult> {
  if (Platform.OS !== "android" || !native?.dismissNotification) {
    return { ok: false, error: "notify module unavailable" };
  }
  return native.dismissNotification(notificationKey);
}

export function addNotificationMirrorListener(
  listener: (note: MirroredNotification) => void,
): Subscription {
  if (!native?.addListener) return { remove: () => undefined };
  return native.addListener("onNotification", listener);
}

export function addNotificationRemovedListener(
  listener: (note: NotificationRemoved) => void,
): Subscription {
  if (!native?.addListener) return { remove: () => undefined };
  return native.addListener("onNotificationRemoved", listener);
}

export async function isMediaControlEnabled(): Promise<boolean> {
  if (Platform.OS !== "android" || !native?.isMediaEnabled) return false;
  return native.isMediaEnabled();
}

export async function setMediaControlEnabled(
  enabled: boolean,
): Promise<boolean> {
  if (!native?.setMediaEnabled) return false;
  return native.setMediaEnabled(enabled);
}

export async function getPhoneMediaState(): Promise<PhoneMediaState | null> {
  if (Platform.OS !== "android" || !native?.getMediaState) return null;
  return native.getMediaState();
}

export async function controlPhoneMedia(
  action: string,
): Promise<MediaControlResult> {
  if (Platform.OS !== "android" || !native?.controlMedia) {
    return { ok: false, error: "notify module unavailable" };
  }
  return native.controlMedia(action);
}

export function addMediaStateListener(
  listener: (state: PhoneMediaState) => void,
): Subscription {
  if (!native?.addListener) return { remove: () => undefined };
  return native.addListener("onMediaState", listener);
}

export async function isPhoneControlEnabled(): Promise<boolean> {
  if (Platform.OS !== "android" || !native?.isPhoneControlEnabled) return false;
  return native.isPhoneControlEnabled();
}

export async function setPhoneControlEnabled(
  enabled: boolean,
): Promise<boolean> {
  if (!native?.setPhoneControlEnabled) return false;
  return native.setPhoneControlEnabled(enabled);
}

export async function getPhoneQuickState(): Promise<PhoneQuickState | null> {
  if (Platform.OS !== "android" || !native?.getPhoneQuickState) return null;
  return native.getPhoneQuickState();
}

export async function applyPhoneControl(
  action: string,
  percent?: number,
): Promise<PhoneControlResult> {
  if (Platform.OS !== "android" || !native?.applyPhoneControl) {
    return { ok: false, error: "notify module unavailable" };
  }
  return native.applyPhoneControl(action, percent);
}

export async function isNotificationPolicyGranted(): Promise<boolean> {
  if (Platform.OS !== "android" || !native?.isNotificationPolicyGranted) {
    return false;
  }
  return native.isNotificationPolicyGranted();
}

export async function openNotificationPolicySettings(): Promise<void> {
  if (!native?.openNotificationPolicySettings) return;
  await native.openNotificationPolicySettings();
}

export async function canWriteSettings(): Promise<boolean> {
  if (Platform.OS !== "android" || !native?.canWriteSettings) return false;
  return native.canWriteSettings();
}

export async function openWriteSettings(): Promise<void> {
  if (!native?.openWriteSettings) return;
  await native.openWriteSettings();
}
