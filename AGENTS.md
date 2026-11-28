# Polyglot v2

## Current shape and sources of truth

- This is an early **NSH 0.7.2 mixed TSX + Rust scaffold**, not React, Electron, or a DOM app. `nsh.json` points to `app/app.tsx`; the local native module is `ext/polyglot-v2-native` (a standalone Cargo workspace).
- The current Live, Appearance, and Settings screens use hard-coded sample data; provider, persistence, and other backend behavior remain unimplemented. The Rust crate still contains scaffold examples (`Badge`, `Format`, `Counter`). Do not mistake planned behavior in the specification for implemented functionality.
- `SPECIFICATION.md` defines target product behavior. Its references to `src/`, `App.tsx`, `ext/polyglot-native`, and `web/` describe the planned layout and are stale relative to the current `app/` and `ext/polyglot-v2-native` paths; those planned directories do not all exist yet.
- `DESIGN.md` and the current Doop canvas govern visuals. Load the repo's `polyglot-nsh` skill for controller TSX work and `polyglot-design` before inspecting or changing Doop designs; their detailed conventions are not repeated here.

## Setup and verification

Run commands from the repository root inside `devenv shell`. The devenv supplies the pinned NSH, Rust, Bun/Node 24, and Linux GTK4/WebKitGTK 6 dependencies, and sets `GSK_RENDERER=cairo` for the Linux host.

```sh
nsh dev                 # native desktop host with hot reload
nsh check               # Rust check plus TSX typecheck
nsh test                # headless NSH tests; currently discovers 0 tests
bunx biome check .      # non-mutating Biome lint/format/assist check
```

- **Do not create or modify tests unless the user explicitly asks.** Run relevant existing tests for verification; if none exist, report that instead of adding tests.
- Focus existing NSH tests with `nsh test path/to/file.test.tsx` or `nsh test --filter <substring>`. Automated tests must not require real Soniox credentials.
- For focused native verification, use the real manifest path:

  ```sh
  cargo test --manifest-path ext/polyglot-v2-native/Cargo.toml
  cargo fmt --manifest-path ext/polyglot-v2-native/Cargo.toml -- --check
  cargo clippy --manifest-path ext/polyglot-v2-native/Cargo.toml --all-targets -- -D warnings
  ```

  Baseline caveat: the Clippy command currently fails on the scaffold's `Counter::new` (`clippy::new_without_default`); this is pre-existing, not necessarily caused by your change.
- `bun run format` is **not format-only**: it runs `biome check --write --unsafe` across the repository, including unsafe lint/assist fixes. For a scoped write, use `bunx biome check --write --unsafe <paths>`.

## NSH and native-module gotchas

- NSH component bodies run once; updates come from signals and fine-grained JSX bindings, not React-style rerenders. Do not destructure changing props or snapshot `useThemeColors()` into a body local. Wrapper components use reactive `split`, forward `rest`, and place caller styles last; follow `app/components/typography.tsx` and `button.tsx`.
- Use native `nsh` / `nsh/base` components, not React or DOM APIs. Use the shared components and centralized Phosphor registry in `app/components/icon.tsx` rather than introducing parallel controls or icon families.
- `app/styles/` mirrors Doop's controller tokens and is separate from both NSH's native token theme and Rust's `nsh_base::theme()`. Call `colors()` inside reactive bindings, provide color roles in both palettes, and do not expect classes such as `bg-accent` or `text-muted` to use the Polyglot mirror.
- Never edit generated `.nsh/` or `app/.nsh/` files, including their tsconfigs and native declarations. Put TypeScript overrides in `app/tsconfig.json`; NSH generates `polyglot-v2-native` declarations from the Rust exports registered in `src/lib.rs`.

## Product boundaries that must survive implementation

- Keep Soniox credentials and provider/audio/network work in Rust. Secret values must never cross into TSX, NSH Storage, settings files, overlay payloads, URLs, or logs; expose only configured/not-configured state.
- There is no Polyglot cloud, account, analytics, or default transcript/audio persistence. The overlay is loopback-only by default and receives only the current bounded translated caption window, never sample-preview text or provider secrets.
- Closing the controller means hide-to-tray, not quitting. Keep capture, translation, and the local overlay server alive while hidden; only explicit Quit tears them down.
