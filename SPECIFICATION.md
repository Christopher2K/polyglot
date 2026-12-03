# Polyglot — Product and Technical Specification

> **Status:** Step 0 — planning and application/toolchain scaffolding; later features are not implemented
>
> **Last updated:** 2026-11-25
>
> **Product:** Polyglot
>
> **Primary output:** Real-time translated text in a transparent stream overlay
>
> **Desktop framework:** Native Shell (NSH), mixed TSX + Rust architecture
>
> **Speech provider:** Soniox real-time speech-to-text translation

## 1. Document conventions

- **MUST** denotes a requirement for the first usable release.
- **SHOULD** denotes a strong recommendation that may be deferred only with an explicit reason.
- **MAY** denotes an optional or later enhancement.
- **MVP** means the first private, usable release, not a production-scale hosted service.
- **Local-only** means there is no Polyglot cloud service, account, database, relay, or analytics endpoint. The only required external service is Soniox.
- Latency and reliability targets are initial engineering targets and must be validated with real microphones, OBS, and streaming workloads.

## 2. Product summary

Polyglot is a desktop application that lets a streamer speak in one language while viewers read live translated captions in another language.

The streamer:

1. Opens Polyglot and enters their Soniox credentials.
2. Selects a microphone, input language, and output language.
3. Adds a provided local URL as a transparent OBS Browser Source.
4. Customizes the caption font and appearance with a live preview.
5. Presses **Start translation**.
6. Hides the app in the system tray while translation and the local overlay server continue running.

The core product promise is:

> **Readable, customizable translated captions on stream, with no browser control tab, no Polyglot backend, and no transcript storage by default.**

Polyglot translates speech into **text**. It does not generate translated or dubbed audio.

## 3. Project & Design decision

### Behavior

- A transparent OBS Browser Source as the overlay integration.
- A caption **window**, rather than an ever-growing transcript.
- One active partial segment plus at most two finalized segments by default.
- Partial-update throttling and deduplication.
- Immediate publication when a segment finalizes.
- Separate original-transcription and translated-text previews in the controller.
- Explicit **Stopped**, **Starting**, **Live**, **Reconnecting**, **Stopping**, and **Error** states.
- Start, Stop, and Clear controls, including Clear without restarting capture.
- Idle fade and stale-caption removal.
- Locally hosted fonts and a transparent page background.
- Microphone locking while live and clear device-loss handling.
- Session identity, sequence numbers, and protection against stale updates.

### Prototype limitations not to carry over

Polyglot MUST NOT inherit those features:

- Electron wrapper or browser-based microphone capture.
- Remote/admin web controller.
- Phoenix backend or hosted account system.
- Global unauthenticated overlay channel.
- Fixed French-to-English-only configuration.
- Fixed visual theme.
- Dependency on a running development toolchain in production builds.

The reference implementation is a behavioral reference, not source code that must be reused verbatim.

## 4. Target users and jobs to be done

### Primary user

An independent streamer who:

- Streams from the same computer that runs OBS or compatible streaming software.
- Speaks to a multilingual audience.
- Wants translated captions without maintaining a browser control page.
- Owns a Soniox account and API credentials.
- Wants control over caption appearance and microphone selection.
- Is not expected to understand WebSockets, PCM audio, or speech-model APIs.

### Core jobs

- **When I prepare a stream,** I want a URL and a short OBS guide so setup takes only a few minutes.
- **When I speak,** I want translated captions to update quickly so viewers can follow the conversation.
- **When I stop speaking or clear captions,** I want old text to disappear predictably.
- **When the app is hidden,** I want capture and the overlay to continue running.
- **When my connection changes,** I want visible status and automatic recovery without changing the OBS URL.
- **When I customize a scene,** I want fonts and visual controls with an accurate preview.
- **When I manage cost,** I want to see my remaining Soniox balance without opening the Soniox Console.

## 5. Goals and non-goals

### MVP goals

- An NSH TSX native desktop controller with native system-tray behavior.
- Microphone enumeration and capture in the Rust `nshm` core using `cpal`.
- User-selected input and output languages using Soniox one-way translation.
- Real-time partial and finalized translated captions.
- A Rust-owned loopback web server and transparent OBS-compatible overlay.
- Continued capture, translation, and serving while the main window is hidden.
- Custom font import and core overlay appearance controls.
- Accurate shared Canvas rendering between the native controller preview and OBS overlay.
- Persistent non-secret settings and OS-secure credential storage managed by Rust.
- Soniox remaining-balance display.
- Clear connection, permission, credit, and device errors.
- No audio or transcript persistence by default.
- No required external service other than Soniox.

### Explicit MVP non-goals

- Translated audio, voice cloning, or dubbing.
- Twitch chat captions, Twitch native closed captions, or VOD subtitle files.
- An OBS plugin; the Browser Source is the integration.
- Cloud-hosted overlays, remote access, accounts, subscriptions, or team features.
- Multiple simultaneous overlays or multiple active translation sessions.
- Two-way conversational translation.
- Speaker diarization or guest mixing.
- Profanity filtering, manual caption editing, or delayed broadcast mode.
- Transcript history, replay, or export.
- Arbitrary advanced CSS in the MVP.
- Automatic font downloading from third-party services.
- Mobile support.

### Later candidates

- Multiple named appearance presets and theme import/export.
- Multiple overlays for landscape and vertical scenes.
- Optional same-language transcription.
- Optional display of source and target text together.
- Two-way translation.
- Custom vocabulary and translation terms.
- Sanitized advanced CSS.
- Optional LAN binding for OBS on another machine, with an explicit security warning.
- Opt-in transcript export as a separate privacy-reviewed feature.
- Signed auto-updates.

## 6. Proposed release scope

| Capability | MVP | Public beta / later |
| --- | --- | --- |
| Native Shell desktop app | Required on Linux, macOS Apple silicon, and Windows x86_64 | Signed and polished distribution |
| Linux x86_64 | Required MVP and alpha release; NixOS is the first validation environment | aarch64 and additional distributions after their acceptance matrices pass |
| macOS Apple silicon (arm64) | Required alpha artifact; unsigned/ad-hoc; acceptance matrix in §16.6 | Developer ID signing, notarization, and Intel/universal support after acceptance |
| Windows x86_64 (MSVC) | Required alpha artifact; unsigned; acceptance matrix in §16.7 | Authenticode signing and ARM support after acceptance |
| Soniox project API key | Required | Guided key validation and permission diagnostics |
| Soniox organization balance | Required when an organization key is supplied | Additional usage/cost views |
| User-selected language pair | Required | Validated quick presets and recent pairs |
| One local overlay | Required | Multiple named overlays |
| Transparent OBS Browser Source | Required | Other browser-source-compatible software |
| Core appearance controls and font import | Required | Presets, import/export, sanitized CSS |
| System-tray operation | Required | Optional launch at login |
| Transcript/audio storage | Excluded | Explicit opt-in only, if ever |
| Analytics/telemetry upload | Excluded | Local diagnostics export only |

A public release is blocked until each shipped platform passes its graphical acceptance matrix. Alpha artifacts may publish before those matrices run, but must not be described as accepted or production-ready.

### 6.1 Platform requirements

- **Linux:** a current desktop session on X11 or Wayland with glibc 2.39+, GTK 4.14+, and WebKitGTK 6.0 (the prebuilt NSH host links it even though Polyglot does not use a WebView). Tray support requires an AppIndicator-compatible panel or StatusNotifierItem host. Secret storage requires a running, unlocked Secret Service over DBus. Audio requires ALSA and a functioning PipeWire/PulseAudio-compatible session. NixOS with XFCE and PipeWire is the first validation environment; x86_64 is the release and Nix package target, with aarch64 planned later.
- **macOS:** macOS 14+ on Apple silicon. The package MUST include `NSMicrophoneUsageDescription`; without it macOS terminates an app that opens the microphone. Capture uses CoreAudio and secrets use the Keychain. The menu-bar/tray, hide-to-tray lifecycle, and single-instance behavior MUST match the Linux contract. Alpha packages are ad-hoc-signed and not notarized, so Gatekeeper requires explicit user approval; Developer ID signing and notarization come later.
- **Windows:** Windows 10/11 on x86_64 with the MSVC target. Capture uses WASAPI and secrets use Credential Manager. The notification-area tray, hide-to-tray lifecycle, and single-instance behavior MUST match the Linux contract. Alpha builds are unsigned, so SmartScreen may warn. Building requires Visual Studio Build Tools with the C++ workload and Windows SDK, Rust targeting `x86_64-pc-windows-msvc`, Bun, and NSH; the Nix devShell is unavailable on Windows, so builds run natively. Windows ARM is not a target.

