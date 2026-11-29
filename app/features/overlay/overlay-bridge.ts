import { AppearanceState } from "@app/features/appearance/appearance-state";
import { Clipboard, effect, openUrl, signal } from "nsh";
import {
  Clipboard as NativeClipboard,
  Overlay,
  type OverlayStatus,
} from "polyglot-native";

/** What the controller shows before the native module answers. */
const offlineStatus: OverlayStatus = {
  running: false,
  bindAddress: "127.0.0.1",
  port: 43117,
  url: "",
  clients: 0,
  error: null,
};

/** How often the controller re-reads the server status. */
const STATUS_POLL_MS = 2_000;

/** Whether two status reads are the same, so polling does not rerender. */
const sameStatus = (left: OverlayStatus, right: OverlayStatus) =>
  left.running === right.running &&
  left.bindAddress === right.bindAddress &&
  left.port === right.port &&
  left.url === right.url &&
  left.clients === right.clients &&
  left.error === right.error;

const properties = {
  status: signal<OverlayStatus>(offlineStatus, { equals: sameStatus }),
  restarting: signal(false),
} as const;

const readStatus = (): OverlayStatus => {
  try {
    return Overlay.getStatus();
  } catch {
    return offlineStatus;
  }
};

const actions = {
  /** Starts the overlay server and keeps it following the appearance state. */
  mount: () => {
    try {
      effect(() => {
        Overlay.setTheme(AppearanceState.theme());
      });
    } catch {
      // A platform without the native module still shows the offline card.
    }

    try {
      void Overlay.start()
        .then((status) => properties.status.set(status))
        .catch(() => properties.status.set(readStatus()));
    } catch {
      properties.status.set(readStatus());
    }

    effect(() => {
      const timer = setInterval(
        () => properties.status.set(readStatus()),
        STATUS_POLL_MS,
      );
      return () => clearInterval(timer);
    });
  },
  /** Stops and restarts the loopback server. */
  restart: () => {
    if (properties.restarting()) return;
    properties.restarting.set(true);
    try {
      void Overlay.restart()
        .then((status) => properties.status.set(status))
        .catch(() => properties.status.set(readStatus()))
        .finally(() => properties.restarting.set(false));
    } catch {
      properties.status.set(readStatus());
      properties.restarting.set(false);
    }
  },
  /** Puts the tokenized Browser Source URL on the clipboard. */
  copyUrl: () => {
    const url = properties.status().url;
    if (!url) return;
    try {
      if (NativeClipboard.writeText(url)) return;
    } catch {
      // The native module can disappear only during shutdown.
    }
    try {
      void Clipboard.writeText(url).catch(() => {
        // A refused clipboard write leaves the URL on screen.
      });
    } catch {
      // No clipboard module: the URL is still visible above.
    }
  },
  /** Opens the overlay in the system browser. */
  openInBrowser: () => {
    const url = properties.status().url;
    if (!url) return;
    try {
      void openUrl(url).catch(() => {
        // No browser or no permission: the URL stays copyable.
      });
    } catch {
      // No URL-opening module: the URL stays copyable.
    }
  },
  /** The overlay URL with its token hidden for screenshots and streams. */
  maskedUrl: () => {
    const url = properties.status().url;
    return url ? url.replace(/token=.*$/, "token=••••••••••••") : "";
  },
} as const;

/** The local overlay server, its URL, and the actions that use them. */
export const OverlayBridge = {
  ...properties,
  ...actions,
} as const;
