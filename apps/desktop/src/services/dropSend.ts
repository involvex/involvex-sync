import { postControl } from "./controlClient";
import {
  routeFilesystemDrop,
  routeTextDrop,
  type SendDropRoute,
} from "./sendDropRouting";

export type DropSendResult =
  | { ok: true; route: SendDropRoute }
  | { ok: false; route: SendDropRoute; detail: string };

export async function executeSendDropRoute(
  route: SendDropRoute,
): Promise<DropSendResult> {
  switch (route.kind) {
    case "reject":
      return { ok: false, route, detail: route.reason };
    case "file": {
      const res = await postControl("/v1/file", route.path);
      if (!res.ok) {
        return { ok: false, route, detail: res.text || `HTTP ${res.status}` };
      }
      return { ok: true, route };
    }
    case "share": {
      const res = await postControl("/v1/share", route.url);
      if (!res.ok) {
        return { ok: false, route, detail: res.text || `HTTP ${res.status}` };
      }
      return { ok: true, route };
    }
    default: {
      const _exhaustive: never = route;
      return _exhaustive;
    }
  }
}

export async function sendTextDrop(text: string): Promise<DropSendResult> {
  const route = routeTextDrop(text);
  return executeSendDropRoute(route);
}

export async function sendFilesystemDrop(
  path: string,
  urlFileContent?: string,
): Promise<DropSendResult> {
  const route = routeFilesystemDrop(path, urlFileContent);
  return executeSendDropRoute(route);
}

export function dropResultMessage(result: DropSendResult): {
  text: string;
  toastKind: "ok" | "err" | "info";
} {
  if (result.ok) {
    if (result.route.kind === "file") {
      const name =
        result.route.path.replace(/\\/g, "/").split("/").pop() || "file";
      return { text: `Sent ${name}`, toastKind: "ok" };
    }
    if (result.route.kind === "share") {
      return { text: "Link sent", toastKind: "ok" };
    }
  }
  if (result.route.kind === "reject") {
    if (result.route.reason === "url_not_allowed") {
      return { text: "URL not allowed", toastKind: "err" };
    }
    return { text: "Drop ignored", toastKind: "info" };
  }
  return { text: "Send failed", toastKind: "err" };
}