## 7. User experience

### 7.1 Desktop layout

The native NSH TSX controller SHOULD provide three primary sections:

1. **Live**
   - Session status and primary Start/Stop action.
   - Microphone selector and input-level meter.
   - Input and output language selectors.
   - Original transcription preview.
   - Translated caption preview.
   - Clear button.
   - Overlay URL with **Copy OBS URL**, **Open overlay**, and a short setup guide.
2. **Appearance**
   - Interactive sample-caption preview using the same Canvas painter as the overlay.
   - Font, layout, color, visibility, and animation controls.
   - Reset-to-default action.
3. **Settings**
   - Soniox project and organization API-key management.
   - Remaining balance and last-refresh time.
   - Local server address/port and connection diagnostics.
   - Caption behavior settings.
   - Privacy and local-data information.

The current session status and Start/Stop control SHOULD remain visible when switching sections during a live session.

### 7.2 First-run onboarding

1. Explain that microphone audio is sent directly to Soniox and no Polyglot server exists.
2. Ask for the Soniox **project API key** required for real-time translation.
3. Optionally ask for a separate Soniox **organization API key** for balance display.
4. Request microphone permission through the operating system when capture is first tested or started.
5. Show available input devices and default to **System default**.
6. Default the initial pair to **French → English**, matching the reference workflow, while allowing any supported pair.
7. Start the local overlay server automatically and show **Copy OBS URL**.
8. Explain OBS setup:
   - Add a **Browser Source**.
   - Paste the copied URL.
   - Enable **Local file** only if explicitly supported by the implementation; normally the URL is HTTP and this option remains off.
   - Set the Browser Source dimensions to the stream canvas, initially recommended as 1920×1080.
   - Leave the page transparent; no custom OBS CSS is required.
9. Let the user test with sample text before starting real capture.

**Target:** a new user can display a real translated caption in OBS within five minutes, excluding download and Soniox account creation time.

### 7.3 Normal live session

- **Start translation**:
  - Validates required settings and credentials.
  - Clears previous on-screen captions and local previews.
  - Creates a new caption session and ordering epoch.
  - Starts microphone capture and the Soniox session.
  - Moves from **Starting** to **Live** only when audio can flow and the provider session is ready.
- Partial translated text updates while the person speaks.
- Finalized segments remain briefly behind the current partial segment.
- **Stop translation** stops capture, gracefully ends the Soniox stream, and clears the overlay.
- **Clear** immediately clears the desktop caption preview and overlay without stopping capture or changing the OBS URL.
- Starting an already-active session is impossible; Stop is disabled when no session is active.
- Microphone, source language, target language, model, and provider credentials are locked while Starting, Live, Reconnecting, or Stopping.
- Appearance changes remain available while live and apply without restarting translation.

### 7.4 Tray and application lifecycle

- The local HTTP/WebSocket server starts when the app becomes ready, even before translation starts.
- Closing the main window MUST hide it to the tray rather than quit Polyglot.
- Hiding or minimizing the controller MUST NOT stop:
  - Microphone capture.
  - Soniox streaming.
  - Caption processing.
  - The local overlay server.
  - Overlay WebSocket connections.
- The tray menu MUST include:
  - **Open Polyglot**.
  - **Start translation** or **Stop translation**, as appropriate.
  - **Clear captions**.
  - **Copy OBS URL**.
  - **Quit Polyglot**.
- Tray text/icon state SHOULD distinguish idle, live, reconnecting, and error states without relying on color alone.
- **Quit Polyglot** is the explicit operation that stops capture, ends the provider session, clears captions, closes the local server, and exits.
- Normal window close MUST hide the controller rather than destroy it or be treated as Quit. The controller configures NSH's explicit quit mode and handles close/reopen behavior; **Quit Polyglot**, the application Quit command, and OS shutdown MUST run the Rust core's owned shutdown path.
- A single-instance lock MUST prevent two app instances from capturing or serving simultaneously. Launching a second instance focuses/opens the existing controller. Prefer NSH's `singleInstance` manifest support and `secondInstance`/`reopen` events.
- Sleep/wake MUST produce a reconnecting state and a clean provider-session recovery; the app must not report Live while the provider connection is stale.

### 7.5 Balance experience

The Settings screen displays:

- Available balance in USD.
- Optionally, the granted/free portion of that balance.
- Invoice-billing status when applicable.
- A warning when the balance is exhausted.
- Last successful update time and a stale/error state.
- **Refresh** action.
- A link to the Soniox billing console, opened in the system browser.

If no organization key is configured, translation still works and the balance area explains which key is needed. A missing organization key MUST NOT block capture.

The balance is a polled account value, not a per-token live meter. The UI MUST NOT imply that it updates with every caption.

## 8. Functional requirements

### 8.1 Desktop and local server

- **APP-1:** The app MUST use Native Shell's mixed architecture: an NSH TSX native controller and a Rust `nshm` core in `ext/polyglot-native`. There is no React, MyGo, or Go runtime.
- **APP-2:** Production builds MUST bundle the NSH controller, Rust core, overlay assets, and default fonts. Node, Bun, a separate development server, or any other runtime MUST NOT be required to run the packaged app.
- **APP-3:** The embedded server MUST bind to `127.0.0.1` by default and must not listen on all interfaces.
- **APP-4:** The server MUST run independently of controller-window visibility.
- **APP-5:** The server MUST expose a stable overlay URL and a health endpoint.
- **APP-6:** The default port SHOULD be `43117` and MUST be configurable.
- **APP-7:** If the configured port is unavailable, the app MUST show a clear error and MAY offer an available fallback port. It must not silently change an OBS URL that may already be installed in a scene.
- **APP-8:** Server shutdown and startup MUST be idempotent and safe across settings changes and app quit.
- **APP-9:** Changing the port requires a server restart and a user-visible updated URL; active caption delivery must recover or be clearly restarted.

### 8.2 Audio capture

- **AUD-1:** The app MUST enumerate real microphone/input devices and include **System default**.
- **AUD-2:** Devices SHOULD refresh after hardware changes. An unavailable saved device falls back to System default only while stopped.
- **AUD-3:** Capture MUST request mono, signed 16-bit little-endian PCM at 16 kHz, converting/resampling from device capabilities when needed.
- **AUD-4:** Audio MUST flow directly from the Rust capture service to Soniox over TLS; no Polyglot relay may receive it.
- **AUD-5:** The capture callback MUST copy audio into an owned bounded buffer before returning and MUST NOT perform blocking network writes on the real-time audio callback thread.
- **AUD-6:** A local input-level meter SHOULD update approximately every 100 ms without recording audio.
- **AUD-7:** Microphone permission denial MUST provide platform-appropriate recovery instructions.
- **AUD-8:** Removing the selected device while live MUST NOT silently switch to another microphone. The app should stop or enter a clear recoverable Error state.
- **AUD-9:** Audio queues MUST be bounded. Backpressure or reconnects must not create unbounded memory growth.

### 8.3 Translation and languages

- **TRN-1:** The user MUST be able to select one Soniox-supported input language and a different output language.
- **TRN-2:** The MVP MUST use Soniox one-way real-time translation.
- **TRN-3:** The selected source language MUST be sent as a strict language hint when supported by the selected model.
- **TRN-4:** The output language MUST be sent as `translation.target_language`.
- **TRN-5:** Language options SHOULD come from a versioned built-in catalog based on Soniox's supported languages, with a provider metadata refresh as a later enhancement.
- **TRN-6:** Source and target must differ; invalid combinations are rejected before capture starts.
- **TRN-7:** The desktop preview MUST distinguish original transcription from translated output.
- **TRN-8:** Only translated tokens MUST appear in the default stream overlay.
- **TRN-9:** Provider-specific token shapes MUST remain inside the Soniox adapter; the caption reducer consumes normalized events.

### 8.4 Caption window and publication

A caption update is a bounded **window**, not an accumulating transcript.

