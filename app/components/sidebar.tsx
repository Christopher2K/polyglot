import { colorScheme, setColorScheme, View } from "nsh";
import { Switch } from "nsh/base";
import { activeTab, switchTab } from "../routing";
import { theme, useThemeColors } from "../styles/theme";
import { Icon } from "./icon";
import { Logo } from "./logo";
import { SidebarItem } from "./sidebar-item";
import { Typography } from "./typography";

export const Sidebar = () => {
  const colors = useThemeColors();

  return (
    <View
      style={{
        width: 232,
        height: "100%",
        backgroundColor: colors().sidebar,
        borderColor: colors().border,
        borderRightWidth: 1,
        borderStyle: "solid",
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.xl,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.xs,
          marginBottom: theme.spacing.xxl,
        }}
      >
        <Logo
          style={{ borderRadius: theme.radii[8] }}
          variant={colorScheme()}
        />
        <Typography variant="brandTitle">Polyglot</Typography>
      </View>

      <View>
        <Typography
          variant="overline"
          style={{
            paddingHorizontal: theme.spacing.sm,
            marginBottom: theme.spacing.xs,
          }}
        >
          Workspace
        </Typography>

        <View
          style={{
            display: "flex",
            flexDirection: "column",
            gap: theme.spacing.xxs,
          }}
        >
          <SidebarItem
            icon="broadcast"
            label="Live"
            onPress={() => switchTab("live")}
            active={activeTab() === "live"}
          />
          <SidebarItem
            icon="palette"
            label="Appearance"
            onPress={() => switchTab("appearance")}
            active={activeTab() === "appearance"}
          />
          <SidebarItem
            icon="gear-six"
            label="Settings"
            onPress={() => switchTab("settings")}
            active={activeTab() === "settings"}
          />
        </View>
      </View>

      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
        }}
      >
        <View
          style={{
            gap: theme.spacing.xs,
            marginBottom: theme.spacing.lg,
            padding: theme.spacing.sm,
            borderWidth: 1,
            borderStyle: "solid",
            borderColor: colors().border,
            borderRadius: theme.radii[8],
            backgroundColor: colors().surface,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.xs,
            }}
          >
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: theme.radii.pill,
                backgroundColor: colors().live,
              }}
            />
            <Typography variant="itemTitle">Local by design</Typography>
          </View>
          <Typography variant="caption">
            No cloud. No transcript history.
          </Typography>
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: theme.spacing.md,
            borderTopWidth: 1,
            borderStyle: "solid",
            borderColor: colors().border,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: theme.spacing.xs,
            }}
          >
            <Icon
              name={colorScheme() === "dark" ? "sun" : "moon"}
              style={{ tintColor: colors().muted }}
            />
            <Typography color="muted">
              {colorScheme() === "dark" ? "Dark theme" : "Light theme"}
            </Typography>
          </View>

          <Switch
            accessibilityLabel="Dark theme"
            style={{
              display: "flex",
              flexDirection: "row",
              justifyItems: "center",
            }}
            checked={colorScheme() === "dark"}
            onChange={({ checked }) =>
              setColorScheme(checked ? "dark" : "light")
            }
            trackStyle={{
              width: 32,
              borderRadius: theme.radii.pill,
              padding: theme.spacing.xxs,
            }}
            trackClass={`
    transition-colors
    bg-[${colors().surfaceHover}] checked:bg-[${colors().accent}]
  `}
            thumbStyle={{
              height: 12,
              width: 12,
              borderRadius: theme.radii.pill,
            }}
            thumbClass={`
    shadow-sm transition-transform
    bg-[${colors().surface}] checked:translate-x-[${theme.spacing.sm}px]
  `}
          />
        </View>
      </View>
    </View>
  );
};
