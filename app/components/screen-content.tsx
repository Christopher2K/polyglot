import { Scroll } from "nsh";
import type { ScrollProps } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";

/** Shared primary-screen scroll container properties. */
export type ScreenContentProps = Pick<ScrollProps, "children" | "testID">;

/** Consistent padding, spacing, and background for primary screens. */
export const ScreenContent = (props: ScreenContentProps) => {
  const colors = useThemeColors();

  return (
    <Scroll
      testID={props.testID}
      style={{ flex: 1, backgroundColor: colors().ground }}
      contentStyle={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-start",
        alignItems: "flex-start",
        flexGrow: 1,
        gap: theme.spacing.lg,
        paddingTop: theme.spacing.xl,
        paddingRight: theme.spacing.xxl,
        paddingBottom: 28,
        paddingLeft: theme.spacing.xxl,
      }}
    >
      {props.children}
    </Scroll>
  );
};
