import { split, View } from "nsh";
import type { StyleProp, ViewProps, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Badge, type BadgeTone } from "./badge";
import { Button, IconButton } from "./button";
import { Typography } from "./typography";

/** Persistent workspace top bar properties. */
export type TopbarProps = Omit<ViewProps, "style" | "children"> & {
  /** Active section name. */
  title: string;
  /** Active section description. */
  subtitle: string;
  /** Textual global session state. */
  sessionLabel: string;
  /** Semantic treatment for the session state. */
  sessionTone?: BadgeTone;
  /** Whether to offer the global Stop action. */
  showStop?: boolean;
  /** Whether the Stop action is waiting on a session that is closing. */
  stopDisabled?: boolean;
  /** Stops the active translation session. */
  onStop?: () => void;
  /** Optional close action; not connected by the UI-only shell. */
  onClose?: () => void;
  /** Native styles applied after the shell defaults. */
  style?: StyleProp<ViewStyle>;
};

/** Global section heading and session actions. */
export const Topbar = (props: TopbarProps) => {
  const [topbar, rest] = split(props, [
    "title",
    "subtitle",
    "sessionLabel",
    "sessionTone",
    "showStop",
    "stopDisabled",
    "onStop",
    "onClose",
    "style",
  ]);

  const colors = useThemeColors();

  return (
    <View
      {...rest}
      style={[
        {
          height: 72,
          flexShrink: 0,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: theme.spacing.lg,
          paddingHorizontal: theme.spacing.xxl,
          borderBottomWidth: 1,
          borderStyle: "solid",
          borderColor: colors().border,
          backgroundColor: colors().surface,
        },
        topbar.style,
      ]}
    >
      <View style={{ gap: theme.spacing.xxs }}>
        <Typography variant="pageTitle">{topbar.title}</Typography>
        <Typography variant="caption">{topbar.subtitle}</Typography>
      </View>
      <View
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyItems: "flex-start",
          gap: theme.spacing.md,
        }}
      >
        <Badge
          label={topbar.sessionLabel}
          tone={topbar.sessionTone ?? "neutral"}
        />
        <If when={topbar.showStop ?? false}>
          <Button
            label={topbar.stopDisabled ? "Stopping…" : "Stop translation"}
            tone="secondary"
            size="sm"
            disabled={topbar.stopDisabled}
            onPress={topbar.onStop}
          />
        </If>
        <View
          style={{
            width: 1,
            height: 24,
            backgroundColor: colors().border,
          }}
        />
        <IconButton
          icon="x"
          label="Close to system tray"
          tone="ghost"
          onPress={topbar.onClose}
        />
      </View>
    </View>
  );
};
