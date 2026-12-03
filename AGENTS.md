# Polyglot

## Current shape and sources of truth

- This is an early **NSH 0.7.2 mixed TSX + Rust scaffold**, not React, Electron, or a DOM app. `nsh.json` points to `app/app.tsx`; the local native module is `ext/polyglot-native` (a standalone Cargo workspace).
- The current Live, Appearance, and Settings screens use hard-coded sample data; provider, persistence, and other backend behavior remain unimplemented. The Rust crate still contains scaffold examples (`Badge`, `Format`, `Counter`). Do not mistake planned behavior in the specification for implemented functionality.
- `SPECIFICATION.md` defines target product behavior. Its references to `src/`, `App.tsx`, `ext/polyglot-native`, and `web/` describe the planned layout and are stale relative to the current `app/` and `ext/polyglot-native` paths; those planned directories do not all exist yet.
- `DESIGN.md` and the current Doop canvas govern visuals. Load the repo's `polyglot-nsh` skill for controller TSX work and `polyglot-design` before inspecting or changing Doop designs; their detailed conventions are not repeated here.

## Setup and verification

On Linux and macOS, run commands from the repository root inside the devenv shell. `.envrc` loads it through direnv after `direnv allow`; without direnv, prefix commands with `devenv shell --`. The devenv supplies the pinned NSH, Rust, and Bun/Node 24. On Windows, use the native Bun, Rust MSVC, and NSH toolchain because the Nix devShell is unavailable.

- **Linux x86_64** is the primary release target and the only Nix package. The devenv adds GTK4, WebKitGTK 6, ALSA, PipeWire, and `pkg-config`, and sets `GSK_RENDERER=cairo` and `LIBCLANG_PATH` for the pipewire bindgen step.
- **macOS Apple silicon** is a release target for an unsigned/ad-hoc alpha app. It needs Xcode or the Command Line Tools for the Apple SDK and linker; the devenv supplies everything else, and no `pkg-config` or GTK is involved (`patchelf` belongs to the Linux packaging step). Capture uses CoreAudio, credentials live in the macOS Keychain, and the package includes `NSMicrophoneUsageDescription`.
- **Windows x86_64 (MSVC)** is a release target for an unsigned alpha zip, built natively with Bun, Rust, and NSH because the Nix devShell is unavailable. Runtime capture uses WASAPI and credentials live in Windows Credential Manager. Windows ARM is not targeted.

The alpha release matrix is Linux x86_64 `tar.gz`, macOS arm64 zipped `.app`, and Windows x86_64 MSVC zip. Do not claim Developer ID signing, notarization, Authenticode signing, production readiness, universal/Intel macOS, Windows ARM, or completed graphical acceptance.

```sh
nsh dev                 # native desktop host with hot reload
nsh check               # Rust check plus TSX typecheck
nsh test                # headless NSH tests; currently discovers 0 tests
bunx biome check .      # non-mutating Biome lint/format/assist check
bun run release check   # every release gate; runs on any host, Nix format only where Nix exists
```

- `bun run release build` and `verify` package and check the current host's artifact, so run them on Linux, macOS, and Windows respectively. `bun run release pin` and `tag` write and check the Linux Nix pin, so they still require Linux. CI runs the release gates on Ubuntu, macOS, and Windows; the **Release** workflow builds all three artifacts, then pins, tags, and publishes once with a combined `SHA256SUMS`.
- **Do not create or modify tests unless the user explicitly asks.** Run relevant existing tests for verification; if none exist, report that instead of adding tests.
- Focus existing NSH tests with `nsh test path/to/file.test.tsx` or `nsh test --filter <substring>`. Automated tests must not require real Soniox credentials.
- For focused native verification, use the real manifest path:

  ```sh
  cargo test --manifest-path ext/polyglot-native/Cargo.toml
  cargo fmt --manifest-path ext/polyglot-native/Cargo.toml -- --check
  cargo clippy --manifest-path ext/polyglot-native/Cargo.toml --all-targets -- -D warnings
  ```

  Clippy runs with `-D warnings` and is currently clean; keep it that way.
- `bun run format` is **not format-only**: it runs `biome check --write --unsafe` across the repository, including unsafe lint/assist fixes. For a scoped write, use `bunx biome check --write --unsafe <paths>`.

## NSH and native-module gotchas

- NSH component bodies run once; updates come from signals and fine-grained JSX bindings, not React-style rerenders. Do not destructure changing props or snapshot `useThemeColors()` into a body local. Wrapper components use reactive `split`, forward `rest`, and place caller styles last; follow `app/components/typography.tsx` and `button.tsx`.
- Use native `nsh` / `nsh/base` components, not React or DOM APIs. Use the shared components and centralized Phosphor registry in `app/components/icon.tsx` rather than introducing parallel controls or icon families.
- `app/styles/` mirrors Doop's controller tokens and is separate from both NSH's native token theme and Rust's `nsh_base::theme()`. Call `colors()` inside reactive bindings, provide color roles in both palettes, and do not expect classes such as `bg-accent` or `text-muted` to use the Polyglot mirror.
- Never edit generated `.nsh/` or `app/.nsh/` files, including their tsconfigs and native declarations. Put TypeScript overrides in `app/tsconfig.json`; NSH generates `polyglot-native` declarations from the Rust exports registered in `src/lib.rs`.

## Product boundaries that must survive implementation

- Keep Soniox credentials and provider/audio/network work in Rust. Secret values must never cross into TSX, NSH Storage, settings files, overlay payloads, URLs, or logs; expose only configured/not-configured state.
- There is no Polyglot cloud, account, analytics, or default transcript/audio persistence. The overlay is loopback-only by default and receives only the current bounded translated caption window, never sample-preview text or provider secrets.
- Closing the controller means hide-to-tray, not quitting. Keep capture, translation, and the local overlay server alive while hidden; only explicit Quit tears them down.
