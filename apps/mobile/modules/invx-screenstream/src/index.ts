import { requireNativeModule } from "expo";

type Subscription = { remove: () => void };

export type ScreenStreamStatus = {
  listening: boolean;
  capturing: boolean;
  port: number;
  pin: string;
  pinEnabled: boolean;
  accessToken: string;
  urls: string[];
  maxEdge: number;
  jpegQuality: number;
  fps: number;
};

export type ScreenStreamStartOptions = {
  port?: number;
  maxEdge?: number;
  jpegQuality?: number;
  fps?: number;
  pinEnabled?: boolean;
  pin?: string;
};

export type ScreenStreamImageSettings = {
  maxEdge?: number;
  jpegQuality?: number;
  fps?: number;
};

type InvxScreenStreamNative = {
  start(options: ScreenStreamStartOptions): Promise<ScreenStreamStatus | null>;
  stop(): Promise<void>;
  getStatus(): Promise<ScreenStreamStatus>;
  setImageSettings(
    options: ScreenStreamImageSettings,
  ): Promise<ScreenStreamStatus>;
  addListener(
    event: "onStatus",
    listener: (status: ScreenStreamStatus) => void,
  ): Subscription;
  addListener(
    event: "onStopped",
    listener: (payload: { reason: string }) => void,
  ): Subscription;
};

let native: InvxScreenStreamNative | null = null;

try {
  native = requireNativeModule<InvxScreenStreamNative>("InvxScreenStream");
} catch {
  native = null;
}

export const SCREEN_STREAM_DEFAULT_PORT = 17393;

export async function startScreenStream(
  options: ScreenStreamStartOptions = {},
): Promise<ScreenStreamStatus | null> {
  if (!native) return null;
  return native.start(options);
}

export async function stopScreenStream(): Promise<void> {
  if (!native) return;
  await native.stop();
}

export async function getScreenStreamStatus(): Promise<ScreenStreamStatus | null> {
  if (!native) return null;
  return native.getStatus();
}

export async function setScreenStreamImageSettings(
  options: ScreenStreamImageSettings,
): Promise<ScreenStreamStatus | null> {
  if (!native) return null;
  return native.setImageSettings(options);
}

export function addScreenStreamStatusListener(
  listener: (status: ScreenStreamStatus) => void,
): Subscription {
  if (!native?.addListener) return { remove: () => undefined };
  return native.addListener("onStatus", listener);
}

export function addScreenStreamStoppedListener(
  listener: (payload: { reason: string }) => void,
): Subscription {
  if (!native?.addListener) return { remove: () => undefined };
  return native.addListener("onStopped", listener);
}

export function isScreenStreamAvailable(): boolean {
  return native != null;
}
