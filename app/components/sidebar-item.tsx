import { Button } from "nsh/base";
import { theme, useThemeColors } from "../styles/theme";
import { Icon, type IconName } from "./icon";
import { Typography } from "./typography";

type SidebarItemProps = {
  icon: IconName;
  label: string;
};
export const SidebarItem = (props: SidebarItemProps) => {
  const colors = useThemeColors();

  return (
    <Button
      onPress={() => console.log("Hey")}
      class="group/sidebar-item"
      hoverStyle={{
        backgroundColor: colors().surfaceHover,
        cursor: "pointer",
      }}
      style={{
        display: "flex",
        flexDirection: "row",
        justifyContent: "flex-start",
        alignItems: "center",
        width: "100%",
        gap: theme.spacing.sm,
        padding: theme.spacing.sm,
        borderRadius: theme.radii[6],
      }}
    >
      <Icon
        name={props.icon}
        class={`group-hover/sidebar-item:tint-[${colors().ink}]!`}
        style={{ tintColor: colors().muted }}
      />
      <Typography
        class={`group-hover/sidebar-item:text-[${colors().ink}]!`}
        color="muted"
      >
        {props.label}
      </Typography>
    </Button>
  );
};