- **PUB-1:** Each window contains a current `partial` string and a small `finalized` string array.
- **PUB-2:** The default window retains at most the two most recent finalized segments and the active partial segment.
- **PUB-3:** Final tokens from Soniox are appended once; non-final tokens replace the previous non-final buffer on every provider response.
- **PUB-4:** Original and translated tokens MUST be reduced independently according to `translation_status`.
- **PUB-5:** Empty and unchanged windows MUST NOT be rebroadcast on every timer tick.
- **PUB-6:** Partial updates SHOULD be published at most once every 180 ms, with the latest state coalesced between sends.
- **PUB-7:** A newly finalized segment MUST trigger an immediate update rather than wait for the partial timer.
- **PUB-8:** Segment length MUST be bounded, initially at 500 characters, with safe Unicode handling.
- **PUB-9:** Start, Stop, Clear, and terminal provider errors MUST clear the displayed overlay.
- **PUB-10:** Every update MUST carry session/epoch identity and a monotonically increasing sequence so delayed events cannot overwrite newer state.
- **PUB-11:** Clear MUST invalidate queued events and previously visible finalized content so stale text cannot reappear.
- **PUB-12:** The server retains only the latest caption window and theme snapshot in memory, not caption history.

### 8.5 Overlay behavior

- **OVL-1:** The overlay MUST be a transparent web page compatible with an OBS Browser Source.
- **OVL-2:** `html`, `body`, and the root renderer MUST have transparent backgrounds and no margins, scrollbars, selection, or pointer interaction.
- **OVL-3:** Empty captions MUST render no background container.
- **OVL-4:** By default, the overlay displays up to two finalized segments and the current partial segment.
- **OVL-5:** After seven seconds without a new caption update, text begins a 500 ms fade; after 7.5 seconds it is removed. Both timing values SHOULD be configurable.
- **OVL-6:** New valid caption updates cancel pending fade/removal timers.
- **OVL-7:** Clear removes text immediately without waiting for the fade timer.
- **OVL-8:** Content hidden by Clear or stale expiry MUST NOT reappear from a repeated old payload.
- **OVL-9:** A newly connected overlay receives one current snapshot, not historical messages.
- **OVL-10:** WebSocket disconnect MUST immediately clear visible text. The page then reconnects with bounded backoff and resynchronizes to current state.
- **OVL-11:** Snapshot/caption expiry metadata MUST prevent stale text from being rendered after a delayed reconnect.
- **OVL-12:** Theme and font changes MUST be reflected without manually refreshing OBS.
- **OVL-13:** The overlay MUST remain blank when no translation session is active; connection/status diagnostics belong in the desktop app, not on stream.

### 8.6 Appearance and fonts

- **DSN-1:** The native NSH controller preview and public overlay MUST share one TypeScript Canvas painter and one versioned, validated theme schema. The painter targets the common HTML Canvas 2D / NSH `CanvasRenderingContext2D` subset; it must not depend on DOM layout or a browser-only renderer.
- **DSN-2:** Appearance edits MUST update the sample preview immediately and persist automatically.
- **DSN-3:** Users MUST be able to import local `.ttf`, `.otf`, `.woff`, and `.woff2` font files.
- **DSN-4:** Imported fonts MUST be validated by size and file signature, copied into Polyglot's app-data font directory, and served locally.
- **DSN-5:** Users MUST be able to remove an imported font. Removing a font in use restores the default family.
- **DSN-6:** Font licensing remains the user's responsibility; the app must not upload imported fonts.
- **DSN-7:** Core appearance controls MUST include:
  - Font family.
  - Font size and weight.
  - Text color and opacity.
  - Previous/finalized text opacity.
  - Text alignment.
  - Line height.
  - Background color and opacity.
  - Background padding and corner radius.
  - Optional text shadow or outline.
  - Maximum caption width.
  - Top, center, or bottom placement.
  - Horizontal and vertical offsets.
  - Number of finalized segments, within a small bounded range.
  - Idle delay and fade duration.
- **DSN-8:** Values MUST be range-checked and invalid values replaced with safe defaults.
- **DSN-9:** The default theme MUST remain readable on both bright and dark game footage.
- **DSN-10:** Sample/preview text MUST NOT be published to the real OBS overlay.

### 8.7 Soniox balance

- **BAL-1:** The app MUST call `GET https://api.soniox.com/v1/organization/balance` with the organization API key as a Bearer token.
- **BAL-2:** `available_balance_usd` MUST be displayed as the remaining prepaid balance.
- **BAL-3:** Decimal API strings MUST NOT be parsed through binary floating-point for accounting/display calculations.
- **BAL-4:** Balance SHOULD refresh on app launch, on manual request, shortly after a session ends, and every five minutes while the controller is visible.
- **BAL-5:** Hidden/tray operation SHOULD reduce or pause routine balance polling; it must not create unnecessary network traffic.
- **BAL-6:** Poll failures MUST preserve the last known value, label it stale, and expose the error without disrupting translation.
- **BAL-7:** Rate limiting MUST use backoff and respect the Organization API limit.

## 9. Technical architecture

### 9.1 Technology choices

- **Desktop shell:** Native Shell (NSH) in mixed mode. The controller entry is TSX rendered through native NSH views; it is not an Electron app, browser tab, or embedded web page.
- **Application core:** Rust in the project-local NSH module (`nshm`) at `ext/polyglot-native`. Rust owns capture, networking, persistence, secrets, caption correctness, the overlay server, and long-lived runtime state.
- **Controller UI:** NSH TSX and native NSH components. React and DOM APIs are not used.
- **Overlay:** a lightweight, plain transparent browser page for OBS. It imports the shared TypeScript Canvas painter and theme schema. Bun MAY bundle this page at development/build time; neither Bun nor Node is a production runtime.
- **Local server:** a Rust-owned HTTP server with bundled static assets and a maintained Rust WebSocket implementation, bound to `127.0.0.1` by default.
- **Audio:** `cpal` for device enumeration, permission interaction, capture, and format conversion. Capture stays behind a small Rust trait so platform behavior can be tested and replaced.
- **Persistence:** versioned JSON for non-secret settings, resolved and atomically written by Rust in platform application-data directories.
- **Secrets:** Rust services use the operating-system credential store. NSH `Storage` is non-secret application state and MUST NOT hold Soniox keys.
- **Speech boundary:** NSH Speech recognition is not an audio source. It returns transcripts rather than raw microphone PCM and therefore cannot implement Polyglot's provider pipeline.
- **Provider:** direct Soniox REST and WebSocket APIs from Rust.

The Step 0 scaffold currently selects Tokio, Axum, Tungstenite with Rustls, and `keyring`; these choices MUST pass the spikes before they are treated as final. No choice may move API keys into TypeScript, NSH Storage, overlay payloads, or logs. The production package is assembled by `nsh package`; it includes the compiled Rust core and bundled controller/overlay assets without a development toolchain.

### 9.2 Components

1. **NSH desktop shell (`src/`, `App.tsx`)**
   - Native windows, tray, application menu, single-instance/reopen behavior, and quit-mode wiring.
   - Renders controller controls and subscribes to a narrow, typed Rust state/command interface.
   - Keeps UI event handling short; no network, keychain, file, audio, or caption reduction runs on the UI thread.
2. **Rust runtime coordinator (`ext/polyglot-native`)**
   - Owns service lifetimes, cancellation, session state, ordering epochs, and graceful shutdown.
   - Projects bounded state snapshots and events to the NSH controller.
3. **Settings service**
   - Loads, validates, migrates, and atomically saves non-secret settings and theme data.
   - Stores only configured/not-configured credential state in controller-facing data.
4. **Secrets service**
   - Reads/writes Soniox keys through the OS credential store.
   - Never returns secret values across the NSH bridge.
5. **Audio service**
   - Device enumeration, permission handling, `cpal` capture, format conversion, level metering, and bounded buffering.
6. **Soniox adapter**
   - WebSocket session configuration and authentication.
   - Audio writes, keepalive, reconnect, response parsing, and normalized events.
   - Organization-balance REST client and stable error mapping.
7. **Caption reducer**
   - Separates original/translated tokens.
   - Maintains final and non-final buffers.
   - Produces bounded, ordered caption windows and Clear events.
8. **Overlay hub**
   - Stores only current caption/theme snapshots.
   - Fans out coalesced updates and handles slow/disconnected clients.
9. **Loopback HTTP/WebSocket server**
   - Serves overlay assets, local fonts, health, snapshots, and WebSocket connections.
10. **Controller frontend**
    - Native Live, Appearance, and Settings surfaces; diagnostics; balance; shared Canvas preview.
11. **Shared caption painter (`web/shared/`)**
    - Framework-neutral TypeScript drawing functions, theme contract, and layout logic shared by the NSH Canvas preview and browser overlay.
12. **Overlay frontend (`web/overlay/`)**
    - Transparent rendering, theme application, idle cleanup, reconnect, and stale-state protection.

### 9.3 Data flow

