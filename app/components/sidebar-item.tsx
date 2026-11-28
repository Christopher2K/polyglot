import { Button } from "nsh/base";
import { theme, useThemeColors } from "../styles/theme";
import { Icon, type IconName } from "./icon";
import { Typography } from "./typography";

type SidebarItemProps = {
  icon: IconName;
  label: string;
  active?: boolean;
  onPress: () => void;
};
export const SidebarItem = (props: SidebarItemProps) => {
  const colors = useThemeColors();

  return (
    <Button
      onPress={() => props.onPress()}
      class="group/sidebar-item"
      hoverStyle={{
        backgroundColor: props.active
          ? colors().accentSoft
          : colors().surfaceHover,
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
        backgroundColor: props.active ? colors().accentSoft : "transparent",
      }}
    >
      <Icon
        name={props.icon}
        class={`group-hover/sidebar-item:tint-[${props.active ? colors().accent : colors().ink}]!`}
        style={{ tintColor: props.active ? colors().accent : colors().muted }}
      />
      <Typography
        class={`group-hover/sidebar-item:text-[${props.active ? colors().accent : colors().ink}]!`}
        color={props.active ? "accent" : "muted"}
        weight={props.active ? "semibold" : undefined}
      >
        {props.label}
      </Typography>
    </Button>
  );
};
