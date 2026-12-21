import type { ResolvedTheme } from "./settings";

/** Same tonal Material 3 palette shape as mobile `ThemeColors`, mapped onto desktop CSS vars. */
export type ThemePalette = {
  // Legacy / semantic aliases
  background: string;
  bgGlow: string;
  card: string;
  cardBorder: string;
  text: string;
  textMuted: string;
  textSoft: string;
  brand: string;
  accent: string;
  accent2: string;
  accentSoft: string;
  inputBg: string;
  ghostBtn: string;
  pillBg: string;
  statusLive: string;
  statusIdle: string;
  statusBusy: string;
  statusOk: string;
  pairWaitBg: string;
  pairWaitBorder: string;
  lightOn: string;
  dotOff: string;
  toastShadow: string;
  hint: string;
  errBorder: string;
  okBorder: string;
  link: string;
  colorScheme: "light" | "dark";

  // Material 3 tonal tokens
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  surface: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
};

/** Deep Forest Material 3 Dark */
const dark: ThemePalette = {
  background: "#111412",
  bgGlow: "#1b5e3f",
  card: "#1d201e",
  cardBorder: "#404942",
  text: "#e1e3de",
  textMuted: "#bfc9c0",
  textSoft: "#e1e3de",
  brand: "#93d5ae",
  accent: "#93d5ae",
  accent2: "#1b5e3f",
  accentSoft: "#003822",
  inputBg: "#191c1a",
  ghostBtn: "#272b28",
  pillBg: "#272b28",
  statusLive: "#93d5ae",
  statusIdle: "#8a938b",
  statusBusy: "#ffb77d",
  statusOk: "#93d5ae",
  pairWaitBg: "rgba(27, 94, 63, 0.32)",
  pairWaitBorder: "#93d5ae",
  lightOn: "#93d5ae",
  dotOff: "#404942",
  toastShadow: "rgba(0, 0, 0, 0.45)",
  hint: "#ffb77d",
  errBorder: "rgba(255, 180, 171, 0.55)",
  okBorder: "rgba(147, 213, 174, 0.5)",
  link: "#93d5ae",
  colorScheme: "dark",

  primary: "#93d5ae",
  onPrimary: "#003822",
  primaryContainer: "#1b5e3f",
  onPrimaryContainer: "#93d5ae",
  secondary: "#ffb77d",
  onSecondary: "#4d2600",
  secondaryContainer: "#d97707",
  onSecondaryContainer: "#3c1c00",
  error: "#ffb4ab",
  onError: "#690005",
  errorContainer: "#93000a",
  onErrorContainer: "#ffdad6",
  surface: "#111412",
  surfaceContainerLowest: "#0b0f0c",
  surfaceContainerLow: "#191c1a",
  surfaceContainer: "#1d201e",
  surfaceContainerHigh: "#272b28",
  onSurface: "#e1e3de",
  onSurfaceVariant: "#bfc9c0",
  outline: "#8a938b",
  outlineVariant: "#404942",
};

/** Warm Paper & Forest Light */
const light: ThemePalette = {
  background: "#f8faf5",
  bgGlow: "#e6e9e4",
  card: "#ecefea",
  cardBorder: "#bfc9c0",
  text: "#191c1a",
  textMuted: "#404942",
  textSoft: "#191c1a",
  brand: "#00452a",
  accent: "#00452a",
  accent2: "#1b5e3f",
  accentSoft: "#ffffff",
  inputBg: "#f2f4ef",
  ghostBtn: "#e6e9e4",
  pillBg: "#e6e9e4",
  statusLive: "#1b5e3f",
  statusIdle: "#707972",
  statusBusy: "#b56100",
  statusOk: "#1b5e3f",
  pairWaitBg: "rgba(27, 94, 63, 0.1)",
  pairWaitBorder: "#1b5e3f",
  lightOn: "#00452a",
  dotOff: "#bfc9c0",
  toastShadow: "rgba(25, 28, 26, 0.18)",
  hint: "#904d00",
  errBorder: "rgba(186, 26, 26, 0.5)",
  okBorder: "rgba(27, 94, 63, 0.45)",
  link: "#00452a",
  colorScheme: "light",

  primary: "#00452a",
  onPrimary: "#ffffff",
  primaryContainer: "#1b5e3f",
  onPrimaryContainer: "#93d5ae",
  secondary: "#904d00",
  onSecondary: "#ffffff",
  secondaryContainer: "#ffdcc3",
  onSecondaryContainer: "#4d2600",
  error: "#ba1a1a",
  onError: "#ffffff",
  errorContainer: "#ffdad6",
  onErrorContainer: "#93000a",
  surface: "#f8faf5",
  surfaceContainerLowest: "#ffffff",
  surfaceContainerLow: "#f2f4ef",
  surfaceContainer: "#ecefea",
  surfaceContainerHigh: "#e6e9e4",
  onSurface: "#191c1a",
  onSurfaceVariant: "#404942",
  outline: "#707972",
  outlineVariant: "#bfc9c0",
};