```mermaid
flowchart LR
  Mic[Microphone] -->|PCM audio| Audio[Rust cpal service]
  Audio -->|TLS WebSocket audio| Soniox[Soniox real-time API]
  Soniox -->|Original and translated tokens| Adapter[Rust Soniox adapter]
  Adapter --> Reducer[Rust caption reducer]
  Reducer -->|Bounded preview state| Bridge[Typed NSH bridge]
  Bridge --> Controller[Native NSH TSX controller]
  Reducer -->|Bounded translated caption windows| Hub[Rust overlay hub]
  Settings[Rust settings and theme] --> Hub
  Fonts[Imported local fonts] --> Server[Rust loopback server]
  Hub --> Server
  Server -->|HTTP and WebSocket| OBS[OBS Browser Source]
  Org[Soniox Organization API] -->|Balance only| Coordinator[Rust runtime]
  Coordinator --> Bridge
```

### 9.4 Project boundaries

The NSH mixed scaffold owns `nsh.json`, `nsh.lock`, `tsconfig.json`, `package.json`, `App.tsx`, `src/`, `ext/`, `web/`, `assets/`, and Cargo manifests/lockfiles. Within that scaffold, preserve these responsibilities:

```text
App.tsx                     native NSH controller entry and app-shell wiring
src/                        native controller pages, state bindings, and UI components
ext/polyglot-native/        Rust nshm core
  src/audio/                capture trait and cpal implementation
  src/captions/             normalized tokens, reducer, ordering, windowing
  src/config/               settings validation, migration, atomic persistence
  src/overlay/              hub and event/schema types
  src/server/               loopback HTTP routes, WebSocket, bundled assets
  src/secrets/              OS credential-store integration
  src/soniox/               realtime client, balance client, error mapping
  src/runtime.rs            lifecycle, ownership, session coordination
web/shared/                 TypeScript Canvas painter and validated theme contract
web/overlay/                plain Browser Source entry point and page shell
assets/                     default fonts, icons, tray resources
```

These are responsibility boundaries, not a mandate to create a generated framework layout. Raw Soniox response types stay inside the Rust Soniox adapter. Provider and audio code know nothing about OBS or NSH windows. Controller code never parses provider payloads or receives secret values. Theme data crossing the Rust/TypeScript boundary is validated before publication, and contract tests keep the Rust DTOs and TypeScript schema aligned.

## 10. Soniox integration

### 10.1 Real-time session

The initial implementation uses:

- Endpoint: `wss://stt-rt.soniox.com/transcribe-websocket`.
- Model: `stt-rt-v6`, stored as configuration rather than scattered as a constant.
- Authentication: `Authorization: Bearer <project-api-key>` on the WebSocket connection.
- Audio: binary `pcm_s16le` frames, mono, 16 kHz.
- Translation: `one_way` with the selected target language.
- Endpoint detection enabled.
- Soniox stream reconnect enabled.

A representative start request is:

```json
{
  "model": "stt-rt-v6",
  "audio_format": "pcm_s16le",
  "sample_rate": 16000,
  "num_channels": 1,
  "language_hints": ["fr"],
  "language_hints_strict": true,
  "enable_endpoint_detection": true,
  "enable_reconnect": true,
  "translation": {
    "type": "one_way",
    "target_language": "en"
  }
}
```

The deprecated `api_key` start-request field MUST NOT be the sole authentication mechanism.

### 10.2 Token handling

For every provider response:

1. Reject responses belonging to an obsolete app session/epoch.
2. Process response sequence numbers when reconnect is active.
3. Separate tokens by `translation_status`:
   - `original` or `none`: source transcription.
   - `translation`: target-language output.
4. Append final tokens once.
5. Replace non-final buffers with the current response's non-final tokens.
6. Produce separate original-preview and translated-overlay windows.
7. Do not assume one-to-one timestamps or alignment between source and translated tokens.
8. Do not expect timestamps on translated tokens.

### 10.3 Connection lifecycle

- Use bounded binary audio messages well below Soniox's per-message maximum.
- Follow Soniox keepalive rules during idle periods.
- Use Soniox's reconnect URL/token and last-response sequence when available.
- Resend only audio messages Soniox reports as unreceived; prevent duplicate replay.
- Keep only a short bounded audio buffer during reconnect, initially proposed at ten seconds.
- If buffered audio cannot be replayed without creating an unacceptable delay, discard the oldest audio and surface that speech may have been missed.
- Reconnect uses exponential backoff with jitter, capped at 30 seconds, while the user-intended session remains active.
- Authentication, permission, invalid-configuration, and exhausted-balance errors MUST NOT be retried blindly.
- Soniox streams support at most 300 minutes of audio. On `max_duration_reached`, the coordinator MUST open a fresh stream if the user has not stopped, without changing the OBS URL.
- On Stop, send Soniox's required empty text frame and continue reading until the finished response or a short shutdown timeout.
- Starting a fresh provider stream clears non-final buffers and must not replay pre-outage captions.

### 10.4 API keys and balance

Soniox project and organization keys are different and are not interchangeable:

- A **project API key** is required for real-time STT/translation.
- An **organization API key**, beginning with `snx_org_`, is required for Organization API balance access.
- The organization key SHOULD have only the read permission needed for balance.
- A project key cannot be used as a fallback for the balance endpoint.

The balance client uses `https://api.soniox.com`, not a regional project endpoint.

### 10.5 Error mapping

| Condition | User-visible behavior | Retry behavior |
| --- | --- | --- |
| Missing/invalid project key (`401`) | Explain that the project key is invalid and unlock settings after Stop/Error | No automatic retry |
| Missing permission (`403`) | Explain required real-time STT permission | No automatic retry |
| Balance/budget exhausted (`402`) | Show the specific balance or budget problem and billing link | No automatic retry until credentials/billing change |
| Rate/concurrency limit (`429`) | Show a concise limit error | Backoff only when safe |
| Timeout/service unavailable/network | Reconnecting state and attempt count | Automatic with backoff |
| Maximum stream duration (`413`) | Brief Reconnecting state | Start a fresh provider stream |
| Microphone permission denied | OS-specific permission instructions | Retry only after user action |
| Selected microphone removed | Device-lost error; no silent fallback | Require user action |
| Local server bind failure | Show port conflict and updated-port action | Require user action or explicit fallback |
| Organization balance request fails | Keep last value and mark stale | Independent of translation |

Provider errors should retain stable `error_type` and `request_id` in local diagnostics, while showing streamer-friendly text in the UI.

## 11. Local server and overlay protocol

### 11.1 Routes

The exact paths may change during implementation, but the initial contract is:

| Route | Purpose |
| --- | --- |
| `GET /overlay` | Transparent overlay HTML/JS entry point |
| `GET /assets/*` | Embedded overlay static assets |
| `GET /fonts/*` | Imported local font files |
| `GET /api/v1/overlay/snapshot` | Current caption/theme snapshot for initial load and diagnostics |
| `GET /ws/overlay` | Realtime snapshots, captions, theme updates, Clear, and heartbeat |
| `GET /healthz` | Local server health only; no secrets or transcript content |

The controller itself is mounted by Native Shell and communicates with the Rust `nshm` through its typed bridge. The loopback HTTP server MUST NOT expose a controller page or unauthenticated admin API.

### 11.2 Overlay access

- The copied URL SHOULD include a high-entropy, revocable, read-only overlay token, for example `http://127.0.0.1:43117/overlay?token=...`.
- The token grants access only to the current local overlay snapshot/stream, never to settings, credentials, capture, or Clear operations.
- Rotating the token produces a new OBS URL and rejects subsequent requests using the old token.
- WebSocket upgrade requests MUST validate the token and apply appropriate Host/Origin checks for a loopback service.
- No route may return either Soniox API key.
- Binding to non-loopback interfaces is outside the MVP and must require a separate security design.

### 11.3 Event model

Initial event types:

- `snapshot`: complete current theme and caption state.
- `caption`: replaces the current caption window.
- `theme`: replaces the current validated theme and font revision.
- `clear`: empties captions immediately.
- `ping` / `pong`: connection health.

A caption payload SHOULD have this shape:

```json
{
  "type": "caption",
  "session_id": "01K...",
  "epoch": 3,
  "sequence": 42,
  "partial": "This sentence is still being translated",
  "finalized": [
    "This is the previous completed sentence.",
    "This is the latest completed sentence."
  ],
  "sent_at": "2026-11-21T12:00:00Z",
  "expires_at": "2026-11-21T12:00:10Z"
}
```

