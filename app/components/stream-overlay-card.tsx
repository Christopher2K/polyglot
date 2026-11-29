import { View } from "nsh";
import type { ViewProps } from "nsh/types";
import { OverlayBridge } from "../features/overlay/overlay-bridge";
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

/** The connected-source count, with correct grammar for each number. */
const sourceLabel = () => {
  const clients = OverlayBridge.status().clients;
  if (clients === 0) return "No OBS source connected";
  return `${clients} OBS ${clients === 1 ? "source" : "sources"} connected`;
};

/** Local overlay URL and Browser Source setup backed by the Rust server. */
export const StreamOverlayCard = () => {
  const colors = useThemeColors();
  const status = () => OverlayBridge.status();
  const running = () => status().running;

  return (
    <Card
      style={{ width: "100%" }}
      testID="stream-overlay-card"
      title="Stream overlay"
      description="A transparent Browser Source, served only on this computer"
      actions={
        <Button
          label="Open overlay"
          tone="ghost"
          size="sm"
          disabled={!running()}
          onPress={OverlayBridge.openInBrowser}
        />
      }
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
                backgroundColor: running() ? colors().live : colors().warning,
              }}
            />
            <Typography
              variant="micro"
              family="mono"
              color={running() ? "live" : "warning"}
              weight="semibold"
              style={{ letterSpacing: 0.6 }}
            >
              {running()
                ? `SERVER RUNNING · ${status().bindAddress}:${status().port}`
                : "SERVER STOPPED"}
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
                color={running() ? "ink" : "faint"}
                style={{ numberOfLines: 1, textOverflow: "ellipsis" }}
              >
                {running()
                  ? OverlayBridge.maskedUrl()
                  : "The overlay URL appears when the server is running."}
              </Typography>
            </View>
            <Button
              label="Copy OBS URL"
              tone="primary"
              disabled={!running()}
              onPress={OverlayBridge.copyUrl}
            />
            <IconButton
              icon="arrow-square-out"
              label="Open overlay in browser"
              tone="secondary"
              disabled={!running()}
              onPress={OverlayBridge.openInBrowser}
            />
          </View>
          <Typography variant="caption">
            {running()
              ? "The URL stays stable across reconnects. Captions, theme changes, and Clear reach OBS without refreshing the source."
              : (status().error ??
                "Start Polyglot to serve the overlay on loopback only.")}
          </Typography>
          <Badge
            label={sourceLabel()}
            tone={status().clients > 0 ? "live" : "neutral"}
            dot={false}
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
