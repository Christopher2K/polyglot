import { split, View } from "nsh";
import type { StyleProp, ViewProps, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Typography } from "./typography";

/** Grouped content card properties. */
export type CardProps = Omit<ViewProps, "style"> & {
  /** Card heading. */
  title: string;
  /** Optional supporting description. */
  description?: string;
  /** Optional trailing header actions. */
  actions?: ViewProps["children"];
  /** Native styles applied to the card. */
  style?: StyleProp<ViewStyle>;
  /** Native styles applied to the body. */
  contentStyle?: StyleProp<ViewStyle>;
};

/** Shared surface with a consistent header and content area. */
export const Card = (props: CardProps) => {
  const [card, rest] = split(props, [
    "title",
    "description",
    "actions",
    "style",
    "contentStyle",
  ]);
  const colors = useThemeColors();

  return (
    <View
      {...rest}
      style={[
        {
          minWidth: 0,
          minHeight: 0,
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: colors().border,
          borderRadius: theme.radii[12],
          backgroundColor: colors().surface,
          overflow: "hidden",
        },
        card.style,
      ]}
    >
      <View
        style={{
          height: 77,
          flexShrink: 0,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          borderBottomWidth: 1,
          borderStyle: "solid",
          borderColor: colors().border,
        }}
      >
        <View style={{ flexShrink: 1, gap: theme.spacing.xxs }}>
          <Typography variant="sectionTitle" style={{ numberOfLines: 1 }}>
            {card.title}
          </Typography>
          {card.description && (
            <Typography variant="description" style={{ numberOfLines: 1 }}>
              {card.description}
            </Typography>
          )}
        </View>
        {card.actions}
      </View>
      <View
        style={[
          {
            flex: 1,
            minHeight: 0,
            padding: theme.spacing.lg,
          },
          card.contentStyle,
        ]}
      >
        {props.children}
      </View>
    </View>
  );
};
