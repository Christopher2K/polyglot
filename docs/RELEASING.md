# Releasing Polyglot

Polyglot alpha releases publish three artifacts from one GitHub Release:

- a Linux x86_64 tarball, which is also pinned as the Nix package;
- a macOS Apple silicon zip containing `Polyglot.app`;
- a Windows x86_64 MSVC zip.

All three are unsigned or ad-hoc-signed alpha builds. They are not signed production distributions: there is no Developer ID or notarization on macOS and no Authenticode signature on Windows. The Linux tarball remains the only artifact that is pinned and packaged for Nix, and that package stays x86_64 Linux-only.

Everything below except the Windows steps runs from the repository root inside `devenv shell`. Windows builds use the native Bun, Rust, and NSH toolchain because the Nix devShell is unavailable there.

## Platform targets

| Platform | Architecture | Artifact | Signing | Nix |
| --- | --- | --- | --- | --- |
| Linux | x86_64 | `polyglot-<version>-linux-x86_64.tar.gz` | none | `packages.x86_64-linux.polyglot` |
| macOS 14+ | Apple silicon (arm64) | `polyglot-<version>-macos-arm64.zip`, containing `Polyglot.app` | ad-hoc | no |
| Windows 10/11 | x86_64 (MSVC) | `polyglot-<version>-windows-x86_64.zip` | none | no |

Artifact architecture follows the existing `<target>-<arch>` convention, with Apple silicon spelled `arm64`.