const amoled: ThemePalette = {
  background: "#000000",
  bgGlow: "#0a0a14",
  card: "#0a0a0a",
  cardBorder: "rgba(255, 255, 255, 0.14)",
  text: "#f2f2f2",
  textMuted: "#9a9a9a",
  textSoft: "#d0d0d0",
  brand: "#9ec1ff",
  accent: "#5b8cff",
  accent2: "#7aa2ff",
  accentSoft: "#0b1428",
  inputBg: "#050505",
  ghostBtn: "#141414",
  pillBg: "#141414",
  statusLive: "#3dcea2",
  statusIdle: "#6b6b6b",
  statusBusy: "#f0b35a",
  statusOk: "#6ddea6",
  pairWaitBg: "rgba(91, 140, 255, 0.14)",
  pairWaitBorder: "rgba(91, 140, 255, 0.55)",
  lightOn: "#d6e4ff",
  dotOff: "#333333",
  toastShadow: "rgba(0, 0, 0, 0.55)",
  hint: "#f0b35a",
  errBorder: "rgba(240, 120, 90, 0.55)",
  okBorder: "rgba(61, 206, 162, 0.45)",
  link: "#9ec1ff",
  colorScheme: "dark",

  primary: "#9ec1ff",
  onPrimary: "#061838",
  primaryContainer: "#162d59",
  onPrimaryContainer: "#d6e4ff",
  secondary: "#f0b35a",
  onSecondary: "#3d2600",
  secondaryContainer: "#5c3b00",
  onSecondaryContainer: "#ffdcc3",
  error: "#ffb4ab",
  onError: "#690005",
  errorContainer: "#93000a",
  onErrorContainer: "#ffdad6",
  surface: "#000000",
  surfaceContainerLowest: "#000000",
  surfaceContainerLow: "#070707",
  surfaceContainer: "#0e0e0e",
  surfaceContainerHigh: "#191919",
  onSurface: "#f2f2f2",
  onSurfaceVariant: "#9a9a9a",
  outline: "#666666",
  outlineVariant: "#262626",
};

const hacker: ThemePalette = {
  background: "#020805",
  bgGlow: "#0a2818",
  card: "#06140c",
  cardBorder: "rgba(0, 255, 102, 0.22)",
  text: "#c8ffd4",
  textMuted: "#6fb87f",
  textSoft: "#9be0ab",
  brand: "#39ff88",
  accent: "#00ff66",
  accent2: "#39ff88",
  accentSoft: "#002610",
  inputBg: "#031008",
  ghostBtn: "#0c1c12",
  pillBg: "#0c1c12",
  statusLive: "#00ff66",
  statusIdle: "#4a7a58",
  statusBusy: "#c8ff4a",
  statusOk: "#39ff88",
  pairWaitBg: "rgba(0, 255, 102, 0.1)",
  pairWaitBorder: "rgba(0, 255, 102, 0.55)",
  lightOn: "#b8ffc8",
  dotOff: "#244433",
  toastShadow: "rgba(0, 0, 0, 0.45)",
  hint: "#c8ff4a",
  errBorder: "rgba(255, 80, 80, 0.55)",
  okBorder: "rgba(0, 255, 102, 0.45)",
  link: "#39ff88",
  colorScheme: "dark",

  primary: "#39ff88",
  onPrimary: "#021f0e",
  primaryContainer: "#0a331b",
  onPrimaryContainer: "#b8ffc8",
  secondary: "#c8ff4a",
  onSecondary: "#1c2b00",
  secondaryContainer: "#2f4700",
  onSecondaryContainer: "#e4ff9e",
  error: "#ff8080",
  onError: "#3d0000",
  errorContainer: "#660000",
  onErrorContainer: "#ffd6d6",
  surface: "#020805",
  surfaceContainerLowest: "#010503",
  surfaceContainerLow: "#041009",
  surfaceContainer: "#06140c",
  surfaceContainerHigh: "#0c1c12",
  onSurface: "#c8ffd4",
  onSurfaceVariant: "#6fb87f",
  outline: "#4a7a58",
  outlineVariant: "#1c3826",
};

