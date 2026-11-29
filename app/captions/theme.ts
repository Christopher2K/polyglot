/** Caption font weights offered by the appearance controls. */
export type CaptionFontWeight = "400" | "500" | "600" | "700";

/** Horizontal alignment of caption lines. */
export type CaptionTextAlignment = "left" | "right" | "center";

/** Where the caption block sits vertically. */
export type CaptionPlacement = "top" | "center" | "bottom";

/**
 * One caption appearance configuration, shared by the controller preview and
 * the OBS overlay. Pixel values are authored for a 1920-wide viewport; the
 * painter scales them to the surface it draws on.
 */
export type CaptionTheme = {
  /** Caption font family name; resolved by the platform's font system. */
  fontFamily: string;
  /** Caption size in px at 1920 wide. */
  captionSize: number;
  /** Caption font weight. */
  fontWeight: CaptionFontWeight;
  /** Caption text color. */
  textColor: string;
  /** Caption background color. */
  backgroundColor: string;
  /** Caption text alignment. */
  textAlignment: CaptionTextAlignment;
  /** Caption placement. */
  placement: CaptionPlacement;
  /** Maximum caption width in px at 1920 wide. */
  maxWidth: number;
  /** Vertical offset in px at 1920 wide. */
  verticalOffset: number;
  /** Horizontal offset in px at 1920 wide. */
  horizontalOffset: number;
  /** Background padding in px at 1920 wide. */
  backgroundPadding: number;
  /** Background corner radius in px at 1920 wide. */
  cornerRadius: number;
  /** Horizontal page padding in px at 1920 wide. */
  pagePadding: number;
  /** Finalized segments kept on screen. */
  finalizedSegments: number;
  /** Line-height multiple. */
  lineHeight: number;
  /** Idle delay before captions fade, in seconds. */
  idleDelay: number;
  /** Fade duration in milliseconds. */
  fadeDuration: number;
  /** Caption text opacity in percent. */
  textOpacity: number;
  /** Background opacity in percent. */
  backgroundOpacity: number;
  /** Whether caption text uses a shadow. */
  textShadow: boolean;
};

/** The translated caption window the painter draws. */
export type CaptionText = {
  /** Completed segments, oldest first. */
  finalized: readonly string[];
  /** The segment still being produced. */
  partial: string;
};
