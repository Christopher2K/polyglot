import type { CaptionText, CaptionTheme } from "./theme";

/** The 2D-context surface both the NSH canvas and the browser canvas offer. */
export type CaptionPainterContext = {
  /** CSS font shorthand, as both canvases parse it. */
  font: string;
  /** Text or paint; strings cover both canvases. */
  fillStyle: string | object;
  /** 0..1 for the drawing that follows. */
  globalAlpha: number | object;
  /** Shadow color; transparent disables it. */
  shadowColor: string;
  /** Shadow blur in points. */
  shadowBlur: number;
  /** Horizontal shadow offset in points. */
  shadowOffsetX: number;
  /** Vertical shadow offset in points. */
  shadowOffsetY: number;
  /** Where text sits horizontally relative to its x. */
  textAlign: "start" | "end" | "left" | "right" | "center";
  /** Where text sits vertically relative to its y. */
  textBaseline:
    | "alphabetic"
    | "top"
    | "hanging"
    | "middle"
    | "ideographic"
    | "bottom";
  /** Saves the drawing state. */
  save(): void;
  /** Restores the last saved drawing state. */
  restore(): void;
  /** Starts a new path. */
  beginPath(): void;
  /** Adds a rounded rectangle to the current path. */
  roundRect(
    x: number,
    y: number,
    width: number,
    height: number,
    radii?: number,
  ): void;
  /** Fills the current path. */
  fill(): void;
  /** Measures text with the current font. */
  measureText(text: string): { width: number };
  /** Draws one line of text. */
  fillText(text: string, x: number, y: number): void;
};

/** How the painter maps theme pixels onto the surface. */
export type CaptionPaintOptions = {
  /** The viewport width the theme's pixel values were authored for. */
  baseWidth?: number;
};

/** The viewport width the appearance controls are tuned against. */
const BASE_WIDTH = 1920;

/**
 * Paints the translated caption block. Used by the NSH sample preview and the
 * browser overlay, so both render identical layout, wrapping, and colors.
 * Finalized and in-progress text share one style: the overlay reads as a
 * single caption block.
 */
export const paintCaptions = (
  cx: CaptionPainterContext,
  size: { width: number; height: number },
  theme: CaptionTheme,
  captions: CaptionText,
  options: CaptionPaintOptions = {},
): void => {
  const { width, height } = size;
  const scale = width > 0 ? width / (options.baseWidth ?? BASE_WIDTH) : 0.5;

  const finalizedCount = Math.max(
    0,
    Math.min(Math.floor(theme.finalizedSegments), captions.finalized.length),
  );
  const finalized = finalizedCount
    ? captions.finalized.slice(captions.finalized.length - finalizedCount)
    : [];
  const partial = captions.partial.trim();
  if (finalized.length === 0 && partial === "") {
    return;
  }

  const fontFamily = JSON.stringify(theme.fontFamily);
  const captionSize = Math.max(1, theme.captionSize * scale);
  const captionWeight = Number(theme.fontWeight);
  const lineStep = captionSize * theme.lineHeight;
  const padding = theme.backgroundPadding * scale;
  const radius = theme.cornerRadius * scale;
  const pagePadding = theme.pagePadding * scale;
  const maxWidth = theme.maxWidth * scale;
  const horizontalOffset = theme.horizontalOffset * scale;
  const verticalOffset = theme.verticalOffset * scale;
  const backgroundOpacity = theme.backgroundOpacity / 100;
  const textOpacity = theme.textOpacity / 100;
  const textColor = theme.textColor;
  const backgroundColor = theme.backgroundColor;
  const textShadow = theme.textShadow;
  const alignment = theme.textAlignment;
  const placement = theme.placement;

  const captionFont = `${captionWeight} ${captionSize}px ${fontFamily}`;
  const captionMaxWidth = Math.max(
    0,
    Math.min(maxWidth, width - pagePadding * 2),
  );
  const textMaxWidth = Math.max(1, captionMaxWidth - padding * 2);

  const wrap = (text: string): string[] => {
    cx.font = captionFont;
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = "";

    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (!line || cx.measureText(candidate).width <= textMaxWidth) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }

    if (line) {
      lines.push(line);
    }

    return lines;
  };

  const segments = partial ? [...finalized, partial] : finalized;
  const lines = segments.flatMap(wrap);

  cx.font = captionFont;
  const contentWidth = lines.reduce(
    (widest, line) => Math.max(widest, cx.measureText(line).width),
    0,
  );

  const captionWidth = Math.min(captionMaxWidth, contentWidth + padding * 2);
  const captionHeight = lines.length * lineStep + padding * 2;

  if (captionWidth <= 0 || captionHeight <= 0) {
    return;
  }

  const minX = Math.min(pagePadding, width);
  const maxX = Math.max(minX, width - pagePadding - captionWidth);
  const captionX = Math.min(
    Math.max((width - captionWidth) / 2 + horizontalOffset, minX),
    maxX,
  );
  const rawY =
    placement === "top"
      ? verticalOffset
      : placement === "center"
        ? (height - captionHeight) / 2 + verticalOffset
        : height - verticalOffset - captionHeight;
  const captionY = Math.min(
    Math.max(rawY, 0),
    Math.max(0, height - captionHeight),
  );

  if (backgroundOpacity > 0) {
    cx.save();
    cx.globalAlpha = backgroundOpacity;
    cx.shadowColor = "rgba(0,0,0,0.35)";
    cx.shadowBlur = 16 * scale;
    cx.shadowOffsetX = 0;
    cx.shadowOffsetY = 4 * scale;
    cx.beginPath();
    cx.roundRect(
      captionX,
      captionY,
      captionWidth,
      captionHeight,
      Math.min(radius, captionWidth / 2, captionHeight / 2),
    );
    cx.fillStyle = backgroundColor;
    cx.fill();
    cx.restore();
  }

  const textX =
    alignment === "left"
      ? captionX + padding
      : alignment === "right"
        ? captionX + captionWidth - padding
        : captionX + captionWidth / 2;

  cx.font = captionFont;
  cx.textAlign = alignment;
  cx.textBaseline = "middle";
  cx.fillStyle = textColor;
  cx.globalAlpha = textOpacity;

  if (textShadow) {
    cx.shadowColor = "rgba(0,0,0,0.72)";
    cx.shadowBlur = 4 * scale;
    cx.shadowOffsetX = 0;
    cx.shadowOffsetY = 1 * scale;
  } else {
    cx.shadowColor = "transparent";
    cx.shadowBlur = 0;
    cx.shadowOffsetX = 0;
    cx.shadowOffsetY = 0;
  }

  const textTop = captionY + padding;
  for (const [index, line] of lines.entries()) {
    cx.fillText(line, textX, textTop + index * lineStep + lineStep / 2);
  }

  cx.globalAlpha = 1;
  cx.shadowColor = "transparent";
  cx.shadowBlur = 0;
  cx.shadowOffsetX = 0;
  cx.shadowOffsetY = 0;
};
