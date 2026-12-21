export type ThemePreference =
  "system" | "light" | "dark" | "amoled" | "hacker" | "monokai" | "github";

export type ResolvedTheme = Exclude<ThemePreference, "system">;

export type ThemeColors = {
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

  // Semantic aliases used across screens
  background: string;
  card: string;
  cardBorder: string;
  text: string;
  textMuted: string;
  textSoft: string;
  brand: string;
  accent: string;
  accentSoft: string;
  inputBg: string;
  inputBorder: string;
  placeholder: string;
  ghostBtn: string;
  segmentBg: string;
  statusLive: string;
  statusIdle: string;
  statusBusy: string;
  peerChipBg: string;
  peerChipText: string;
  divider: string;
  hairline: string;
  switchTrackOff: string;
  switchTrackOn: string;
  switchThumb: string;
  heroGlow: string;
  pairWaitBg: string;
  pairWaitBorder: string;
};

/** Deep Forest Material 3 Dark */
export const darkColors: ThemeColors = {
  primary: "#93D5AE",
  onPrimary: "#003822",
  primaryContainer: "#1B5E3F",
  onPrimaryContainer: "#93D5AE",
  secondary: "#FFB77D",
  onSecondary: "#4D2600",
  secondaryContainer: "#D97707",
  onSecondaryContainer: "#3C1C00",
  error: "#FFB4AB",
  onError: "#690005",
  errorContainer: "#93000A",
  onErrorContainer: "#FFDAD6",
  surface: "#111412",
  surfaceContainerLowest: "#0B0F0C",
  surfaceContainerLow: "#191C1A",
  surfaceContainer: "#1D201E",
  surfaceContainerHigh: "#272B28",
  onSurface: "#E1E3DE",
  onSurfaceVariant: "#BFC9C0",
  outline: "#8A938B",
  outlineVariant: "#404942",

  background: "#111412",
  card: "#1D201E",
  cardBorder: "#404942",
  text: "#E1E3DE",
  textMuted: "#BFC9C0",
  textSoft: "#E1E3DE",
  brand: "#93D5AE",
  accent: "#93D5AE",
  accentSoft: "#003822",
  inputBg: "#191C1A",
  inputBorder: "#404942",
  placeholder: "#8A938B",
  ghostBtn: "#272B28",
  segmentBg: "#191C1A",
  statusLive: "#93D5AE",
  statusIdle: "#8A938B",
  statusBusy: "#FFB77D",
  peerChipBg: "#1B5E3F",
  peerChipText: "#93D5AE",
  divider: "#404942",
  hairline: "#272B28",
  switchTrackOff: "#272B28",
  switchTrackOn: "#93D5AE",
  switchThumb: "#003822",
  heroGlow: "rgba(147,213,174,0.08)",
  pairWaitBg: "rgba(27,94,63,0.28)",
  pairWaitBorder: "#93D5AE",
};

/** Warm Paper & Forest Light */
export const lightColors: ThemeColors = {
  primary: "#00452A",
  onPrimary: "#FFFFFF",
  primaryContainer: "#1B5E3F",
  onPrimaryContainer: "#93D5AE",
  secondary: "#904D00",
  onSecondary: "#FFFFFF",
  secondaryContainer: "#FFDCC3",
  onSecondaryContainer: "#4D2600",
  error: "#BA1A1A",
  onError: "#FFFFFF",
  errorContainer: "#FFDAD6",
  onErrorContainer: "#93000A",
  surface: "#F8FAF5",
  surfaceContainerLowest: "#FFFFFF",
  surfaceContainerLow: "#F2F4EF",
  surfaceContainer: "#ECEFEA",
  surfaceContainerHigh: "#E6E9E4",
  onSurface: "#191C1A",
  onSurfaceVariant: "#404942",
  outline: "#707972",
  outlineVariant: "#BFC9C0",

  background: "#F8FAF5",
  card: "#ECEFEA",
  cardBorder: "#BFC9C0",
  text: "#191C1A",
  textMuted: "#404942",
  textSoft: "#191C1A",
  brand: "#00452A",
  accent: "#00452A",
  accentSoft: "#FFFFFF",
  inputBg: "#F2F4EF",
  inputBorder: "#BFC9C0",
  placeholder: "#707972",
  ghostBtn: "#E6E9E4",
  segmentBg: "#F2F4EF",
  statusLive: "#1B5E3F",
  statusIdle: "#707972",
  statusBusy: "#B56100",
  peerChipBg: "#1B5E3F",
  peerChipText: "#93D5AE",
  divider: "#BFC9C0",
  hairline: "#D7DFD8",
  switchTrackOff: "#E6E9E4",
  switchTrackOn: "#00452A",
  switchThumb: "#FFFFFF",
  heroGlow: "rgba(0,69,42,0.06)",
  pairWaitBg: "rgba(27,94,63,0.1)",
  pairWaitBorder: "#1B5E3F",
};

