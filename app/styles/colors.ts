const lightColors = {
  ground: "#F4F5F7",
  sidebar: "#ECEEF1",
  surface: "#FFFFFF",
  surfaceSubtle: "#F0F1F4",
  surfaceHover: "#E6E8EC",
  border: "#D9DDE3",
  borderStrong: "#C4C9D1",
  ink: "#191B20",
  muted: "#606672",
  faint: "#858B96",
  accent: "#C74828",
  accentHover: "#A93B20",
  accentSoft: "#F9E9E4",
  onAccent: "#FFFFFF",
  live: "#167451",
  liveSoft: "#E3F3EB",
  warning: "#925B0B",
  warningSoft: "#FAF0DC",
  danger: "#B53535",
  scrim: "#0B0C0E73",
  transparent: "transparent",
  captionBackground: "#0B0C0ECC",
  captionBackgroundBase: "#000000",
  captionText: "#FFFFFF",
} as const;

const darkColors = {
  ground: "#101114",
  sidebar: "#131418",
  surface: "#17191D",
  surfaceSubtle: "#1D1F24",
  surfaceHover: "#24262C",
  border: "#2B2E35",
  borderStrong: "#3B3F48",
  ink: "#F2F3F5",
  muted: "#A0A5AF",
  faint: "#717783",
  accent: "#F07B54",
  accentHover: "#FF8B64",
  accentSoft: "#38221C",
  onAccent: "#21100A",
  live: "#58C99A",
  liveSoft: "#173128",
  warning: "#E8B85F",
  warningSoft: "#342B1B",
  danger: "#F17D7D",
  scrim: "#000000A6",
  transparent: "transparent",
  captionBackground: "#0B0C0ECC",
  captionBackgroundBase: "#000000",
  captionText: "#FFFFFF",
} as const satisfies Record<keyof typeof lightColors, string>;

/** Semantic controller colors mirrored from the Polyglot Doop tokens. */
export const colors = {
  light: lightColors,
  dark: darkColors,
} as const;

/** Light or dark controller theme. */
export type ColorTheme = keyof typeof colors;

/** Semantic controller color role. */
export type ColorName = keyof typeof lightColors;
