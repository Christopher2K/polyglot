import { signal, split, View } from "nsh";
import { Input, type InputProps } from "nsh/base";
import type { StyleProp, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { IconButton } from "./button";
import { Icon } from "./icon";
import { Typography } from "./typography";

/** Masked secret input properties. */
export type SecretFieldProps = Omit<
  InputProps,
  "accessibilityLabel" | "masked" | "style" | "value"
> & {
  /** Visible and accessible field label. */
  label: string;
  /** Supporting text shown while the field is valid. */
  hint?: string;
  /** Validation or verification error shown in place of the hint. */
  error?: string;
  /** Called with the uncontrolled field text after each edit. */
  onValueChange?: (value: string) => void;
  /** Native styles applied to the field wrapper. */
  style?: StyleProp<ViewStyle>;
};

/** Masked key entry with a reveal toggle and a quiet status line. */
export const SecretField = (props: SecretFieldProps) => {
  const [field, input] = split(props, [
    "label",
    "hint",
    "error",
    "onValueChange",
    "style",
    "onChange",
  ]);
  const revealed = signal(false);
  const colors = useThemeColors();

  return (
    <View style={[{ minWidth: 0, gap: theme.spacing.xs }, field.style]}>
      <Typography variant="label">{field.label}</Typography>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.xs,
        }}
      >
        <Input
          {...input}
          accessibilityLabel={field.label}
          masked={!revealed()}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect={false}
          allowFontScaling={input.allowFontScaling ?? false}
          onChange={(event) => {
            field.onValueChange?.(event.value);
            field.onChange?.(event);
          }}
          style={{
            flex: 1,
            minWidth: 0,
            height: 42,
            paddingHorizontal: theme.spacing.sm,
            borderWidth: 1,
            borderStyle: "solid",
            borderColor: colors().borderStrong,
            borderRadius: theme.radii[8],
            backgroundColor: colors().surfaceSubtle,
            color: colors().ink,
            placeholderColor: colors().faint,
            caretColor: colors().accent,
            selectionColor: colors().accentSoft,
            fontFamily: theme.typography.fontFamilies.mono,
            fontSize: theme.typography.fontSizes[12],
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
        <IconButton
          icon={revealed() ? "eye-slash" : "eye"}
          label={revealed() ? "Hide key" : "Show key"}
          tone="secondary"
          onPress={() => revealed.set(!revealed())}
          style={{
            backgroundColor: colors().surfaceSubtle,
            borderColor: colors().border,
          }}
        />
      </View>
      {field.error ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: 7,
          }}
        >
          <Icon
            name="warning-circle"
            size={14}
            style={{ marginTop: 1, tintColor: colors().danger }}
          />
          <Typography variant="caption" color="danger" style={{ flex: 1 }}>
            {field.error}
          </Typography>
        </View>
      ) : (
        field.hint && (
          <Typography variant="caption" color="faint">
            {field.hint}
          </Typography>
        )
      )}
    </View>
  );
};