const monokai: ThemePalette = {
  background: "#272822",
  bgGlow: "#3a3b34",
  card: "#2f302a",
  cardBorder: "rgba(248, 248, 242, 0.14)",
  text: "#f8f8f2",
  textMuted: "#a6a595",
  textSoft: "#e6e6d8",
  brand: "#66d9ef",
  accent: "#f92672",
  accent2: "#fd971f",
  accentSoft: "#2b0b17",
  inputBg: "#1e1f1a",
  ghostBtn: "#3a3b34",
  pillBg: "#3a3b34",
  statusLive: "#a6e22e",
  statusIdle: "#75715e",
  statusBusy: "#e6db74",
  statusOk: "#a6e22e",
  pairWaitBg: "rgba(249, 38, 114, 0.12)",
  pairWaitBorder: "rgba(249, 38, 114, 0.55)",
  lightOn: "#f8f8f2",
  dotOff: "#55564d",
  toastShadow: "rgba(0, 0, 0, 0.4)",
  hint: "#e6db74",
  errBorder: "rgba(249, 38, 114, 0.55)",
  okBorder: "rgba(166, 226, 46, 0.45)",
  link: "#66d9ef",
  colorScheme: "dark",

  primary: "#a6e22e",
  onPrimary: "#1d2605",
  primaryContainer: "#3d4d17",
  onPrimaryContainer: "#d8f596",
  secondary: "#fd971f",
  onSecondary: "#381c00",
  secondaryContainer: "#5c3000",
  onSecondaryContainer: "#ffd8a8",
  error: "#f92672",
  onError: "#2b0010",
  errorContainer: "#5c0726",
  onErrorContainer: "#ffbfd6",
  surface: "#272822",
  surfaceContainerLowest: "#1e1f1a",
  surfaceContainerLow: "#2b2c26",
  surfaceContainer: "#2f302a",
  surfaceContainerHigh: "#3a3b34",
  onSurface: "#f8f8f2",
  onSurfaceVariant: "#a6a595",
  outline: "#75715e",
  outlineVariant: "#49483e",
};

const github: ThemePalette = {
  background: "#0d1117",
  bgGlow: "#161b22",
  card: "#161b22",
  cardBorder: "#30363d",
  text: "#e6edf3",
  textMuted: "#8b949e",
  textSoft: "#c9d1d9",
  brand: "#79c0ff",
  accent: "#58a6ff",
  accent2: "#79c0ff",
  accentSoft: "#0c2d6b",
  inputBg: "#010409",
  ghostBtn: "#21262d",
  pillBg: "#21262d",
  statusLive: "#3fb950",
  statusIdle: "#8b949e",
  statusBusy: "#d29922",
  statusOk: "#3fb950",
  pairWaitBg: "rgba(88, 166, 255, 0.12)",
  pairWaitBorder: "rgba(88, 166, 255, 0.55)",
  lightOn: "#79c0ff",
  dotOff: "#484f58",
  toastShadow: "rgba(0, 0, 0, 0.45)",
  hint: "#d29922",
  errBorder: "rgba(248, 81, 73, 0.55)",
  okBorder: "rgba(63, 185, 80, 0.45)",
  link: "#79c0ff",
  colorScheme: "dark",

  primary: "#58a6ff",
  onPrimary: "#041a33",
  primaryContainer: "#1f3d66",
  onPrimaryContainer: "#c9e2ff",
  secondary: "#d29922",
  onSecondary: "#302000",
  secondaryContainer: "#4d3500",
  onSecondaryContainer: "#f5d790",
  error: "#ff7b72",
  onError: "#3d0603",
  errorContainer: "#6e110b",
  onErrorContainer: "#ffd8d6",
  surface: "#0d1117",
  surfaceContainerLowest: "#010409",
  surfaceContainerLow: "#11161d",
  surfaceContainer: "#161b22",
  surfaceContainerHigh: "#21262d",
  onSurface: "#e6edf3",
  onSurfaceVariant: "#8b949e",
  outline: "#6e7681",
  outlineVariant: "#30363d",
};