Not shipped in the alpha matrix: Linux aarch64, Intel or universal macOS, Windows ARM, Developer ID/notarized macOS builds, Authenticode-signed Windows builds, and any format other than the three above (AppImage, Flatpak, MSIX). Those stay in [Later](#later) or in [`SPECIFICATION.md`](../SPECIFICATION.md) §6.

### Build hosts

- **Linux:** the devenv adds GTK4, WebKitGTK 6, ALSA, PipeWire, and `pkg-config`, and sets `GSK_RENDERER=cairo` and `LIBCLANG_PATH` for the pipewire bindgen step.
- **macOS:** an Apple silicon Mac on macOS 14 or newer with Xcode or the Command Line Tools for the Apple SDK and linker. The devenv supplies the rest; no `pkg-config` or GTK is involved (`patchelf` belongs to the Linux packaging step). Capture uses CoreAudio and credentials live in the macOS Keychain.
- **Windows:** Windows 10/11 x86_64 with Visual Studio Build Tools (Desktop development with C++ and the Windows SDK), a Rust toolchain targeting `x86_64-pc-windows-msvc`, Bun, and the NSH CLI. Build natively from PowerShell; `devenv shell` and `nix develop` are not available on this host. Runtime capture uses WASAPI and credentials live in Windows Credential Manager.

## Unsigned alpha artifacts

The alpha workflow does not sign for distribution.

- **macOS:** `nsh package --target macos` produces an ad-hoc-signed app. `release build` adds `NSMicrophoneUsageDescription` to the bundled `Info.plist`, then re-signs ad hoc because editing the bundle invalidates the signature. macOS TCC terminates an app that opens the microphone without that key. Gatekeeper still warns on first launch, and users must allow the app explicitly. There is no Developer ID signature and no notarization ticket.
- **Windows:** the executable is not Authenticode-signed, so SmartScreen may warn on first launch.
- **Linux:** the tarball is not signed; publish and verify `SHA256SUMS` instead.

Do not describe these builds as production-ready, signed, notarized, or accepted on a platform. Graphical acceptance is a separate step that the alpha workflow skips; see [Acceptance record](#acceptance-record).

## Versioning

- `nsh.json` is the single source of truth for the app version (`version`), build number (`build`), and bundle id (`id`).
- `Cargo.toml`'s package version mirrors `nsh.json`; `bun run release check` fails when they drift.
- Versions are [semver](https://semver.org). Tags are `v<version>` (for example `v0.1.0`).
- `build` is a positive integer that increases on every release. Use `--build` when rebuilding the same version.
- Stay on `0.y.z` until the graphical acceptance matrices pass for the platforms being claimed. Treat `1.0.0` as the public-beta line.
- Never move or reuse a tag. A broken release gets a new patch version.
- Pre-releases use `v0.2.0-rc.1`; GitHub marks them as pre-releases and they are not the Nix pin.

## One-time setup

Before the first public release:

- The production bundle id is `dev.christopher2k.polyglot`. It replaced the `com.example.polyglot` placeholder, so changing it later would move app data.
- The 1024×1024 light and dark icons are in `app/assets/brand-logo.png` and `app/assets/brand-logo-dark.png`, from the Doop **Brand** page.
- [ ] Provide a reproducible Linux acceptance host or VM: NixOS, XFCE, PipeWire, Secret Service, an AppIndicator panel, and OBS Studio.
- [ ] Provide a macOS acceptance host: Apple silicon, macOS 14+, CoreAudio input, Keychain, menu-bar tray, and OBS Studio.
- [ ] Provide a Windows acceptance host: Windows 10/11 x86_64, WASAPI input, Credential Manager, a notification-area tray, and OBS Studio.
- [ ] Decide where the release signing key for auto-updates will live. The key is not needed for these unsigned alpha artifacts and must stay offline.

`release build` warns, and `release pin` and `release tag` refuse to publish, if the bundle id is ever set back to a placeholder.

## Release checklist

Copy this into the release pull request or the GitHub Release draft. For the current alpha, the automated **Release** workflow skips the acceptance items; the remaining items still apply.

- [ ] CI is green on the release commit on Ubuntu, macOS, and Windows, `main` is clean, and `bun run release check` passes locally.
- [ ] Version and build number are bumped, synced to `Cargo.toml`, `Cargo.lock`, and `nsh.lock`, and committed.
- [ ] Release notes are written and reviewed.
- [ ] The Linux, macOS, and Windows artifacts are built from the same release commit and their SHA-256 hashes are recorded.
- [ ] The Linux acceptance matrix was run against that exact Linux SHA-256 and recorded below.
- [ ] The macOS and Windows acceptance matrices were run against their exact SHA-256s and recorded below before any public release or platform-support claim.
- [ ] The combined `SHA256SUMS` lists all three artifacts.
- [ ] The Nix pin is committed.
- [ ] The `v<version>` tag is pushed once.
- [ ] The GitHub Release is published with all three artifacts and the combined `SHA256SUMS`.
- [ ] `nix build .#polyglot` succeeds from the published Linux pin.

## Commands

Build each artifact on its own host from the same commit. `release build` and `release verify` package and check only the current host's target, so run them on Linux, macOS, and Windows respectively. `release pin` and `release tag` remain Linux-only because they write the Nix pin and check the Linux tarball.

```sh
# Linux (inside devenv shell)

# 1. Bump nsh.json, Cargo.toml, and Cargo.lock, then review and commit.
bun run release bump patch
git add nsh.json nsh.lock ext/polyglot-native/Cargo.toml ext/polyglot-native/Cargo.lock
git commit -m "chore(release): v0.1.0"

# 2. Write and commit notes, then run every gate and build the tarball.
$EDITOR notes/v0.1.0.md
git add notes/v0.1.0.md
git commit -m "docs: add v0.1.0 release notes"
bun run release build --notes notes/v0.1.0.md
bun run release verify

# 3. Run the Linux acceptance matrix using dist/v0.1.0/... and record it.

# 4. Pin the Linux artifact for NixOS and commit the pin.
bun run release pin
git add nix/release.nix
git commit -m "chore(release): pin v0.1.0 for Nix"

# 5. Tag the release commit and push it.
bun run release tag --push

# 6. Create the GitHub Release with all three platform artifacts and the
#    combined SHA256SUMS, paste the notes, then confirm the Nix package builds.
nix build .#polyglot
```

```sh
# macOS (inside devenv shell, same commit)
bun run release build --notes notes/v0.1.0.md
bun run release verify
```

```powershell
# Windows (native PowerShell, same commit)
bun install --frozen-lockfile
bun run release build --notes notes/v0.1.0.md
bun run release verify
```

`release bump` accepts `major`, `minor`, `patch`, or an explicit version such as `0.1.0`. It increments `build` unless `--build` is given.

`release build` refuses a dirty tree or an already-tagged version. Use `--allow-dirty` only for local trial builds that will never be published. Each build writes `dist/v<version>/` on that host with its own artifact, `SHA256SUMS` line, notes, and metadata; the release workflow merges the platform checksum files into one `SHA256SUMS`.

`release verify` checks the archive layout, the checksums, and the recorded metadata for the current host's artifact. It does not replace the acceptance matrices.

`release tag` creates an annotated tag and, with `--push`, pushes both the branch and the tag. Without `--push` it prints the command to run.

## Automated alpha release

For the current alpha, the **Release** workflow (`.github/workflows/release.yml`) does the whole release from `main`:

- builds and verifies one artifact on each runner: Linux on `ubuntu-24.04`, macOS Apple silicon on `macos-15`, and Windows x86_64 on `windows-2022`
- uses `notes/v<version>.md` if it is committed, otherwise generates notes from git history
- writes and commits `nix/release.nix` from the Linux artifact for stable versions; prereleases leave the existing pin unchanged
- creates and pushes `v<version>` once, after all three builds succeed
- publishes one GitHub Release with the Linux tarball, the macOS zip, the Windows zip, and a combined `SHA256SUMS`
- builds the published Nix package for stable versions

Run it from **Actions → Release → Run workflow** on `main`. Bump and commit the version first if this is a new release. The workflow deliberately skips all three graphical acceptance matrices while Polyglot is an alpha with a single user; the manual checklist above remains the process for a public release.

For a stable release with a changed pin, the tag points to the generated pin commit and the artifacts were built from its parent, which differs only by `nix/release.nix`. If the pin was already committed, or for a prerelease, the tag points directly to the build commit. If the workflow fails after pushing the tag but before publishing the release, delete the pushed tag and release before rerunning; the workflow refuses to overwrite either.

## CI

`.github/workflows/ci.yml` runs on pull requests, pushes to `main`, `v*` tags, and manual dispatch. It runs the release gates on three runners:

- `ubuntu-24.04` inside `nix develop`, with the Nix store cache;
- `macos-15` (Apple silicon) inside `nix develop`;
- `windows-2022` natively, because the Nix devShell is unavailable on Windows.

Each job installs its toolchain, runs `bun install --frozen-lockfile`, then `bun run release check`. The Windows job installs Bun, the Rust MSVC toolchain, NSH, and the remaining gate tools directly rather than through Nix. All three run the same headless gates; Nix formatting is checked on Linux and macOS, because Windows has no Nix tooling. None runs a graphical acceptance matrix, and headless CI cannot replace one.

The separate **Release** workflow builds, pins, tags, publishes, and verifies the published Nix package on the three platforms above; neither workflow runs the acceptance matrices.

## What `build` produces

Each platform writes to `dist/v<version>/` on its own host. The published release combines them:

- `polyglot-<version>-linux-x86_64.tar.gz` — the `nsh package` archive with bundled licenses added.
- `polyglot-<version>-macos-arm64.zip` — the zipped `Polyglot.app` with `NSMicrophoneUsageDescription` and an ad-hoc signature.
- `polyglot-<version>-windows-x86_64.zip` — the zipped native Windows app directory.
- `SHA256SUMS` — one combined file listing all three artifacts when published; each host writes its own line first.
- `release-notes.md` — the reviewed notes, or a generated draft.
- `release.json` — commit, versions, tool versions, and the local artifact hash.
- `licenses/` — the same license bundle copied into the artifact.

The script never uploads artifacts or pushes anything except the branch and tag when `release tag --push` is explicit.

### Linux layout

The tarball contains the runner, bundle, `.desktop` entry, AppStream metainfo, `LICENSE`, and `licenses/`.

`nsh package` inherits the Nix store paths of the machine that built the runner. `release build` rewrites the packaged executable to the standard `/lib64/ld-linux-x86-64.so.2` loader and removes its rpath, so the archive runs on glibc 2.39+ distributions. The Nix package re-patches the same archive for NixOS. `release verify` fails if the rewrite did not happen.

The packaged desktop entry and the Nix wrapper force `GSK_RENDERER=cairo`, the renderer used for Linux acceptance, so menu, tray, and `nix run` launches do not depend on the caller's environment. Run `$out/lib/polyglot/Polyglot` directly to override it.

### macOS layout

The zip's top level contains `Polyglot.app`, `LICENSE`, and `licenses/`. The bundle's `Contents/` holds the packaged executable, resources, and `Info.plist`. Before zipping, `release build` adds `NSMicrophoneUsageDescription` to that plist and re-signs the bundle ad hoc; the signature is not a Developer ID signature and the app is not notarized. `release verify` checks that the plist key is present and that the bundle still has a valid ad-hoc signature, and the zip preserves the bundle structure, executable bits, and symlinks.

### Windows layout

The zip contains the packaged app directory with `Polyglot.exe`, the bundle, `LICENSE`, and `licenses/`. It is a release build of the native MSVC target; no Nix, Rust, Bun, Node, or development server is needed at runtime.

## Host prerequisites

### Linux tarball

The packaged runner is dynamically linked against the host's libraries. Install these before extracting the archive; on NixOS use the Nix package instead.

- glibc 2.39 or newer.
- GTK 4.14+ and WebKitGTK 6.0.
- ALSA (`libasound`) and the PipeWire client library (`libpipewire-0.3`). Both are linked even when audio is routed through PulseAudio.
- An AppIndicator or StatusNotifierItem panel for the tray.
- A running, unlocked Secret Service for persistent API keys.
- OBS Studio for the browser-source overlay.

### macOS app

- macOS 14 or newer on Apple silicon.
- A microphone that CoreAudio can enumerate.
- An unlocked login keychain for persistent API keys.
- OBS Studio for the browser-source overlay.
- Explicit approval for the unsigned/ad-hoc app on first launch and for microphone access. Gatekeeper will not treat this build as a trusted distribution.

### Windows zip

- Windows 10 or 11 on x86_64.
- A microphone that WASAPI can enumerate.
- An available Credential Manager for persistent API keys.
- A notification-area tray.
- OBS Studio for the browser-source overlay.
- Explicit approval for the unsigned executable if SmartScreen warns.

## Acceptance record

Graphical acceptance must run on real graphical sessions, not in CI. Record all platforms in `docs/acceptance/v<version>.md` (create the file with the templates below) and attach it to the release PR. The alpha Release workflow skips these matrices; run them before a public release or any claim that a platform is accepted.

### Linux x86_64

```md
## Linux x86_64

- Artifact SHA-256:
- Architecture:
- Distribution and kernel:
- GTK / WebKitGTK:
- Desktop session (XFCE version, X11 or Wayland):
- Audio server (PipeWire or PulseAudio version):
- Secret Service provider:
- OBS Studio version:
- Operator and date:

| Area | Result | Notes |
| --- | --- | --- |
| Window and tray | | |
| Single instance | | |
| `cpal` capture | | |
| Keychain / Secret Service | | |
| Loopback overlay | | |
| OBS rendering | | |
| Sleep/resume | | |
| Packaging on a clean host | | |
| Long session | | |
```

### macOS Apple silicon

```md
## macOS Apple silicon

- Artifact SHA-256:
- Architecture (arm64):
- macOS version and build:
- Mac model and chip:
- Microphone:
- OBS Studio version:
- Operator and date:

| Area | Result | Notes |
| --- | --- | --- |
| Microphone permissions (grant, deny, re-enable) | | |
| Window and menu-bar tray | | |
| Hide to tray and lifecycle | | |
| Single instance | | |
| CoreAudio capture | | |
| Keychain | | |
| Loopback overlay | | |
| OBS rendering | | |
| Sleep/resume | | |
| Packaged app (Gatekeeper and ad-hoc signature) | | |
| Clean quit | | |
| Long session | | |
```

### Windows x86_64

```md
## Windows x86_64

- Artifact SHA-256:
- Architecture (x86_64):
- Windows version and build:
- Microphone:
- OBS Studio version:
- Operator and date:

| Area | Result | Notes |
| --- | --- | --- |
| Microphone permissions (grant, deny, re-enable) | | |
| Window and notification-area tray | | |
| Hide to tray and lifecycle | | |
| Single instance | | |
| WASAPI capture | | |
| Credential Manager | | |
| Loopback overlay | | |
| OBS rendering | | |
| Sleep/resume | | |
| Packaged app (SmartScreen and unsigned executable) | | |
| Clean quit | | |
| Long session | | |
```

The required proof for each area is in `SPECIFICATION.md` §16.5–§16.7. A synthetic-audio VM alone does not satisfy the physical-microphone requirement on any platform.

On NixOS, install the Linux artifact through the Nix package rather than extracting the tarball; the package rewrites the loader for NixOS. On a glibc distribution, extract the tarball and satisfy the GTK 4, WebKitGTK 6.0, AppIndicator, Secret Service, ALSA, and PipeWire prerequisites from the system.

## Publishing to GitHub

The **Release** workflow publishes automatically for the alpha. For a manual or public release, `gh` is optional. First copy only the three verified platform archives into one `dist/v<version>/` directory—keep each host's metadata and license directories separate—and generate the archives' combined checksums:

```sh
cd dist/v0.1.0
sha256sum \
  polyglot-0.1.0-linux-x86_64.tar.gz \
  polyglot-0.1.0-macos-arm64.zip \
  polyglot-0.1.0-windows-x86_64.zip > SHA256SUMS
cd ../..
```

Create the release from the GitHub UI or with `gh release create`:

```sh
gh release create v0.1.0 \
  dist/v0.1.0/polyglot-0.1.0-linux-x86_64.tar.gz \
  dist/v0.1.0/polyglot-0.1.0-macos-arm64.zip \
  dist/v0.1.0/polyglot-0.1.0-windows-x86_64.zip \
  dist/v0.1.0/SHA256SUMS \
  --title "Polyglot v0.1.0" \
  --notes-file dist/v0.1.0/release-notes.md
```

`SHA256SUMS` must list every attached platform archive. Use `--prerelease` for `-rc` versions. Do not attach `.nsh/` output, debug builds, or anything built from a dirty tree.

## Nix

`bun run release pin` is Linux-only. It writes `nix/release.nix` with the published version, build number, Linux tarball URL, and SRI hash. `flake.nix` exposes `packages.x86_64-linux.polyglot` from that pin:

```sh
nix build .#polyglot
nix profile install github:Christopher2K/polyglot#polyglot
```

The Nix package installs the tested Linux release artifact and adds the GTK, WebKitGTK, ALSA, PipeWire, and AppIndicator runtime dependencies. It does not rebuild from source; the tarball stays the canonical Linux artifact. macOS and Windows artifacts are not available through Nix.

To test the Nix wrapper before publishing, write the pin first (`bun run release pin`), then point it at the local archive:

```sh
POLYGLOT_ARTIFACT="$PWD/dist/v0.1.0/polyglot-0.1.0-linux-x86_64.tar.gz" \
  nix build --impure .#polyglot
```

## Rollback

- Delete the GitHub Release and mark the version as yanked in the notes; keep the tag in place.
- Publish a patch release with the fix for every affected platform. Do not reuse or move the tag.
- If the Nix pin is broken, revert the `nix/release.nix` commit and pin the previous version until the patch ships.
- If a credential could have leaked, revoke it at Soniox first, then publish the fix.

## Security rules

- Never commit Soniox keys, release keys, or acceptance credentials. Use a throwaway project key for acceptance runs.
- The release key for signed updates is generated with `nsh keygen` and kept offline; only its public key belongs in the repository.
- Do not paste provider responses, overlay tokens, or full logs into release notes or issues.
- Keep the artifacts and `SHA256SUMS` together. Acceptance records must quote the hash that was published.
- Do not add Developer ID or Authenticode identities to the alpha workflow. Those signatures belong to a later, separately reviewed release process.

## Later

- A tag-triggered release workflow; the current **Release** workflow is manually dispatched from `main`.
- Rust/NSH build caching to shorten CI after the Nix store cache is warm.
- A public-release path that gates the tag on the Linux, macOS, and Windows acceptance matrices; the current Release workflow is alpha-only.
- aarch64 Linux packaging and acceptance.
- Intel and universal macOS packaging and acceptance.
- Windows ARM packaging and acceptance.
- Developer ID signing and notarization for macOS.
- Authenticode signing for Windows.
- `nsh update-manifest` with the offline release key, once auto-updates are in scope.
- AppImage, Flatpak, or MSIX after the archive passes acceptance.
