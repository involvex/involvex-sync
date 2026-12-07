import { parseAllowedUrl } from "@involvex/protocol";

export type SendDropRoute =
  | { kind: "file"; path: string }
  | { kind: "share"; url: string }
  | { kind: "reject"; reason: string };

/** Parse a Windows `.url` Internet shortcut file body. */
export function parseInternetShortcutUrl(content: string): string | null {
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*URL=(.+)\s*$/i);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return null;
}

export function routeTextDrop(text: string): SendDropRoute {
  const trimmed = text.trim();
  if (!trimmed) {
    return { kind: "reject", reason: "empty" };
  }
  const url = parseAllowedUrl(trimmed);
  if (!url) {
    return { kind: "reject", reason: "url_not_allowed" };
  }
  return { kind: "share", url };
}

/**
 * Decide how to send a filesystem path dropped or chosen from Explorer.
 * When `urlFileContent` is set (`.url` shortcut), prefer share if allowed.
 */
export function routeFilesystemDrop(
  path: string,
  urlFileContent?: string,
): SendDropRoute {
  const normalized = path.trim();
  if (!normalized) {
    return { kind: "reject", reason: "empty_path" };
  }
  if (/\.url$/i.test(normalized) && urlFileContent !== undefined) {
    const fromShortcut = parseInternetShortcutUrl(urlFileContent);
    if (fromShortcut && parseAllowedUrl(fromShortcut)) {
      return { kind: "share", url: parseAllowedUrl(fromShortcut)! };
    }
    if (fromShortcut) {
      return { kind: "reject", reason: "url_not_allowed" };
    }
  }
  return { kind: "file", path: normalized };
}
