import { Platform } from "react-native";
import { requireNativeModule } from "expo";

export type MirroredNotification = {
  title: string;
  body: string;
  packageName?: string;
  when: number;
  notificationKey?: string;
  canReply?: boolean;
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
  isMediaEnabled(): Promise<boolean>;
  setMediaEnabled(enabled: boolean): Promise<boolean>;
  getMediaState(): Promise<PhoneMediaState>;
  controlMedia(action: string): Promise<MediaControlResult>;
  addListener(
    event: "onNotification",
    listener: (event: MirroredNotification) => void,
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

export function addNotificationMirrorListener(
  listener: (note: MirroredNotification) => void,
): Subscription {
  if (!native?.addListener) return { remove: () => undefined };
  return native.addListener("onNotification", listener);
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
