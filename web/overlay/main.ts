import { paintCaptions } from "../../app/captions/painter";
import type { CaptionTheme } from "../../app/captions/theme";

/** One overlay payload, as the Rust hub serializes it. */
type OverlayPayload = {
  /** The session status key. */
  status: string;
  /** Completed translated segments, oldest first. */
  finalized: string[];
  /** The translated segment still being produced. */
  partial: string;
  /** The current caption theme. */
  theme: CaptionTheme;
};

/** How long a dropped connection waits before the first retry. */
const RETRY_MIN_MS = 500;
/** The longest wait between connection retries. */
const RETRY_MAX_MS = 5_000;

const canvas = document.querySelector<HTMLCanvasElement>("#caption");
const token = new URLSearchParams(window.location.search).get("token");

if (canvas && token) {
  start(canvas, token);
}

/** Runs the overlay page until the document goes away. */
function start(surface: HTMLCanvasElement, overlayToken: string) {
  const context = surface.getContext("2d");
  const url = `${window.location.protocol === "https:" ? "wss" : "ws"}://${
    window.location.host
  }/ws/overlay?token=${encodeURIComponent(overlayToken)}`;

  let theme: CaptionTheme | null = null;
  let finalized: string[] = [];
  let partial = "";
  /** Finalized segments already shown before the captions faded out. */
  let hidden: string[] = [];
  let visible = false;
  let textKey = "";
  let lastTextAt = performance.now();
  let idleTimer: number | undefined;
  let fadeGeneration = 0;
  let retryTimer: number | undefined;
  let retryDelay = RETRY_MIN_MS;
  let socket: WebSocket | null = null;

  const hide = () => {
    visible = false;
    fadeGeneration += 1;
    window.clearTimeout(idleTimer);
    surface.style.opacity = "0";
    render();
  };

  const render = () => {
    if (!context) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const density = window.devicePixelRatio || 1;
    const pixelWidth = Math.max(1, Math.round(width * density));
    const pixelHeight = Math.max(1, Math.round(height * density));

    if (surface.width !== pixelWidth || surface.height !== pixelHeight) {
      surface.width = pixelWidth;
      surface.height = pixelHeight;
    }

    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, width, height);
    if (theme && visible) {
      paintCaptions(
        context,
        { width, height },
        theme,
        { finalized, partial },
        { baseWidth: 1920 },
      );
    }
  };

  const fadeOut = () => {
    if (!theme || !visible) return;
    // The idle window elapsed: the next speech starts a clean line instead of
    // bringing back the segments that are fading out. Set this now, not when
    // the animation ends, so a throttled background source still resets.
    hidden = [...new Set([...hidden, ...finalized])];
    const duration = theme.fadeDuration;
    if (duration <= 0) {
      surface.style.opacity = "0";
      return;
    }
    const generation = ++fadeGeneration;
    const from = Number(surface.style.opacity || "1");
    const startAt = performance.now();
    const step = () => {
      if (generation !== fadeGeneration) return;
      const progress = (performance.now() - startAt) / duration;
      surface.style.opacity = String(Math.max(0, from * (1 - progress)));
      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    };
    window.requestAnimationFrame(step);
  };

  const scheduleIdle = () => {
    window.clearTimeout(idleTimer);
    if (!theme) return;
    const elapsed = performance.now() - lastTextAt;
    const remaining = Math.max(0, theme.idleDelay * 1000 - elapsed);
    idleTimer = window.setTimeout(fadeOut, remaining);
  };

  const apply = (payload: OverlayPayload) => {
    theme = payload.theme;
    const nextKey = `${payload.finalized.join("\u0000")}\u0001${payload.partial}`;
    const changed = nextKey !== textKey;
    const wasVisible = visible;
    textKey = nextKey;

    if (payload.status !== "live") {
      hidden = [];
      finalized = [];
      partial = "";
      hide();
      return;
    }

    if (payload.finalized.length === 0 && payload.partial === "") {
      // Clear and the session's first moments: nothing left to keep out of
      // the way.
      hidden = [];
    } else {
      // Segments that rolled out of the server's window cannot come back, so
      // they no longer need hiding.
      hidden = hidden.filter((segment) => payload.finalized.includes(segment));
    }

    finalized = payload.finalized.filter(
      (segment) => !hidden.includes(segment),
    );
    partial = payload.partial;
    visible = finalized.length > 0 || partial !== "";
    if (!visible) {
      hide();
      return;
    }

    if (changed || !wasVisible) {
      lastTextAt = performance.now();
      fadeGeneration += 1;
      surface.style.opacity = "1";
    }
    render();
    scheduleIdle();
  };

  const connect = () => {
    window.clearTimeout(retryTimer);
    socket?.close();
    const next = new WebSocket(url);

    next.addEventListener("open", () => {
      retryDelay = RETRY_MIN_MS;
    });
    next.addEventListener("message", (event) => {
      try {
        apply(JSON.parse(String(event.data)) as OverlayPayload);
      } catch {
        // A malformed payload leaves the last good captions in place.
      }
    });
    next.addEventListener("close", () => {
      if (socket !== next) return;
      hide();
      retryTimer = window.setTimeout(connect, retryDelay);
      retryDelay = Math.min(RETRY_MAX_MS, retryDelay * 2);
    });
    next.addEventListener("error", () => next.close());

    socket = next;
  };

  window.addEventListener("resize", () => render());
  window.addEventListener("beforeunload", () => {
    window.clearTimeout(idleTimer);
    window.clearTimeout(retryTimer);
    socket?.close();
  });

  render();
  connect();
}
