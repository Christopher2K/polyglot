import { mount, View } from "nsh";
import { Window } from "nsh/desktop";
import { Sidebar } from "./components/sidebar";
import { useThemeColors } from "./styles/theme";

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
    </View>
  );
}

mount(() => <Window id="main">{App}</Window>);
