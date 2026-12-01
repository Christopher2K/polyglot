import { Sidebar, Topbar } from "@app/components";
import { AppearanceScreen } from "@app/features/appearance/appearance-screen";
import { AppLifecycle } from "@app/features/lifecycle/app-lifecycle";
import { LiveScreen } from "@app/features/live/live-screen";
import { LiveState } from "@app/features/live/live-state";
import {
  SESSION_POLL_MS,
  sessionBadge,
  sessionLabel,
} from "@app/features/live/session-status";
import { OverlayBridge } from "@app/features/overlay/overlay-bridge";
import { SettingsScreen } from "@app/features/settings/settings-screen";
import { activeTab, type Tab } from "@app/routing";
import { useThemeColors } from "@app/styles/theme";
import { effect, mount, View } from "nsh";
import { Window } from "nsh/desktop";
import { Balance } from "polyglot-native";

const tabDetails: Record<Tab, { title: string; subtitle: string }> = {
  live: { title: "Live", subtitle: "Real-time translation" },
  appearance: {
    title: "Appearance",
    subtitle: "Caption style & overlay behavior",
  },
  settings: { title: "Settings", subtitle: "Provider, local server & privacy" },
};

/** Session states that keep the global Stop action available. */
const running = (status: string) =>
  status === "starting" || status === "live" || status === "stopping";

function App() {
  const color = useThemeColors();
  void Balance.start().catch(() => {
    // A platform without the native module simply keeps the balance empty.
  });
  OverlayBridge.mount();
  AppLifecycle.mount();

  // The session lives in Rust and must stay visible from every section, so
  // the controller polls it here rather than on the Live screen.
  effect(() => {
    const poll = () => {
      LiveState.refreshSession();
      AppLifecycle.syncTray(LiveState.session().status);
    };
    poll();
    const timer = setInterval(poll, SESSION_POLL_MS);
    return () => clearInterval(timer);
  });

  const status = () => LiveState.sessionStatus();
  const sessionState = () => ({
    label: sessionLabel(
      status(),
      LiveState.inputLanguage(),
      LiveState.outputLanguage(),
    ),
    tone: sessionBadge(status()).tone,
  });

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
          sessionLabel={sessionState().label}
          sessionTone={sessionState().tone}
          showStop={running(status())}
          stopDisabled={status() === "stopping"}
          onStop={LiveState.stopSession}
          onClose={AppLifecycle.hideToTray}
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

mount(() => (
  <Window
    id="main"
    title="Polyglot"
    closeOnPress={false}
    onClosePress={AppLifecycle.hideToTray}
  >
    {App}
  </Window>
));
