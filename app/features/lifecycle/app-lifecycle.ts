import trayIconDark from "@app/assets/tray-icon-dark.png";
import trayIconDarkActive from "@app/assets/tray-icon-dark-active.png";
import trayIconLight from "@app/assets/tray-icon-light.png";
import trayIconLightActive from "@app/assets/tray-icon-light-active.png";
import { LiveState } from "@app/features/live/live-state";
import { sessionLabel } from "@app/features/live/session-status";
import { OverlayBridge } from "@app/features/overlay/overlay-bridge";
import { colorScheme, computed, effect } from "nsh";
import {
  Application,
  type MenuItem,
  Tray,
  Window,
  windowState,
} from "nsh/desktop";
import { Balance, Lifecycle as NativeLifecycle } from "polyglot-native";

/** Round tray marks, ringed while a session is active. */
const trayIcons = {
  light: { idle: trayIconLight, active: trayIconLightActive },
  dark: { idle: trayIconDark, active: trayIconDarkActive },
} as const;

/** Whether a session owns capture and the provider stream. */
const running = (status: string) =>
  status === "starting" || status === "live" || status === "stopping";

/** The controller window, or null while it has not opened. */
const mainWindow = () => Window.get("main");

/** Brings the controller back from the tray. */
const showWindow = () => {
  const window = mainWindow();
  if (!window) return;
  window.show();
  window.focus();
};

/** Hides the controller while capture, translation, and the overlay keep
 * running. */
const hideToTray = () => {
  try {
    Balance.setVisible(false);
  } catch {
    // A platform without the native module has no balance poller to pause.
  }
  mainWindow()?.hide();
};

/** Whether a session may be started from the tray. */
const canStart = computed(() => LiveState.selectedAudioInput() !== null);

/** The current session state, as the tray names it. */
const sessionStatus = computed(() => LiveState.session().status);

/** The short status word beside the tray icon. */
const trayTitle = computed(() => {
  switch (sessionStatus()) {
    case "starting":
      return "Starting";
    case "live":
      return "Live";
    case "stopping":
      return "Stopping";
    case "error":
      return "Error";
    default:
      return "Idle";
  }
});

/** The full status line at the top of the tray menu. */
const statusLine = computed(() =>
  sessionLabel(
    sessionStatus(),
    LiveState.inputLanguage(),
    LiveState.outputLanguage(),
  ),
);

/** Whether either preview has text to clear. */
const hasCaptions = computed(() => {
  const snapshot = LiveState.session();
  return (
    snapshot.originalFinalized.length > 0 ||
    snapshot.originalPartial !== "" ||
    snapshot.translatedFinalized.length > 0 ||
    snapshot.translatedPartial !== ""
  );
});

/** The tray menu, derived from the same state as the controller. */
const trayMenu = (): MenuItem[] => {
  const status = sessionStatus();
  const active = running(status);
  const serverRunning = OverlayBridge.status().running;

  return [
    { label: `Status: ${statusLine()}`, disabled: true },
    { type: "separator" },
    { label: "Open Polyglot", onSelect: showWindow },
    {
      label: active ? "Stop translation" : "Start translation",
      disabled: status === "stopping" || (!active && !canStart()),
      onSelect: active ? LiveState.stopSession : LiveState.startSession,
    },
    {
      label: "Clear captions",
      disabled: !hasCaptions(),
      onSelect: LiveState.clearCaptions,
    },
    {
      label: "Copy OBS URL",
      disabled: !serverRunning,
      onSelect: OverlayBridge.copyUrl,
    },
    { type: "separator" },
    { label: "Quit Polyglot", onSelect: requestQuit },
  ];
};

let quitting = false;

/** Stops capture, the provider stream, and the overlay server, then exits. */
const requestQuit = () => {
  if (quitting) return;
  quitting = true;

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(fallback);
    try {
      Application.quit();
    } catch {
      // Nothing more to do if the host is already leaving.
    }
  };
  const fallback = setTimeout(finish, 6_000);

  try {
    void NativeLifecycle.shutdown().then(finish, finish);
  } catch {
    finish();
  }
};

let mounted = false;

/** The desktop lifecycle the controller shares with the tray. */
export const AppLifecycle = {
  /** Configures explicit quit, close-to-tray, and the tray menu once. */
  mount: () => {
    if (mounted) return;
    mounted = true;

    try {
      Application.setQuitMode("explicit");
      // Logout, restart, and shutdown must let Rust stop capture and the
      // overlay server before the app exits.
      Application.setQuitRequestOptions({ system: true });
    } catch {
      // Off the desktops the app has no lifecycle to configure.
    }

    // Balance polling pauses while the controller is hidden or minimized.
    effect(() => {
      const state = windowState();
      try {
        Balance.setVisible(state?.visible ?? false);
      } catch {
        // A platform without the native module has no poller to pause.
      }
    });

    // The tray follows the session, the overlay, and the theme, but only
    // rebuilds when one of them actually changes.
    effect(() => {
      const title = trayTitle();
      const active = running(sessionStatus());
      try {
        Tray.set({
          icon: trayIcons[colorScheme()][active ? "active" : "idle"],
          tooltip: `Polyglot — ${title}`,
          title: [{ text: title }],
          menu: trayMenu(),
          onClick: showWindow,
        });
      } catch {
        // A host without a tray keeps running without one.
      }
    });

    // Capture devices come and go while the controller runs: re-enumerate
    // when the window regains focus and when a session releases the device.
    let sessionWasActive = running(sessionStatus());
    effect(() => {
      const focused = windowState()?.focused ?? false;
      const active = running(sessionStatus());
      if (focused || (sessionWasActive && !active)) {
        LiveState.refreshAudioDevices();
      }
      sessionWasActive = active;
    });

    try {
      Application.on("quitRequest", requestQuit);
      Application.on("reopen", showWindow);
      // macOS never reports secondInstance; its Dock relaunch arrives as reopen.
      Application.on("secondInstance", showWindow);
    } catch {
      // Off the desktops these events never arrive.
    }
  },
  /** Hides the controller without stopping anything. */
  hideToTray: () => hideToTray(),
} as const;