- `epoch` changes on Start, Clear, Stop, terminal Error, and app restart.
- `sequence` increases monotonically within an epoch.
- Clients ignore lower/equal sequences and obsolete epochs after resynchronization.
- `expires_at` is based on the configured idle lifetime and is evaluated using a server/client time-offset estimate or a bounded local equivalent.
- A WebSocket is ordered, but identity checks are still required because publication and session callbacks are concurrent.
- Slow clients receive the latest coalesced state rather than an unbounded queue.
- Heartbeats detect half-open connections; they do not carry transcript history.

## 12. Overlay rendering and default theme

### 12.1 Reference canvas

- Design and test initially at 1920×1080.
- Layout MUST respond to the actual Browser Source viewport rather than assuming fixed screen resolution.
- Vertical-canvas support is a later preset, not an MVP acceptance requirement.

### 12.2 Default appearance

The initial default follows the reference project:

- Bottom-centered, 64 px above the lower edge.
- 96 px horizontal page padding.
- Maximum caption width: 1200 px.
- Black background at 80% opacity.
- Rounded corners and a subtle shadow.
- Finalized text: 30 px, medium weight, white at 75% opacity.
- Partial text: 36 px, semibold, fully opaque white.
- Locally hosted default font; JetBrains Mono is a candidate if redistributed with its license.
- Empty captions render no container.
- Pointer events disabled.

### 12.3 Theme data

Theme data is versioned and stored separately from provider credentials. It includes only validated presentation values, for example:

```json
{
  "version": 1,
  "font_family": "JetBrains Mono",
  "font_size_px": 36,
  "finalized_font_size_px": 30,
  "font_weight": 600,
  "text_color": "#ffffff",
  "finalized_opacity": 0.75,
  "line_height": 1.25,
  "text_align": "center",
  "max_width_px": 1200,
  "placement": "bottom",
  "offset_x_px": 0,
  "offset_y_px": 64,
  "page_padding_x_px": 96,
  "background_color": "#000000",
  "background_opacity": 0.8,
  "background_padding_px": 20,
  "corner_radius_px": 12,
  "text_shadow": true,
  "finalized_segments": 2,
  "idle_delay_ms": 7000,
  "fade_duration_ms": 500
}
```

The frontend painter converts validated data to Canvas drawing operations. The overlay MUST NOT inject arbitrary HTML or unsanitized CSS from theme fields. A small static page shell handles transparency and Canvas sizing; caption layout and painting stay in the shared painter.

## 13. Persistence, privacy, and security

### 13.1 Local files