export const amoledColors: ThemeColors = {
  primary: "#9EC1FF",
  onPrimary: "#061838",
  primaryContainer: "#162D59",
  onPrimaryContainer: "#D6E4FF",
  secondary: "#F0B35A",
  onSecondary: "#3D2600",
  secondaryContainer: "#5C3B00",
  onSecondaryContainer: "#FFDCC3",
  error: "#FFB4AB",
  onError: "#690005",
  errorContainer: "#93000A",
  onErrorContainer: "#FFDAD6",
  surface: "#000000",
  surfaceContainerLowest: "#000000",
  surfaceContainerLow: "#070707",
  surfaceContainer: "#0E0E0E",
  surfaceContainerHigh: "#191919",
  onSurface: "#F2F2F2",
  onSurfaceVariant: "#9A9A9A",
  outline: "#666666",
  outlineVariant: "#262626",

  background: "#000000",
  card: "#0E0E0E",
  cardBorder: "#262626",
  text: "#F2F2F2",
  textMuted: "#9A9A9A",
  textSoft: "#D0D0D0",
  brand: "#9EC1FF",
  accent: "#9EC1FF",
  accentSoft: "#061838",
  inputBg: "#070707",
  inputBorder: "#262626",
  placeholder: "#6B6B6B",
  ghostBtn: "#191919",
  segmentBg: "#070707",
  statusLive: "#3DCEA2",
  statusIdle: "#6B6B6B",
  statusBusy: "#F0B35A",
  peerChipBg: "#162D59",
  peerChipText: "#D6E4FF",
  divider: "#262626",
  hairline: "#191919",
  switchTrackOff: "#191919",
  switchTrackOn: "#9EC1FF",
  switchThumb: "#061838",
  heroGlow: "rgba(91,140,255,0.1)",
  pairWaitBg: "rgba(91,140,255,0.14)",
  pairWaitBorder: "#9EC1FF",
};

export const hackerColors: ThemeColors = {
  primary: "#39FF88",
  onPrimary: "#021F0E",
  primaryContainer: "#0A331B",
  onPrimaryContainer: "#B8FFC8",
  secondary: "#C8FF4A",
  onSecondary: "#1C2B00",
  secondaryContainer: "#2F4700",
  onSecondaryContainer: "#E4FF9E",
  error: "#FF8080",
  onError: "#3D0000",
  errorContainer: "#660000",
  onErrorContainer: "#FFD6D6",
  surface: "#020805",
  surfaceContainerLowest: "#010503",
  surfaceContainerLow: "#041009",
  surfaceContainer: "#06140C",
  surfaceContainerHigh: "#0C1C12",
  onSurface: "#C8FFD4",
  onSurfaceVariant: "#6FB87F",
  outline: "#4A7A58",
  outlineVariant: "#1C3826",

  background: "#020805",
  card: "#06140C",
  cardBorder: "#1C3826",
  text: "#C8FFD4",
  textMuted: "#6FB87F",
  textSoft: "#9BE0AB",
  brand: "#39FF88",
  accent: "#39FF88",
  accentSoft: "#021F0E",
  inputBg: "#041009",
  inputBorder: "#1C3826",
  placeholder: "#4A7A58",
  ghostBtn: "#0C1C12",
  segmentBg: "#041009",
  statusLive: "#00FF66",
  statusIdle: "#4A7A58",
  statusBusy: "#C8FF4A",
  peerChipBg: "#0A331B",
  peerChipText: "#B8FFC8",
  divider: "#1C3826",
  hairline: "#0C1C12",
  switchTrackOff: "#0C1C12",
  switchTrackOn: "#39FF88",
  switchThumb: "#021F0E",
  heroGlow: "rgba(0,255,102,0.1)",
  pairWaitBg: "rgba(0,255,102,0.1)",
  pairWaitBorder: "#39FF88",
};

