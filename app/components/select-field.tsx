import { split, View } from "nsh";
import { Select, type SelectProps } from "nsh/base";
import type { StyleProp, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Icon } from "./icon";
import { Typography } from "./typography";

/** Labeled select field properties. */
export type SelectFieldProps = Omit<
  SelectProps,
  "style" | "trigger" | "accessibilityLabel"
> & {
  /** Visible and accessible field label. */
  label: string;
  /** Optional supporting text. */
  hint?: string;
  /** Whether to show supporting text. */
  showHint?: boolean;
  /** Native styles applied to the field wrapper. */
  style?: StyleProp<ViewStyle>;
};

/** Native select with the controller's labeled field treatment. */
export const SelectField = (props: SelectFieldProps) => {
  const [field, select] = split(props, ["label", "hint", "showHint", "style"]);
  const colors = useThemeColors();
  const selectedTitle = () =>
    select.items?.find((item) => item.value === select.value)?.title ??
    select.value ??
    select.placeholder ??
    "";

  return (
    <View style={[{ minWidth: 0, gap: theme.spacing.xs }, field.style]}>
      <Typography variant="label">{field.label}</Typography>
      <Select
        {...select}
        accessibilityLabel={field.label}
        style={{ width: "100%" }}
        popupStyle={[
          {
            borderWidth: 1,
            borderStyle: "solid",
            borderColor: colors().borderStrong,
            borderRadius: theme.radii[8],
            backgroundColor: colors().surface,
          },
          select.popupStyle,
        ]}
        itemStyle={[
          {
            color: colors().ink,
            fontFamily: theme.typography.fontFamilies.sans,
            fontSize: theme.typography.fontSizes[13],
          },
          select.itemStyle,
        ]}
        trigger={
          <View
            style={{
              height: 40,
              minWidth: 0,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: theme.spacing.sm,
              paddingHorizontal: theme.spacing.sm,
              borderWidth: 1,
              borderStyle: "solid",
              borderColor: colors().borderStrong,
              borderRadius: theme.radii[8],
              backgroundColor: colors().surfaceSubtle,
              opacity: select.disabled ? 0.7 : 1,
            }}
          >
            <Typography
              color={select.disabled ? "muted" : "ink"}
              style={{ flex: 1, minWidth: 0, numberOfLines: 1 }}
            >
              {selectedTitle()}
            </Typography>
            <Icon
              name="caret-down"
              size={14}
              style={{ tintColor: colors().muted }}
            />
          </View>
        }
      />
      {(field.showHint ?? Boolean(field.hint)) && field.hint && (
        <Typography variant="caption">{field.hint}</Typography>
      )}
    </View>
  );
};