export function paletteForTheme(theme: ResolvedTheme): ThemePalette {
  switch (theme) {
    case "light":
      return light;
    case "amoled":
      return amoled;
    case "hacker":
      return hacker;
    case "monokai":
      return monokai;
    case "github":
      return github;
    case "dark":
    default:
      return dark;
  }
}

/** Apply palette tokens onto `document.documentElement` CSS variables. */
export function applyThemePalette(theme: ResolvedTheme): void {
  const p = paletteForTheme(theme);
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = p.colorScheme;
  root.style.setProperty("--bg", p.background);
  root.style.setProperty("--bg-glow", p.bgGlow);
  root.style.setProperty("--text", p.text);
  root.style.setProperty("--text-muted", p.textMuted);
  root.style.setProperty("--text-soft", p.textSoft);
  root.style.setProperty("--brand", p.brand);
  root.style.setProperty("--accent", p.accent);
  root.style.setProperty("--accent-2", p.accent2);
  root.style.setProperty("--accent-soft", p.accentSoft);
  root.style.setProperty("--nav-bg", p.surfaceContainer);
  root.style.setProperty("--card-bg", p.surfaceContainer);
  root.style.setProperty("--border", p.outlineVariant);
  root.style.setProperty("--border-strong", p.outlineVariant);
  root.style.setProperty("--input-bg", p.surfaceContainerLow);
  root.style.setProperty("--ghost", p.surfaceContainerHigh);
  root.style.setProperty("--pill-bg", p.surfaceContainerHigh);
  root.style.setProperty("--status-live", p.statusLive);
  root.style.setProperty("--status-idle", p.statusIdle);
  root.style.setProperty("--status-busy", p.statusBusy);
  root.style.setProperty("--status-ok", p.statusOk);
  root.style.setProperty("--pair-bg", p.pairWaitBg);
  root.style.setProperty("--pair-border", p.pairWaitBorder);
  root.style.setProperty("--light-on", p.lightOn);
  root.style.setProperty("--dot-off", p.dotOff);
  root.style.setProperty("--toast-shadow", p.toastShadow);
  root.style.setProperty("--hint", p.hint);
  root.style.setProperty("--err-border", p.errBorder);
  root.style.setProperty("--ok-border", p.okBorder);
  root.style.setProperty("--link", p.link);

  // Material 3 tonal tokens
  root.style.setProperty("--primary", p.primary);
  root.style.setProperty("--on-primary", p.onPrimary);
  root.style.setProperty("--primary-container", p.primaryContainer);
  root.style.setProperty("--on-primary-container", p.onPrimaryContainer);
  root.style.setProperty("--secondary", p.secondary);
  root.style.setProperty("--on-secondary", p.onSecondary);
  root.style.setProperty("--secondary-container", p.secondaryContainer);
  root.style.setProperty("--on-secondary-container", p.onSecondaryContainer);
  root.style.setProperty("--error", p.error);
  root.style.setProperty("--on-error", p.onError);
  root.style.setProperty("--error-container", p.errorContainer);
  root.style.setProperty("--on-error-container", p.onErrorContainer);
  root.style.setProperty("--surface", p.surface);
  root.style.setProperty(
    "--surface-container-lowest",
    p.surfaceContainerLowest,
  );
  root.style.setProperty("--surface-container-low", p.surfaceContainerLow);
  root.style.setProperty("--surface-container", p.surfaceContainer);
  root.style.setProperty("--surface-container-high", p.surfaceContainerHigh);
  root.style.setProperty("--on-surface", p.onSurface);
  root.style.setProperty("--on-surface-variant", p.onSurfaceVariant);
  root.style.setProperty("--outline", p.outline);
  root.style.setProperty("--outline-variant", p.outlineVariant);
}
