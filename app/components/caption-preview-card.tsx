import { effect, Scroll, View } from "nsh";
import type { ScrollRef, ViewProps } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Card } from "./card";
import { Typography } from "./typography";

/** The fixed height of a preview's caption text area. */
const DEFAULT_HEIGHT = 168;

/** How many completed segments a preview keeps on screen. */
const DEFAULT_MAX_SEGMENTS = 3;

/** Bounded caption preview properties. */
export type CaptionPreviewCardProps = {
  /** Preview heading. */
  title: string;
  /** Language and publication description. */
  description: string;
  /** Completed segments behind the partial caption. */
  finalized: string[];
  /** Current in-progress segment. */
  partial: string;
  /** Copy shown while both previews are empty. */
  placeholder?: string;
  /** Left footer explanation. */
  footerLeft: string;
  /** Right footer diagnostic. */
  footerRight: string;
  /** Optional header action or badge. */
  actions?: ViewProps["children"];
  /** Test ID for the card surface. */
  testID?: string;
  /** Fixed height of the caption text area, in points. */
  height?: number;
  /** Completed segments kept on screen; the oldest drop first. */
  maxSegments?: number;
};

/** Original or translated bounded caption preview. */
export const CaptionPreviewCard = (props: CaptionPreviewCardProps) => {
  const colors = useThemeColors();
  let viewport: ScrollRef | null = null;

  // The newest caption can arrive below the fold of the fixed preview, so
  // follow it whenever either preview changes. The next task runs after the
  // layout that places the new text.
  effect(() => {
    const characters = props.partial.length + props.finalized.length;
    if (characters === 0) {
      return;
    }
    const timer = setTimeout(() => {
      viewport?.scrollToEnd({ animated: false });
    }, 0);
    return () => clearTimeout(timer);
  });

  return (
    <Card
      testID={props.testID}
      title={props.title}
      description={props.description}
      actions={props.actions}
      contentStyle={{ paddingTop: theme.spacing.lg }}
    >
      <View style={{ flex: 1, minHeight: 0 }}>
        <Scroll
          ref={(node) => {
            viewport = node;
          }}
          style={{
            height: props.height ?? DEFAULT_HEIGHT,
          }}
          contentStyle={{
            display: "flex",
            flexDirection: "column",
            gap: theme.spacing.sm,
            paddingTop: 2,
          }}
        >
          <If when={props.finalized.length === 0 && !props.partial}>
            <Typography variant="bodyLarge" color="faint">
              {props.placeholder ?? ""}
            </Typography>
          </If>
          {props.finalized
            .slice(-(props.maxSegments ?? DEFAULT_MAX_SEGMENTS))
            .map((segment) => (
              <Typography variant="bodyLarge" color="muted">
                {segment}
              </Typography>
            ))}
          <If when={Boolean(props.partial)}>
            <Typography variant="bodyLarge" weight="medium">
              {props.partial}
              <View
                accessibilityLabel="Partial caption in progress"
                style={{
                  width: 2,
                  height: 15,
                  marginLeft: theme.spacing.xxs,
                  verticalAlign: "middle",
                  borderRadius: 1,
                  backgroundColor: colors().accent,
                }}
              />
            </Typography>
          </If>
        </Scroll>
        <View
          style={{
            flexShrink: 0,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: theme.spacing.sm,
            paddingTop: theme.spacing.sm,
            borderTopWidth: 1,
            borderStyle: "solid",
            borderColor: colors().border,
          }}
        >
          <Typography variant="caption" color="faint">
            {props.footerLeft}
          </Typography>
          <Typography variant="micro" family="mono">
            {props.footerRight}
          </Typography>
        </View>
      </View>
    </Card>
  );
};
