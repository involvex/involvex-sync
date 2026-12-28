/**
 * Local clipboard auto-sync rules. Evaluated before send / history.
 * Never opens URLs — clipboard sync stays history + peer clipboard only.
 */

export const CLIPBOARD_RULES_KEY = "invx.clipboard.rules";
export const MAX_CLIPBOARD_RULES = 32;
export const MAX_CLIPBOARD_RULE_PATTERN = 200;

export type ClipboardRuleKind = "text" | "image";
export type ClipboardRuleAction = "allow" | "skip" | "route";

export type ClipboardRule = {
  id: string;
  enabled: boolean;
  kind: ClipboardRuleKind;
  /** Case-insensitive regex for text rules. Ignored for image rules. */
  pattern: string;
  action: ClipboardRuleAction;
  /** Paired device id when action is `route`. */
  targetPeerId?: string;
  /** Image rules: skip when raw RGBA bytes exceed this. */
  maxImageBytes?: number;
};

export type ClipboardRuleInput =
  { kind: "text"; text: string } | { kind: "image"; rawBytes: number };

export type ClipboardRuleDecision =
  | { action: "allow" }
  | { action: "skip"; ruleId: string; reason: string }
  | { action: "route"; ruleId: string; targetPeerId: string };

const DEFAULT_DECISION: ClipboardRuleDecision = { action: "allow" };

function newRuleId(): string {
  return `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createClipboardRule(
  partial: Partial<ClipboardRule> = {},
): ClipboardRule {
  return normalizeClipboardRule({
    id: partial.id ?? newRuleId(),
    enabled: partial.enabled ?? true,
    kind: partial.kind ?? "text",
    pattern: partial.pattern ?? "",
    action: partial.action ?? "skip",
    targetPeerId: partial.targetPeerId,
    maxImageBytes: partial.maxImageBytes,
  });
}

export function normalizeClipboardRule(
  raw: Partial<ClipboardRule> & { id?: string },
): ClipboardRule {
  const kind: ClipboardRuleKind = raw.kind === "image" ? "image" : "text";
  const action: ClipboardRuleAction =
    raw.action === "allow" || raw.action === "route" ? raw.action : "skip";
  const pattern =
    typeof raw.pattern === "string"
      ? raw.pattern.slice(0, MAX_CLIPBOARD_RULE_PATTERN)
      : "";
  const maxImageBytes =
    typeof raw.maxImageBytes === "number" &&
    Number.isFinite(raw.maxImageBytes) &&
    raw.maxImageBytes > 0
      ? Math.floor(raw.maxImageBytes)
      : undefined;
  const targetPeerId =
    typeof raw.targetPeerId === "string" && raw.targetPeerId.trim()
      ? raw.targetPeerId.trim()
      : undefined;
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : newRuleId(),
    enabled: raw.enabled !== false,
    kind,
    pattern,
    action,
    targetPeerId: action === "route" ? targetPeerId : undefined,
    maxImageBytes: kind === "image" ? maxImageBytes : undefined,
  };
}

export function parseClipboardRules(raw: unknown): ClipboardRule[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, MAX_CLIPBOARD_RULES)
    .map((row) =>
      normalizeClipboardRule(
        row && typeof row === "object" ? (row as Partial<ClipboardRule>) : {},
      ),
    );
}

export function loadClipboardRules(): ClipboardRule[] {
  try {
    const raw = localStorage.getItem(CLIPBOARD_RULES_KEY);
    if (!raw) return [];
    return parseClipboardRules(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveClipboardRules(rules: ClipboardRule[]): ClipboardRule[] {
  const next = parseClipboardRules(rules);
  localStorage.setItem(CLIPBOARD_RULES_KEY, JSON.stringify(next));
  return next;
}

function compilePattern(pattern: string): RegExp | null {
  if (!pattern) return null;
  try {
    return new RegExp(pattern, "i");
  } catch {
    return null;
  }
}

export function isInvalidClipboardPattern(rule: ClipboardRule): boolean {
  return (
    rule.kind === "text" &&
    rule.pattern !== "" &&
    compilePattern(rule.pattern) === null
  );
}

function textMatches(rule: ClipboardRule, text: string): boolean {
  if (!rule.pattern) return false;
  const re = compilePattern(rule.pattern);
  if (!re) return false;
  return re.test(text);
}

function imageMatches(rule: ClipboardRule, rawBytes: number): boolean {
  if (rule.maxImageBytes == null) return true;
  return rawBytes > rule.maxImageBytes;
}

/**
 * First enabled matching rule wins. An invalid skip or route pattern blocks
 * auto-sync so a mistyped filter cannot forward the clipboard.
 * Default is allow (send to the active peer).
 */
export function evaluateClipboardRules(
  rules: ClipboardRule[],
  input: ClipboardRuleInput,
): ClipboardRuleDecision {
  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (rule.kind !== input.kind) continue;
    if (isInvalidClipboardPattern(rule) && rule.action !== "allow") {
      return {
        action: "skip",
        ruleId: rule.id,
        reason: "invalid clipboard rule regex",
      };
    }
    if (input.kind === "text") {
      if (!textMatches(rule, input.text)) continue;
    } else if (!imageMatches(rule, input.rawBytes)) {
      continue;
    }
    if (rule.action === "skip") {
      return {
        action: "skip",
        ruleId: rule.id,
        reason:
          input.kind === "image"
            ? rule.maxImageBytes != null
              ? `image exceeds ${rule.maxImageBytes} bytes`
              : "all images"
            : `matched /${rule.pattern || ".*"}/`,
      };
    }
    if (rule.action === "route") {
      if (!rule.targetPeerId) {
        return {
          action: "skip",
          ruleId: rule.id,
          reason: "clipboard rule has no target peer",
        };
      }
      return {
        action: "route",
        ruleId: rule.id,
        targetPeerId: rule.targetPeerId,
      };
    }
    return DEFAULT_DECISION;
  }
  return DEFAULT_DECISION;
}