export const monokaiColors: ThemeColors = {
  primary: "#A6E22E",
  onPrimary: "#1D2605",
  primaryContainer: "#3D4D17",
  onPrimaryContainer: "#D8F596",
  secondary: "#FD971F",
  onSecondary: "#381C00",
  secondaryContainer: "#5C3000",
  onSecondaryContainer: "#FFD8A8",
  error: "#F92672",
  onError: "#2B0010",
  errorContainer: "#5C0726",
  onErrorContainer: "#FFBFD6",
  surface: "#272822",
  surfaceContainerLowest: "#1E1F1A",
  surfaceContainerLow: "#2B2C26",
  surfaceContainer: "#2F302A",
  surfaceContainerHigh: "#3A3B34",
  onSurface: "#F8F8F2",
  onSurfaceVariant: "#A6A595",
  outline: "#75715E",
  outlineVariant: "#49483E",

  background: "#272822",
  card: "#2F302A",
  cardBorder: "#49483E",
  text: "#F8F8F2",
  textMuted: "#A6A595",
  textSoft: "#E6E6D8",
  brand: "#66D9EF",
  accent: "#A6E22E",
  accentSoft: "#1D2605",
  inputBg: "#2B2C26",
  inputBorder: "#49483E",
  placeholder: "#75715E",
  ghostBtn: "#3A3B34",
  segmentBg: "#1E1F1A",
  statusLive: "#A6E22E",
  statusIdle: "#75715E",
  statusBusy: "#E6DB74",
  peerChipBg: "#3D4D17",
  peerChipText: "#D8F596",
  divider: "#49483E",
  hairline: "#3A3B34",
  switchTrackOff: "#3A3B34",
  switchTrackOn: "#A6E22E",
  switchThumb: "#1D2605",
  heroGlow: "rgba(166,226,46,0.08)",
  pairWaitBg: "rgba(166,226,46,0.12)",
  pairWaitBorder: "#A6E22E",
};

export const githubColors: ThemeColors = {
  primary: "#58A6FF",
  onPrimary: "#041A33",
  primaryContainer: "#1F3D66",
  onPrimaryContainer: "#C9E2FF",
  secondary: "#D29922",
  onSecondary: "#302000",
  secondaryContainer: "#4D3500",
  onSecondaryContainer: "#F5D790",
  error: "#FF7B72",
  onError: "#3D0603",
  errorContainer: "#6E110B",
  onErrorContainer: "#FFD8D6",
  surface: "#0D1117",
  surfaceContainerLowest: "#010409",
  surfaceContainerLow: "#11161D",
  surfaceContainer: "#161B22",
  surfaceContainerHigh: "#21262D",
  onSurface: "#E6EDF3",
  onSurfaceVariant: "#8B949E",
  outline: "#6E7681",
  outlineVariant: "#30363D",

  background: "#0D1117",
  card: "#161B22",
  cardBorder: "#30363D",
  text: "#E6EDF3",
  textMuted: "#8B949E",
  textSoft: "#C9D1D9",
  brand: "#79C0FF",
  accent: "#58A6FF",
  accentSoft: "#041A33",
  inputBg: "#11161D",
  inputBorder: "#30363D",
  placeholder: "#8B949E",
  ghostBtn: "#21262D",
  segmentBg: "#010409",
  statusLive: "#3FB950",
  statusIdle: "#8B949E",
  statusBusy: "#D29922",
  peerChipBg: "#1F3D66",
  peerChipText: "#C9E2FF",
  divider: "#30363D",
  hairline: "#21262D",
  switchTrackOff: "#21262D",
  switchTrackOn: "#58A6FF",
  switchThumb: "#041A33",
  heroGlow: "rgba(88,166,255,0.1)",
  pairWaitBg: "rgba(88,166,255,0.12)",
  pairWaitBorder: "#58A6FF",
};

export function resolveTheme(
  preference: ThemePreference,
  systemDark: boolean,
): ResolvedTheme {
  if (preference === "system") return systemDark ? "dark" : "light";
  return preference;
}

export function colorsForTheme(theme: ResolvedTheme): ThemeColors {
  switch (theme) {
    case "light":
      return lightColors;
    case "amoled":
      return amoledColors;
    case "hacker":
      return hackerColors;
    case "monokai":
      return monokaiColors;
    case "github":
      return githubColors;
    case "dark":
    default:
      return darkColors;
  }
}
