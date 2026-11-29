import { paintCaptions } from "@app/captions/painter";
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

          const captionTheme = AppearanceState.theme();
          paintCaptions(
            cx,
            size,
            captionTheme,
            {
              finalized: finalizedSamples.slice(
                0,
                captionTheme.finalizedSegments,
              ),
              partial: currentSample,
            },
            { baseWidth: 1920 },
          );
        }}
      />
    </Card>
  );
};
