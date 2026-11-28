import { split, View } from "nsh";
import { Input, type InputProps } from "nsh/base";
import type { StyleProp, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Typography } from "./typography";

/** Labeled text field properties. */
export type TextFieldProps = Omit<
  InputProps,
  "accessibilityLabel" | "style"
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

/** Native text input with the controller's labeled field treatment. */
export const TextField = (props: TextFieldProps) => {
  const [field, input] = split(props, ["label", "hint", "showHint", "style"]);
  const colors = useThemeColors();

  return (
    <View style={[{ minWidth: 0, gap: theme.spacing.xs }, field.style]}>
      <Typography variant="label">{field.label}</Typography>
      <Input
        {...input}
        accessibilityLabel={field.label}
        allowFontScaling={input.allowFontScaling ?? false}
        style={{
          width: "100%",
          height: 42,
          paddingHorizontal: theme.spacing.sm,
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: colors().border,
          borderRadius: theme.radii[8],
          backgroundColor: colors().surfaceSubtle,
          color: colors().ink,
          placeholderColor: colors().faint,
          caretColor: colors().accent,
          selectionColor: colors().accentSoft,
          fontFamily: theme.typography.fontFamilies.sans,
          fontSize: theme.typography.fontSizes[13],
        }}
        focusVisibleStyle={[
          {
            borderColor: colors().accent,
            outlineWidth: 2,
            outlineStyle: "solid",
            outlineColor: colors().accentSoft,
          },
          input.focusVisibleStyle,
        ]}
      />
      {(field.showHint ?? Boolean(field.hint)) && field.hint && (
        <Typography variant="caption">{field.hint}</Typography>
      )}
    </View>
  );
};
