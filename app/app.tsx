import { mount, View } from "nsh";
import { Window } from "nsh/desktop";
import { Sidebar } from "./components/sidebar";
import { Topbar } from "./components/topbar";
import { LiveScreen } from "./features/live/live-screen";
import { activeTab, type Tab } from "./routing";
import { AppearanceScreen } from "./screens/appearance-screen";
import { SettingsScreen } from "./screens/settings-screen";
import { useThemeColors } from "./styles/theme";

const tabDetails: Record<Tab, { title: string; subtitle: string }> = {
  live: { title: "Live", subtitle: "Real-time translation" },
  appearance: {
    title: "Appearance",
    subtitle: "Caption style & overlay behavior",
  },
  settings: { title: "Settings", subtitle: "Provider, local server & privacy" },
};

function App() {
  const color = useThemeColors();

  return (
    <View
      style={{
        flex: 1,
        paddingTop: "env(safe-area-inset-top)",
        paddingRight: "env(safe-area-inset-right)",
        paddingBottom: "env(safe-area-inset-bottom)",
        paddingLeft: "env(safe-area-inset-left)",
        flexDirection: "row",
        justifyItems: "flex-start",
        alignItems: "flex-start",
        backgroundColor: color().ground,
      }}
    >
      <Sidebar />
      <View
        style={{
          flex: 1,
          minWidth: 0,
          height: "100%",
        }}
      >
        <Topbar
          title={tabDetails[activeTab()].title}
          subtitle={tabDetails[activeTab()].subtitle}
        />
        <If when={activeTab() === "live"}>
          <LiveScreen />
        </If>
        <If when={activeTab() === "appearance"}>
          <AppearanceScreen />
        </If>
        <If when={activeTab() === "settings"}>
          <SettingsScreen />
        </If>
      </View>
    </View>
  );
}

mount(() => <Window id="main">{App}</Window>);
