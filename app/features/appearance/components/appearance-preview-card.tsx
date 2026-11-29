import { Badge, Button, Card } from "@app/components";
import { theme, useThemeColors } from "@app/styles/theme";
import { Canvas, View } from "nsh";
import { AppearanceState } from "../appearance-state";

const finalizedSamples = [
  "Today we’re exploring a new scene in OBS.",
  "Captions stay readable over bright or dark footage.",
  "Layout, color, and timing update without a restart.",
  "Longer lines wrap inside the configured width.",
  "Finalized text fades to the chosen opacity.",
];
const currentSample = "And your viewers can follow along in real time.";

/** Sample-only caption preview driven by the live appearance state. */
export const AppearancePreviewCard = () => {
  const colors = useThemeColors();

  return (
    <Card
      testID="appearance-preview-card"
      title="Caption preview"
      description="Shared Canvas painter · theme edits apply to OBS without a refresh"
      style={{ width: "100%", height: 370, flexShrink: 0 }}
      actions={
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.sm,
          }}
        >
          <Badge label="Sample only" tone="accent" dot={false} />
          <Button
            label="Reset to defaults"
            tone="ghost"
            size="sm"
            onPress={AppearanceState.resetAppearance}
          />
        </View>
      }
    >
      <Canvas
        accessibilityLabel="Sample translated captions over abstract game footage"
        style={{
          width: "100%",
          height: "100%",
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: colors().border,
          borderRadius: theme.radii[10],
          overflow: "hidden",
        }}
        draw={(cx, size) => {
          const palette = colors();
          const { width, height } = size;
          const scale = width > 0 ? width / 1920 : 0.5;

          const fontFamily = JSON.stringify(AppearanceState.fontFamily());
          const captionSize = Math.max(
            1,
            AppearanceState.captionSize() * scale,
          );
          const finalizedSize = Math.max(
            1,
            AppearanceState.finalizedSize() * scale,
          );
          const captionWeight = Number(AppearanceState.fontWeight());
          const lineHeight = AppearanceState.lineHeight();
          const finalizedLineHeight = finalizedSize * lineHeight;
          const captionLineHeight = captionSize * lineHeight;
          const padding = AppearanceState.backgroundPadding() * scale;
          const radius = AppearanceState.cornerRadius() * scale;
          const pagePadding = AppearanceState.pagePadding() * scale;
          const maxWidth = AppearanceState.maxWidth() * scale;
          const horizontalOffset = AppearanceState.horizontalOffset() * scale;
          const verticalOffset = AppearanceState.verticalOffset() * scale;
          const backgroundOpacity = AppearanceState.backgroundOpacity() / 100;
          const finalizedOpacity = AppearanceState.finalizedOpacity() / 100;
          const textOpacity = AppearanceState.textOpacity() / 100;
          const textColor = AppearanceState.textColor();
          const backgroundColor = AppearanceState.backgroundColor();
          const textShadow = AppearanceState.textShadow();
          const alignment = AppearanceState.textAlignment();
          const placement = AppearanceState.placement();
          const finalizedCount = Math.max(
            0,
            Math.min(
              AppearanceState.finalizedSegments(),
              finalizedSamples.length,
            ),
          );

          const background = cx.createLinearGradient(0, 0, width, height);
          background.addColorStop(0, palette.faint);
          background.addColorStop(0.58, palette.surfaceSubtle);
          background.addColorStop(1, palette.accentSoft);
          cx.fillStyle = background;
          cx.fillRect(0, 0, width, height);

          const drawPolygon = (points: [number, number][], color: string) => {
            const [first, ...rest] = points;
            if (!first) return;
            cx.beginPath();
            cx.moveTo(first[0] * width, first[1] * height);
            for (const point of rest) {
              cx.lineTo(point[0] * width, point[1] * height);
            }
            cx.closePath();
            cx.fillStyle = color;
            cx.fill();
          };

          cx.save();
          cx.globalAlpha = 0.72;
          drawPolygon(
            [
              [0, 0.66],
              [0.12, 0.49],
              [0.23, 0.64],
              [0.38, 0.41],
              [0.52, 0.62],
              [0.68, 0.46],
              [0.81, 0.63],
              [0.92, 0.51],
              [1, 0.6],
              [1, 1],
              [0, 1],
            ],
            palette.border,
          );
          cx.globalAlpha = 0.8;
          drawPolygon(
            [
              [0, 0.75],
              [0.18, 0.59],
              [0.36, 0.75],
              [0.57, 0.56],
              [0.76, 0.74],
              [0.91, 0.61],
              [1, 0.69],
              [1, 1],
              [0, 1],
            ],
            palette.surface,
          );
          cx.restore();

          cx.fillStyle = palette.ink;
          cx.globalAlpha = 0.82;
          cx.font = '600 10px "Geist"';
          cx.textAlign = "left";
          cx.textBaseline = "top";
          cx.fillText("ABSTRACT GAME FOOTAGE", 16, 14);
          cx.globalAlpha = 1;

          const viewportLabel = `1920 × 1080 · ${Math.round(scale * 100)}%`;
          cx.font = '400 10px "JetBrains Mono"';
          const viewportWidth = cx.measureText(viewportLabel).width + 16;
          const viewportX = width - viewportWidth - 14;
          cx.beginPath();
          cx.roundRect(viewportX, 12, viewportWidth, 22, theme.radii[6]);
          cx.fillStyle = palette.captionBackground;
          cx.fill();
          cx.fillStyle = palette.captionText;
          cx.textBaseline = "middle";
          cx.fillText(viewportLabel, viewportX + 8, 23);

          const captionFont = `${captionWeight} ${captionSize}px ${fontFamily}`;
          const finalizedFont = `500 ${finalizedSize}px ${fontFamily}`;
          const captionMaxWidth = Math.max(
            0,
            Math.min(maxWidth, width - pagePadding * 2),
          );
          const textMaxWidth = Math.max(1, captionMaxWidth - padding * 2);

          const wrap = (text: string, font: string): string[] => {
            cx.font = font;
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

          const finalizedLines = finalizedSamples
            .slice(0, finalizedCount)
            .flatMap((line) => wrap(line, finalizedFont));
          const currentLines = wrap(currentSample, captionFont);

          cx.font = finalizedFont;
          const finalizedWidth = finalizedLines.reduce(
            (widest, line) => Math.max(widest, cx.measureText(line).width),
            0,
          );
          cx.font = captionFont;
          const currentWidth = currentLines.reduce(
            (widest, line) => Math.max(widest, cx.measureText(line).width),
            0,
          );

          const contentWidth = Math.max(finalizedWidth, currentWidth);
          const captionWidth = Math.min(
            captionMaxWidth,
            contentWidth + padding * 2,
          );
          const captionHeight =
            finalizedLines.length * finalizedLineHeight +
            currentLines.length * captionLineHeight +
            padding * 2;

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

          const drawLines = (
            lines: string[],
            top: number,
            font: string,
            alpha: number,
            lineStep: number,
          ) => {
            if (!lines.length) return;

            cx.font = font;
            cx.textAlign = alignment;
            cx.textBaseline = "middle";
            cx.fillStyle = textColor;
            cx.globalAlpha = alpha;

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

            for (const [index, line] of lines.entries()) {
              cx.fillText(line, textX, top + index * lineStep + lineStep / 2);
            }

            cx.globalAlpha = 1;
            cx.shadowColor = "transparent";
            cx.shadowBlur = 0;
            cx.shadowOffsetX = 0;
            cx.shadowOffsetY = 0;
          };

          const textTop = captionY + padding;
          drawLines(
            finalizedLines,
            textTop,
            finalizedFont,
            finalizedOpacity,
            finalizedLineHeight,
          );
          drawLines(
            currentLines,
            textTop + finalizedLines.length * finalizedLineHeight,
            captionFont,
            textOpacity,
            captionLineHeight,
          );
        }}
      />
    </Card>
  );
};
