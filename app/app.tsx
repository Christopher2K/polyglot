import { mount, signal, View } from "nsh";
import { Window } from "nsh/desktop";
import { Typography } from "./components/typography";

function App() {
  return (
    <View
      style={{
        flex: 1,
        paddingTop: "env(safe-area-inset-top)",
        paddingRight: "env(safe-area-inset-right)",
        paddingBottom: "env(safe-area-inset-bottom)",
        paddingLeft: "env(safe-area-inset-left)",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
      }}
    >
      <Typography>Hey boss</Typography>
      <Typography>Hey boss</Typography>
    </View>
  );
}

mount(() => <Window id="main">{App}</Window>);