Use the platform application-data directory resolved by the Rust core (through NSH's documented app identity/location behavior or a Rust platform-directory library):

```text
<app-data>/polyglot/
  settings.json
  fonts/
    <generated-id>.<extension>
  logs/
    polyglot.log
```

- `settings.json` is versioned, validated on load, and written atomically.
- It contains server preferences, overlay token, microphone ID, languages, model, caption behavior, and theme.
- Corrupt settings produce a recoverable error and a backup where possible; the app must not crash in a loop.
- Logs are bounded/rotated and contain operational diagnostics only.
- No full transcript, raw audio, or API key is written to logs or settings.

### 13.2 Secrets

- Store the project key under a dedicated OS credential-store entry such as `soniox-project-api-key`.
- Store the organization key separately as `soniox-organization-api-key`.
- Retrieve secrets only inside Rust services when needed. The NSH bridge exposes set/replace/delete/configured operations, never a read-back value.
- On Linux use Secret Service over DBus. A locked, absent, or unreachable service triggers the memory-only fallback rather than a file-based secret.
- On macOS use the Keychain and on Windows use Credential Manager. The same locked/unavailable behavior and memory-only fallback apply, and secrets never become files or frontend state.
- Never return secret values through NSH bindings, NSH Storage, overlay routes, URLs, logs, crash reports, or frontend state.
- The UI exposes only configured/not-configured state and replacement/deletion actions.
- If OS secure storage is unavailable, explain the limitation and offer memory-only entry for that app run. Plaintext fallback MUST NOT happen silently.

### 13.3 Privacy and data lifetime

- Raw audio exists only in bounded in-memory buffers and is sent directly to Soniox.
- Only the current caption window and current theme exist in the overlay hub.
- Desktop previews are bounded and cleared on Start, Stop, Clear, and Quit.
- No caption history is persisted by default.
- No analytics, tracking, crash-upload service, advertisements, or third-party font requests are permitted in the MVP.
- The only required outbound connections are to documented Soniox API endpoints and user-initiated links opened in the system browser.
- The app must clearly disclose that Soniox processes microphone audio and generated text according to the user's Soniox terms.

### 13.4 Local attack surface

- Loopback-only binding is the default trust boundary, not a claim that all local processes are trusted.
- Use the overlay token and request checks to reduce accidental or cross-site access.
- Apply HTTP/WebSocket message size limits and connection timeouts.
- Imported font parsing should use browser/font tooling rather than executing files.
- Do not expose settings mutation, key management, microphone control, or arbitrary filesystem access through the local HTTP server.
- Production releases SHOULD be code-signed. The current alpha artifacts are unsigned or ad-hoc-signed and are not production distributions: macOS has no Developer ID signature or notarization, and Windows has no Authenticode signature.

## 14. State, recovery, and edge cases

### 14.1 Session state machine

```text
Stopped → Starting → Live → Stopping → Stopped
                   ↘ Reconnecting ↗
Starting / Live / Reconnecting → Error
Error → Starting (explicit Retry)
Stopped / Error → application Quit
```

Rules:

- Only the runtime coordinator changes provider/capture state.
- Every async callback carries session identity so an old Rust task cannot alter a new session.
- Stop and Quit cancel pending reconnects and timers, join or explicitly detach owned tasks, and close audio, provider, server, and client resources.
- The UI and tray derive from the same state snapshot.
- Fatal errors stop publishing and clear the overlay.
- Reconnecting keeps the user's intent active but does not claim the session is Live.

### 14.2 Required edge-case behavior

- **No speech:** no empty caption container; keepalive maintains the provider stream as required.
- **Clear while speaking:** old content disappears immediately; only newly accepted provider output can populate the new epoch.
- **OBS opens before translation:** overlay connects and remains blank.
- **OBS refreshes while live:** receives current non-expired snapshot and theme.
- **App crashes or is force-killed:** OBS socket closes and the overlay clears immediately.
- **Network drops while hidden:** tray status changes to Reconnecting and recovery continues.
- **Computer sleeps:** stale provider state is discarded on wake and reconnected cleanly.
- **Font removed during a session:** overlay switches to default without requiring an OBS refresh.
- **Port conflict:** existing OBS URL is not silently changed.
- **Balance key missing:** translation remains fully usable.
- **Balance exhausted mid-session:** provider error becomes a clear billing error; no infinite reconnect loop.
- **Long stream:** stream-duration rotation and all buffers are tested beyond five hours.

## 15. Non-functional requirements

### Responsiveness

- Local receipt-to-WebSocket-publish overhead SHOULD remain below 50 ms at p95 for finalized events, excluding Soniox processing time.
- Partial publication uses the 180 ms coalescing cadence; local processing must not add an avoidable second queue delay.
- The overlay SHOULD render a received update within one animation frame under normal OBS load.
- NSH UI event handlers MUST remain short. Network, keychain, file, capture, provider, and caption work runs in the Rust core, off the UI thread; bridge payloads are bounded snapshots/events rather than transcript streams.

### Reliability

- Hiding/minimizing the controller MUST NOT throttle caption processing or local serving.
- A temporary provider interruption MUST NOT change the OBS URL.
- Reconnect MUST NOT create duplicate capture devices, duplicate provider sessions, or stale caption replay.
- Every resource—audio stream, socket, Rust task, timer, server listener, and NSH subscription—MUST have explicit cancellation/ownership.
- The app MUST converge to a blank/current overlay after disconnects and restarts.

### Resource use

- Memory MUST remain approximately constant during long sessions apart from normal runtime variation.
- Caption payloads, provider buffers, preview buffers, logs, and reconnect audio MUST all be bounded.
- The idle app SHOULD consume negligible CPU; no UI polling loop should run when event-driven updates suffice.
- Long-session soak tests SHOULD cover at least eight hours, including minimized operation, reconnects, sleep/wake, and balance polling.

### Compatibility and accessibility

- Validate against the current stable OBS Studio Browser Source on the release platform.
- Controller controls MUST be keyboard accessible and have readable labels/focus states.
- Status MUST NOT rely only on color.
- User-selected fonts must support the selected target language's glyphs; missing-glyph fallback should be documented and tested with non-Latin scripts.

### Distribution

- Production app assets, the compiled Rust core, NSH runtime, and default fonts MUST be bundled in the package produced by `nsh package`.
- Linux x86_64 is a required MVP and alpha target. `nsh package --target linux` MUST produce an installable archive that runs on a clean guest with the documented GTK/WebKit, AppIndicator, Secret Service, ALSA, and PipeWire/PulseAudio prerequisites but without Rust, Bun, Node, or a development server. The same tarball is the only Nix package and pin. AppImage/Flatpak formats MAY follow after the archive passes acceptance.
- macOS Apple silicon is a required alpha target. `nsh package --target macos` MUST produce a `Polyglot.app` whose `Info.plist` contains `NSMicrophoneUsageDescription`; the release bundle is ad-hoc re-signed and zipped. It MUST run without Rust, Bun, Node, or a development server. Developer ID signing, notarization, and Intel/universal builds are deferred.
- Windows x86_64 (MSVC) is a required alpha target. `nsh package --target windows` MUST produce a native app directory, zipped for release, that runs without Rust, Bun, Node, or a development server. The executable is unsigned and Authenticode signing is deferred; Windows ARM is not targeted.
- The build must bundle licenses for NSH, Rust/transitive native dependencies, `cpal`, fonts, the overlay bundler's dependencies, and frontend code as required.

## 16. Testing strategy

Run checks from the repository root inside `devenv shell` on Linux and macOS once the scaffold is complete. On Windows, run the same commands from PowerShell with the native Bun, Rust MSVC, and NSH toolchain because the Nix devShell is unavailable there.

```sh
nsh check
nsh test
cargo test --manifest-path ext/polyglot-native/Cargo.toml
cargo fmt --manifest-path ext/polyglot-native/Cargo.toml -- --check
cargo clippy --manifest-path ext/polyglot-native/Cargo.toml --all-targets -- -D warnings
nsh package --target linux
nsh package --target macos
nsh package --target windows
```

`nsh check` type-checks the TSX controller and Rust targets; `nsh test` runs the NSH test suite and Rust crate tests. The direct Cargo commands provide focused native-core feedback. Overlay bundling uses the scaffold's documented Bun command, recorded in `docs/step0.md`, and is development/build tooling only. Automated tests MUST NOT require real Soniox credentials.

### 16.1 Unit tests

- Caption reducer:
  - Final tokens append once.
  - Non-final tokens replace rather than accumulate.
  - Original and translation tokens remain separate.
  - Reconnect sequence replay does not duplicate text.
  - Finalization publishes immediately.
  - Window limits and Unicode length limits hold.
  - Clear/epoch invalidation prevents old content returning.
- Publication:
  - 180 ms throttling, latest-state coalescing, and deduplication.
  - Sequence and epoch ordering.
  - Slow-client queues remain bounded.
- Settings:
  - Defaults, validation, migration, corrupt-file recovery, and atomic save.
  - Secret values never serialize into settings.
- Theme:
  - Range validation, font fallback, and default recovery.
  - Rust/TypeScript schema contract checks for every versioned theme field.
  - Shared painter output for controller Canvas and browser Canvas under the same viewport/theme inputs.
- Balance:
  - Decimal-string handling, invoice/exhausted states, stale responses, and rate-limit backoff.
- Session state machine:
  - Valid/invalid transitions, Stop during Starting, old-callback rejection, and Quit cancellation.

### 16.2 Integration tests with a fake Soniox server

- Start request contains the selected source/target and PCM configuration.
- API key is sent using connection authentication, not exposed to the overlay.
- Audio frames arrive in the expected format.
- Partial/final token streams produce correct overlay events.
- Graceful Stop sends the empty text frame and consumes the finished response.
- Reconnect uses the latest reconnect token and `last_seq`.
- Authentication, credit, service, timeout, and maximum-duration errors map correctly.
- Long-session rotation starts only one replacement session.
- Organization balance responses and failures update the controller without affecting capture.

### 16.3 Browser/OBS tests

- Transparent background and no empty-state box.
- Shared Canvas painter produces matching controller preview and overlay output.
- Idle fade, Clear, Stop, disconnect, and app crash remove text.
- Refresh/reconnect receives current state only.
- Theme/font updates apply live.
- Imported fonts load without internet access.
- Long words, multiline captions, RTL text, CJK text, and emoji do not break layout.
- 1920×1080 and scaled Browser Source viewports remain readable.
- No caption/status diagnostics accidentally appear on stream.

### 16.4 Manual platform acceptance

- Microphone permission granted, denied, and later re-enabled.
- Input-device hotplug and Bluetooth/USB device changes.
- Hide to tray for an extended active session.
- Quit from window, tray, OS shortcut, and signal during development.
- Sleep/wake and temporary network loss.
- Single-instance enforcement.
- Secure-storage unavailable/unlocked behavior.
- Packaged-app behavior without development tools running.

### 16.5 Linux MVP acceptance matrix

Linux acceptance MUST run on a real Linux host/VM with a graphical XFCE session, PipeWire, and OBS Studio. A headless `nsh test` run is necessary but not sufficient. Record the architecture, distribution/kernel, GTK/WebKit versions, desktop session, audio server, OBS version, and package SHA-256 for each run.

| Area | Required proof | Example guest checks |
| --- | --- | --- |
| Window and tray | NSH window opens, resizes, and remains keyboard accessible; close hides to tray; tray Open, Start/Stop, Clear, Copy OBS URL, and Quit work; tray state is visible without color alone | `nsh run`; `nsh test --target linux src/native-runtime.test.tsx`; inspect XFCE panel/AppIndicator and exercise every tray action |
| Single instance | A second launch focuses the existing controller and creates no second capture device, provider session, or loopback listener | Start the packaged app twice; verify one process/listener and one active session |
| `cpal` capture | Default and named devices enumerate; mono 16 kHz PCM reaches Soniox; input meter works; unplug/device loss is explicit; ALSA and PipeWire/Pulse compatibility both work | `wpctl status`; `arecord -f S16_LE -r 16000 -c 1 -d 3 /tmp/polyglot-test.wav`; repeat with a PipeWire monitor/synthetic source and a physical microphone when attached |
| Keychain / Secret Service | Keys persist across restart with an unlocked Secret Service; locked/unavailable storage produces the documented memory-only fallback and never plaintext or frontend read-back | `busctl --user list \| grep org.freedesktop.secrets`; lock the keyring or stop its service, restart Polyglot, and verify fallback/recovery |
| Loopback overlay | Server binds only to `127.0.0.1`; token, Host/Origin, snapshot, WebSocket, and health behavior match the protocol; non-loopback access fails | `ss -ltnp`; `curl -fsS http://127.0.0.1:43117/healthz`; test the copied tokenized URL and rejected requests |
| OBS rendering | Transparent Browser Source shows only translated captions; preview/overlay painter parity, fonts, idle fade, Clear, reconnect, live theme updates, CJK/RTL/emoji, and scaled viewports pass | Add the copied URL in OBS; run the Browser/OBS scenarios in §16.3 and MVP scenarios 1–22 |
| Sleep/resume | Suspend/resume during a live session produces Reconnecting, then clean recovery with the same OBS URL and no stale/duplicate captions | Suspend the guest, resume it, and inspect tray/controller state, provider logs, and OBS output |
| Packaging | `nsh package --target linux` archive installs and runs on a clean NixOS guest with documented desktop/audio/secret prerequisites but without Rust, Bun, Node, or devenv in `PATH`; Quit leaves no process; licenses are present | Build in `devenv shell`, extract outside the project, launch from XFCE, rerun the matrix, and record artifact hash |
| Long session | At least eight hours minimized/tray-only with reconnect, device change, sleep/resume, and bounded memory | Observe RSS/CPU, caption correctness, listener count, and clean shutdown |

A Lima VM uses synthetic/null audio unless a host microphone is explicitly attached. Synthetic capture proves format and pipeline behavior, but physical-microphone acceptance remains required on at least one Linux host before release. See [docs/step0.md](./docs/step0.md) for the reproducible VM setup.

### 16.6 macOS Apple silicon acceptance matrix

macOS acceptance MUST run on a real Apple silicon Mac with a graphical session, CoreAudio input, and OBS Studio. A headless `nsh test` run is necessary but not sufficient. Record the macOS version, Mac model/chip, OBS version, and package SHA-256 for each run.

| Area | Required proof |
| --- | --- |
| Microphone permissions | The TCC prompt appears with the declared usage description; grant, deny, and later re-enable all behave explicitly; denial produces platform-appropriate recovery instructions and no silent capture |
| Window and menu-bar tray | The NSH window opens, resizes, and remains keyboard accessible; close hides to the menu-bar tray; tray Open, Start/Stop, Clear, Copy OBS URL, and Quit work; tray state is visible without color alone |
| Hide to tray and lifecycle | Audio, translation, the overlay URL, and an existing OBS connection survive hiding the window; only explicit Quit tears them down |
| Single instance | A second launch focuses the existing controller and creates no second capture device, provider session, or loopback listener |
| CoreAudio capture | Default and named devices enumerate; mono 16 kHz PCM reaches Soniox; the input meter works; unplug/device loss is explicit; permission denial and recovery follow §8.2 |
| Keychain | Keys persist across restart with an unlocked Keychain; locked/unavailable storage produces the documented memory-only fallback and never plaintext or frontend read-back |
| Loopback overlay | The server binds only to `127.0.0.1`; token, Host/Origin, snapshot, WebSocket, and health behavior match the protocol; non-loopback access fails |
| OBS rendering | Transparent Browser Source shows only translated captions; preview/overlay painter parity, fonts, idle fade, Clear, reconnect, live theme updates, CJK/RTL/emoji, and scaled viewports pass |
| Sleep/resume | Sleep/wake during a live session produces Reconnecting, then clean recovery with the same OBS URL and no stale or duplicate captions |
| Packaged app | The zipped `Polyglot.app` launches with the ad-hoc signature and `NSMicrophoneUsageDescription`; Gatekeeper approval works; it runs without Rust, Bun, Node, or a development server; licenses are present |
| Clean quit | Quit stops capture, closes the provider and server, and leaves no process or tray icon |
| Long session | At least eight hours minimized/tray-only with reconnect, device change, sleep/resume, and bounded memory |

### 16.7 Windows x86_64 acceptance matrix

Windows acceptance MUST run on a real Windows 10/11 x86_64 host or VM with a graphical session, WASAPI input, and OBS Studio. A headless `nsh test` run is necessary but not sufficient. Record the Windows version/build, OBS version, and package SHA-256 for each run.

| Area | Required proof |
| --- | --- |
| Microphone permissions | Windows microphone privacy settings grant, deny, and later re-enable access explicitly; denial produces platform-appropriate recovery instructions and no silent capture |
| Window and notification-area tray | The NSH window opens, resizes, and remains keyboard accessible; close hides to the notification area; tray Open, Start/Stop, Clear, Copy OBS URL, and Quit work; tray state is visible without color alone |
| Hide to tray and lifecycle | Audio, translation, the overlay URL, and an existing OBS connection survive hiding the window; only explicit Quit tears them down |
| Single instance | A second launch focuses the existing controller and creates no second capture device, provider session, or loopback listener |
| WASAPI capture | Default and named devices enumerate; mono 16 kHz PCM reaches Soniox; the input meter works; unplug/device loss is explicit; permission denial and recovery follow §8.2 |
| Credential Manager | Keys persist across restart while Credential Manager is available; unavailable storage produces the documented memory-only fallback and never plaintext or frontend read-back |
| Loopback overlay | The server binds only to `127.0.0.1`; token, Host/Origin, snapshot, WebSocket, and health behavior match the protocol; non-loopback access fails |
| OBS rendering | Transparent Browser Source shows only translated captions; preview/overlay painter parity, fonts, idle fade, Clear, reconnect, live theme updates, CJK/RTL/emoji, and scaled viewports pass |
| Sleep/resume | Sleep/wake during a live session produces Reconnecting, then clean recovery with the same OBS URL and no stale or duplicate captions |
| Packaged app | The zipped native app launches with the unsigned executable; SmartScreen approval works; it runs without Rust, Bun, Node, or a development server; licenses are present |
| Clean quit | Quit stops capture, closes the provider and server, and leaves no process or notification-area icon |
| Long session | At least eight hours minimized/tray-only with reconnect, device change, sleep/resume, and bounded memory |

These matrices are required before claiming platform acceptance or shipping a public release. The alpha release workflow publishes without them; do not describe an alpha artifact as accepted. Graphical acceptance is separate from headless CI on every platform.

## 17. MVP acceptance scenarios

1. **First caption:** With valid credentials and microphone permission, the user selects French → English, starts translation, speaks, and sees translated partial/final text in both the desktop preview and OBS.
2. **Language choice:** At least two different validated language pairs work without code changes, and the Soniox start request contains the selected pair.
3. **No browser controller:** After setup, capture and translation run entirely from the desktop app.
4. **Tray continuity:** Closing/hiding the window does not interrupt audio, translation, the overlay URL, or an OBS connection.
5. **Explicit quit:** Quit stops capture and provider activity, closes the server, and leaves no running process.
6. **Windowing:** More than the configured number of finalized sentences never accumulate; only the bounded window and current partial are shown.
7. **Deduplication:** Unchanged partial text does not create repeated overlay events every timer tick.
8. **Immediate finalization:** A newly finalized segment appears without waiting for the next partial interval.
9. **Idle cleanup:** Default captions fade at seven seconds and are empty after 7.5 seconds.
10. **Manual clear:** Clear immediately empties desktop and overlay text; delayed/repeated finalized content does not resurrect it.
11. **Crash cleanup:** Force-terminating Polyglot causes the overlay to clear through socket loss.
12. **Reconnect:** A temporary provider outage shows Reconnecting, recovers without changing the OBS URL, and does not replay stale pre-outage captions.
13. **Device safety:** The selected microphone cannot change while live; unplugging it produces a clear error rather than silent input switching.
14. **Appearance:** Font, color, size, position, width, background, and fade changes appear in preview and OBS and survive restart.
15. **Preview isolation:** Sample appearance text never appears in the actual OBS overlay.
16. **Custom fonts:** An imported local font works in OBS with networking to every non-Soniox host unavailable.
17. **Balance:** A valid read-only organization key displays `available_balance_usd`, free balance when present, and last-updated time.
18. **Balance independence:** Missing or failing balance lookup does not block translation.
19. **Credential safety:** Neither the controller API, overlay page, settings file, nor logs expose either permanent Soniox key.
20. **Local-only server:** The listener is unreachable through a non-loopback interface under default settings.
21. **Port conflict:** An occupied port produces an explicit diagnostic and no silent OBS URL change.
22. **Long session:** An extended soak test shows no unbounded memory growth, timer throttling in tray mode, or failure at Soniox stream-duration rotation.
23. **Platform parity:** The complete Linux MVP acceptance matrix passes on x86_64 NixOS with XFCE, PipeWire, Secret Service, AppIndicator tray support, and OBS; each packaged archive runs without development tools. The macOS Apple silicon and Windows x86_64 matrices also pass before either platform is claimed as accepted or included in a public release.

## 18. Delivery plan

### Milestone 0 — Step 0 scaffolding and technical spikes

- Initialize the NSH mixed scaffold and confirm the pinned Native Shell, Rust, Cargo, and overlay-bundler versions from `devenv shell` on Linux and macOS, and from the native Windows setup.
- Prove close-to-tray/hide and continued background HTTP serving without UI-thread work on Linux, macOS, and Windows.
- Prove `cpal` device enumeration, permission handling, mono/16 kHz capture, and packaged-app microphone access on Linux with ALSA/PipeWire, macOS with CoreAudio, and Windows with WASAPI, including synthetic and physical input where available.
- Prove Rust OS-credential write/read/delete behavior for Secret Service, the macOS Keychain, and Windows Credential Manager, including locked/unavailable secure storage and the memory-only fallback, without exposing values to TSX.
- Prove the Linux shell can build the official Native Shell runtime with GTK 4.14+, WebKitGTK 6.0, AppIndicator, Secret Service, ALSA, PipeWire, and pkg-config prerequisites; prove the macOS build with the Apple SDK and the Windows build with the MSVC toolchain and Windows SDK.
- Connect a minimal Rust client to Soniox with a project key and stream real microphone PCM.
- Verify one-way translation and original/translated token separation.
- Verify balance retrieval with a separate read-only organization key.
- Validate the shared TypeScript Canvas painter in both NSH Canvas and a plain browser Canvas.
- Confirm the plain OBS page can be bundled at build time and included in Linux, macOS, and Windows release packages without a runtime bundler.
- Decide the final Rust networking and OS-credential dependencies; Linux x86_64, macOS Apple silicon, and Windows x86_64 are the release targets.

**Exit condition:** microphone → Rust core → Soniox → normalized translated tokens works in packaged desktop processes on Linux, macOS, and Windows; tray serving survives hiding the window on all three; secrets never cross into controller state; platform secure-storage/audio fallbacks are proven; and every overlay package builds and runs without a production Bun/Node dependency.

### Milestone 1 — Desktop foundation and local overlay

- Implement settings/secrets, app lifecycle, tray menu, and single instance.
- Implement the loopback HTTP server, health check, tokenized overlay URL, and embedded static page.
- Add WebSocket snapshot/caption/theme/Clear protocol and OBS setup UI.
- Implement the transparent overlay and shared Canvas painter with the default theme.
- Add explicit session state and clean shutdown.

**Exit condition:** sample/real test events render reliably in OBS and the server remains available while the controller is hidden.

### Milestone 2 — Real translation pipeline

- Implement the audio service and bounded capture buffer.
- Implement the Soniox adapter, token normalizer, caption reducer, and local previews.
- Add Start/Stop/Clear, throttling, deduplication, immediate finalization, and idle cleanup.
- Add keepalive, reconnect, error mapping, device loss, and stream-duration rotation.
- Add focused reducer and fake-provider tests.

**Exit condition:** all core live-caption acceptance scenarios pass, including reconnect and crash cleanup.

### Milestone 3 — Appearance and font management

- Implement the shared theme schema and validated controls.
- Add accurate interactive sample preview.
- Add local font import, validation, persistence, serving, removal, and fallback.
- Broadcast live theme/font updates and test multilingual rendering.

**Exit condition:** a user can customize and persist a readable overlay without editing CSS or refreshing OBS.

### Milestone 4 — Balance, hardening, and packaging

- Add organization-key management, balance polling, stale states, and billing warnings.
- Complete log redaction, settings migration, payload limits, and request checks.
- Run long-session, sleep/wake, minimized, device-hotplug, and crash tests on Linux, macOS, and Windows.
- Build the Linux, macOS, and Windows release artifacts, and bundle required licenses for each.
- Write concise Linux, macOS, and Windows OBS, Soniox-key, microphone/OS-credential, audio, and troubleshooting guides.

**Exit condition:** the packaged apps satisfy the MVP acceptance scenarios on Linux, macOS, and Windows and the platform acceptance matrices without a development server or external Polyglot service.

## 19. Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| `cpal`/platform audio behavior undermines packaging or permissions | Missing captions or rejected release | Validate packaged ALSA/PipeWire, CoreAudio, and WASAPI; isolate capture behind a Rust trait; test permission denial, device changes, synthetic input, and sample formats |
| Linux GTK/WebKit, AppIndicator, Secret Service, or audio dependencies differ across hosts | Tray, secrets, or capture fail on required MVP platform | Pin tested NixOS/XFCE/PipeWire versions; provide explicit host prerequisites; run the Linux acceptance matrix on x86_64 |
| macOS TCC or ad-hoc signing blocks microphone or launch | No capture or Gatekeeper rejection | Include `NSMicrophoneUsageDescription`, re-sign ad hoc after editing the bundle, document Gatekeeper approval, and test permission deny/re-enable in §16.6 |
| Windows WASAPI, Credential Manager, or MSVC toolchain differs across hosts | Capture, secrets, or launch fail | Pin the MSVC target and build tools, test the packaged zip without development tools, and document SmartScreen and privacy settings in §16.7 |
| NSH mixed bridge or desktop lifecycle interrupts long-lived Rust work | Frozen controller or stopped captions | Keep runtime ownership in Rust; use bounded snapshots/events; validate explicit quit mode, tray-only operation, and shutdown on Linux, macOS, and Windows |
| Translation quality varies by voice, microphone, and language | Core value varies | Test real streamer setups and multiple pairs; preserve strict language hints and clear diagnostics |
| Provider stream/network limits interrupt long streams | Caption gaps | Native reconnect, bounded buffering, fresh-stream rotation, visible state |
| Partial updates flood OBS or the local hub | Latency/resource use | 180 ms coalescing, deduplication, bounded per-client queues |
| Crash or delayed event leaves stale text on stream | Visible stream defect | Clear on socket close, epochs/sequences, expiry, no history replay |
| Imported fonts lack target-language glyphs | Unreadable captions | Glyph/fallback testing, system fallback stack, clear font guidance |
| Users assume one Soniox key fetches balance | Confusing setup | Label project vs organization keys and make balance key optional |
| Balance polling hits limits or becomes stale | Incorrect cost display | Five-minute default polling, manual refresh, backoff, last-updated/stale labels |
| Loopback server is treated as fully trusted | Unwanted local access | Read-only token, Host/Origin checks, no admin routes, payload limits |
| Advanced customization breaks OBS rendering | Support burden | Validated theme fields first; defer arbitrary CSS |
| API changes or model differences | Runtime incompatibility | Central adapter, versioned configuration, contract tests, current documentation links |

## 20. Decisions made in this draft

- Polyglot is a local desktop product, not the hosted multi-tenant product described by the reference standalone-product draft.
- Linux x86_64, macOS Apple silicon, and Windows x86_64 are the alpha release targets; Linux x86_64 is the only Nix package and pin.
- The Rust `nshm` core, not controller TypeScript or browser JavaScript, owns microphone capture and Soniox communication.
- NSH provides native desktop windows, tray, accessibility, lifecycle, and the typed TSX/Rust bridge; it does not replace the product's Rust runtime.
- NSH Storage is not secret storage, and NSH Speech is not a raw-audio capture API.
- The production overlay server is embedded in the Rust core and long-lived; it is not merely a development server.
- The default server binding is loopback-only.
- The MVP uses one-way translation and one overlay.
- The default initial pair is French → English, but both languages are user-selectable.
- Permanent user-owned Soniox keys are stored in the OS credential store; temporary browser credentials are unnecessary because no browser connects directly to Soniox.
- Balance requires a separate organization API key and never blocks translation.
- The overlay uses WebSockets and current-state snapshots rather than historical event replay.
- Appearance preview and OBS share a Canvas painter; sample text never enters the live publication pipeline.
- JSON plus OS secure storage is sufficient for the MVP; SQLite is unnecessary.

## 21. Open questions to resolve during implementation

1. Which Linux desktop environments beyond the required NixOS/XFCE validation baseline should receive additional acceptance testing for the first public beta?
2. Should closing the window always hide to tray, or should a preference allow close-to-quit? This draft requires hide-to-tray for safety.
3. Is the default JetBrains Mono-style caption appropriate, or should Polyglot launch with a more stream-oriented sans-serif theme?
4. Which appearance controls need named presets in the first public beta?
5. Should users be able to choose **Auto-detect** for the input language in addition to explicit source-language selection?
6. Should the local overlay token rotate on every launch for secrecy, or persist for a stable OBS URL? This draft favors persistence with manual rotation.
7. What reconnect audio-buffer duration produces the best trade-off between missed speech and caption delay?
8. Should Clear remove text only, or also reset both original and translated preview history? This draft clears both visible windows while capture continues.

These questions do not block Milestone 0.

## 22. Reference documentation

### Native Shell

- [Documentation](https://nsh.dev/docs)
- [Installation and platform requirements](https://nsh.dev/docs/installation)
- [CLI](https://nsh.dev/docs/cli)
- [Mixed TSX + Rust apps](https://nsh.dev/docs/nshm)
- [Desktop windows, application lifecycle, single instance, and tray](https://nsh.dev/modules/nsh-desktop)
- [Canvas](https://nsh.dev/docs/canvas)
- [Testing](https://nsh.dev/docs/testing-and-trace)

### Rust

- [`cpal` audio capture](https://github.com/RustAudio/cpal)
- [Tokio](https://tokio.rs/)
- [Rust platform directories](https://github.com/dirs-dev/directories-rs)
- [OS keychain access](https://github.com/hardfault1/rust-keyring)

### Soniox

- [Real-time WebSocket API](https://soniox.com/docs/api-reference/stt/websocket-api)
- [Real-time speech-to-text translation](https://soniox.com/docs/translation/stt-translation/rt-translation)
- [Supported languages](https://soniox.com/docs/stt/concepts/supported-languages)
- [Organization API](https://soniox.com/docs/guides/organization-api)
- [Organization balance endpoint](https://soniox.com/docs/api-reference/organization/get_organization_balance)
- [API errors](https://soniox.com/docs/api-reference/errors)

### Rust audio

- [`cpal`](https://github.com/RustAudio/cpal)
