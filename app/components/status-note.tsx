import { split, View } from "nsh";
import type { StyleProp, ViewProps, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";
import { Typography } from "./typography";

/** Quiet confirmation note properties. */
export type StatusNoteProps = Omit<ViewProps, "children" | "style"> & {
  /** Confirmation text. */
  label: string;
  /** Native styles applied after the note defaults. */
  style?: StyleProp<ViewStyle>;
};

/** Positive status message with a dot and a separating rule. */
export const StatusNote = (props: StatusNoteProps) => {
  const [note, rest] = split(props, ["label", "style"]);
  const colors = useThemeColors();

  return (
    <View
      {...rest}
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
          marginTop: "auto",
          paddingTop: theme.spacing.sm,
          borderTopWidth: 1,
          borderStyle: "solid",
          borderColor: colors().border,
        },
        note.style,
      ]}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: theme.radii.pill,
          backgroundColor: colors().live,
        }}
      />
      <Typography variant="caption" color="live">
        {note.label}
      </Typography>
    </View>
  );
};
