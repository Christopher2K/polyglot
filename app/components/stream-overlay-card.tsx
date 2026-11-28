import { View } from "nsh";
import type { ViewProps } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Badge } from "./badge";
import { Button, IconButton } from "./button";
import { Card } from "./card";
import { Typography } from "./typography";

/** Numbered OBS setup instruction properties. */
type GuideStepProps = {
  /** Step number shown in the guide. */
  number: number;
  /** Instruction content. */
  children?: ViewProps["children"];
};

const GuideStep = (props: GuideStepProps) => {
  const colors = useThemeColors();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
      }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          flexShrink: 0,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: colors().border,
          borderRadius: theme.radii.pill,
          backgroundColor: colors().surfaceSubtle,
        }}
      >
        <Typography variant="micro" family="mono" color="ink">
          {props.number}
        </Typography>
      </View>
      <Typography
        variant="caption"
        style={{
          lineHeight:
            theme.typography.fontSizes[11] *
            theme.typography.lineHeights.compact,
          flex: 1,
        }}
      >
        {props.children}
      </Typography>
    </View>
  );
};

/** Local overlay URL and Browser Source setup with static preview values. */
export const StreamOverlayCard = () => {
  const colors = useThemeColors();

  return (
    <Card
      style={{ width: "100%" }}
      testID="stream-overlay-card"
      title="Stream overlay"
      description="A transparent Browser Source, served only on this computer"
      actions={<Button label="Open overlay" tone="ghost" size="sm" />}
      contentStyle={{ paddingTop: theme.spacing.lg }}
    >
      <View
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: "1.35fr 1fr",
          gap: theme.spacing.xl,
        }}
      >
        <View style={{ minWidth: 0, gap: theme.spacing.sm }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.xs,
            }}
          >
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: theme.radii.pill,
                backgroundColor: colors().live,
              }}
            />
            <Typography
              variant="micro"
              family="mono"
              color="live"
              weight="semibold"
              style={{ letterSpacing: 0.6 }}
            >
              SERVER RUNNING · 127.0.0.1:43117
            </Typography>
          </View>
          <View
            style={{
              minWidth: 0,
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.xs,
            }}
          >
            <View
              style={{
                flex: 1,
                minWidth: 0,
                height: 40,
                justifyContent: "center",
                paddingHorizontal: theme.spacing.sm,
                borderWidth: 1,
                borderStyle: "solid",
                borderColor: colors().border,
                borderRadius: theme.radii[8],
                backgroundColor: colors().surfaceSubtle,
              }}
            >
              <Typography
                variant="caption"
                family="mono"
                style={{ numberOfLines: 1, textOverflow: "ellipsis" }}
              >
                http://127.0.0.1:43117/overlay?token=••••••••••••
              </Typography>
            </View>
            <Button label="Copy OBS URL" tone="primary" />
            <IconButton
              icon="arrow-square-out"
              label="Open overlay in browser"
              tone="secondary"
            />
          </View>
          <Typography variant="caption">
            The URL stays stable across reconnects. Captions, theme changes, and
            Clear reach OBS without refreshing the source.
          </Typography>
          <Badge
            label="1 OBS source connected"
            tone="neutral"
            style={{ height: 24 }}
          />
        </View>

        <View
          style={{ justifyContent: "space-between", gap: theme.spacing.md }}
        >
          <GuideStep number={1}>
            In OBS, add a{" "}
            <Typography variant="caption" color="ink" weight="medium">
              Browser Source
            </Typography>{" "}
            to your scene.
          </GuideStep>
          <GuideStep number={2}>
            Paste the copied URL and set the source to{" "}
            <Typography variant="caption" color="ink" weight="medium">
              1920 × 1080
            </Typography>
            .
          </GuideStep>
          <GuideStep number={3}>
            Leave{" "}
            <Typography variant="caption" color="ink" weight="medium">
              Local file
            </Typography>{" "}
            off. Transparency needs no custom CSS.
          </GuideStep>
        </View>
      </View>
    </Card>
  );
};
