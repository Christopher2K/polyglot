import { View } from "nsh";
import type { ViewProps } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Card } from "./card";
import { Typography } from "./typography";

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
};

/** Original or translated bounded caption preview. */
export const CaptionPreviewCard = (props: CaptionPreviewCardProps) => {
  const colors = useThemeColors();

  return (
    <Card
      title={props.title}
      description={props.description}
      actions={props.actions}
      contentStyle={{ paddingTop: theme.spacing.lg }}
    >
      <View style={{ flex: 1, minHeight: 0 }}>
        <View
          style={{
            flex: 1,
            gap: theme.spacing.sm,
            paddingTop: 2,
          }}
        >
          <If when={props.finalized.length === 0 && !props.partial}>
            <Typography variant="bodyLarge" color="faint">
              {props.placeholder ?? ""}
            </Typography>
          </If>
          {props.finalized.map((segment) => (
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
        </View>
        <View
          style={{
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
