# Releasing Polyglot

Polyglot releases are a GitHub Release tarball built with `nsh package` and the same tarball pinned as a Nix package. Linux x86_64 is the only release target until the MVP acceptance matrix passes on both architectures; macOS and Windows stay deferred.

Everything below runs from the repository root inside `devenv shell`.

## Platform targets

Linux is the only release target; macOS is a development host only and Windows is not supported.

Windows is deferred and unverified; do not claim support for it.

A macOS package would first need `NSMicrophoneUsageDescription` in the bundled `Info.plist`. macOS TCC terminates an app that opens the microphone without that key, and `nsh package --target macos` does not write it: the `Contents/Info.plist` it produces has no usage description. Supplying one is a prerequisite for any future macOS package, after which macOS would still need its own acceptance program, as [`SPECIFICATION.md`](../SPECIFICATION.md#6-proposed-release-scope) §6 records.

## Versioning

- `nsh.json` is the single source of truth for the app version (`version`), build number (`build`), and bundle id (`id`).
- `Cargo.toml`'s package version mirrors `nsh.json`; `bun run release check` fails when they drift.
- Versions are [semver](https://semver.org). Tags are `v<version>` (for example `v0.1.0`).
- `build` is a positive integer that increases on every release. Use `--build` when rebuilding the same version.
- Stay on `0.y.z` until the Linux acceptance matrix passes. Treat `1.0.0` as the public-beta line.
- Never move or reuse a tag. A broken release gets a new patch version.
- Pre-releases use `v0.2.0-rc.1`; GitHub marks them as pre-releases and they are not the Nix pin.

## One-time setup

Before the first public release:

- The production bundle id is `dev.christopher2k.polyglot`. It replaced the `com.example.polyglot` placeholder, so changing it later would move app data.
- The 1024×1024 light and dark icons are in `app/assets/brand-logo.png` and `app/assets/brand-logo-dark.png`, from the Doop **Brand** page.
- [ ] Provide a reproducible Linux acceptance host or VM: NixOS, XFCE, PipeWire, Secret Service, an AppIndicator panel, and OBS Studio.
- [ ] Decide where the release signing key for auto-updates will live. The key is not needed for the tarball release and must stay offline.

`release build` warns, and `release pin` and `release tag` refuse to publish, if the bundle id is ever set back to a placeholder.

## Release checklist

Copy this into the release pull request or the GitHub Release draft. For the current alpha, the automated **Release** workflow skips the acceptance item; the remaining items still apply.

- [ ] CI is green on the release commit, `main` is clean, and `bun run release check` passes locally.
- [ ] Version and build number are bumped, synced to `Cargo.toml`, and committed.
- [ ] Release notes are written and reviewed.
- [ ] The artifact is built from the release commit and its SHA-256 is recorded.
- [ ] The Linux acceptance matrix was run against that exact SHA-256 and recorded below.
- [ ] The Nix pin is committed.
- [ ] The `v<version>` tag is pushed.
- [ ] The GitHub Release is published with the tarball and `SHA256SUMS`.
- [ ] `nix build .#polyglot` succeeds from the published pin.

## Commands

```sh
devenv shell

# 1. Bump nsh.json, Cargo.toml, and Cargo.lock, then review and commit.
bun run release bump patch
git add nsh.json ext/polyglot-native/Cargo.toml ext/polyglot-native/Cargo.lock
git commit -m "chore(release): v0.1.0"

# 2. Write and commit notes, then run every gate and build the tarball.
$EDITOR notes/v0.1.0.md
git add notes/v0.1.0.md
git commit -m "docs: add v0.1.0 release notes"
bun run release build --notes notes/v0.1.0.md
bun run release verify

# 3. Run the acceptance matrix using dist/v0.1.0/... and record the result.

# 4. Pin the artifact for NixOS and commit the pin.
bun run release pin
git add nix/release.nix
git commit -m "chore(release): pin v0.1.0 for Nix"

# 5. Tag the release commit and push it.
bun run release tag --push

# 6. Create the GitHub Release, upload the files listed by `release verify`,
#    paste the notes, then confirm the Nix package builds.
nix build .#polyglot
```

`release bump` accepts `major`, `minor`, `patch`, or an explicit version such as `0.1.0`. It increments `build` unless `--build` is given.

`release build` refuses a dirty tree or an already-tagged version. Use `--allow-dirty` only for local trial builds that will never be published.

`release verify` checks the archive layout, the checksums, and the recorded metadata. It does not replace the acceptance matrix.

`release tag` creates an annotated tag and, with `--push`, pushes both the branch and the tag. Without `--push` it prints the command to run.

## Automated alpha release

For the current alpha, the **Release** workflow (`.github/workflows/release.yml`) does the whole release from `main`:

- builds and verifies the archive from the `nsh.json` version
- uses `notes/v<version>.md` if it is committed, otherwise generates notes from git history
- writes and commits `nix/release.nix`
- creates and pushes `v<version>`
- publishes the GitHub Release with the tarball and `SHA256SUMS`
- builds the published Nix package

Run it from **Actions → Release → Run workflow** on `main`. Bump and commit the version first if this is a new release. The workflow deliberately skips the Linux acceptance matrix while Polyglot is an alpha with a single user; the manual checklist above remains the process for a public release.

The tag points to the generated pin commit. The archive was built from its parent, which differs only by `nix/release.nix`. If the workflow fails after pushing the tag but before publishing the release, delete the pushed tag and release before rerunning; the workflow refuses to overwrite either.

## CI

`.github/workflows/ci.yml` runs on pull requests, pushes to `main`, `v*` tags, and manual dispatch. It runs the release gates twice: on `ubuntu-24.04`, and on `macos-15` (Apple silicon) to cover the development host. The Linux job restores the Nix store cache; both install Nix, run `bun install --frozen-lockfile`, then run `bun run release check` inside `nix develop`. macOS runs the same gates because that command refuses the Linux packaging steps instead of building them.

CI uses the flake devShell, so keep its packages in sync with `devenv.nix`. It verifies the code and Nix formatting. The separate **Release** workflow builds, pins, tags, publishes, and verifies the published Nix package; neither workflow runs the acceptance matrix.

## What `build` produces

`dist/v<version>/` contains:

- `polyglot-<version>-<target>-<arch>.tar.gz` — the `nsh package` archive with bundled licenses added (`linux-x86_64` on the release runner).
- `SHA256SUMS` — the checksum to publish and to quote in acceptance records.
- `release-notes.md` — the reviewed notes, or a generated draft.
- `release.json` — commit, versions, tool versions, and artifact hash.
- `licenses/` — the same license bundle copied into the archive.

The script never uploads or pushes anything except the tag when `--push` is explicit.

`nsh package` inherits the Nix store paths of the machine that built the runner. `release build` rewrites the packaged executable to the standard `/lib64/ld-linux-x86-64.so.2` loader and removes its rpath, so the archive runs on glibc 2.39+ distributions. The Nix package re-patches the same archive for NixOS. `release verify` fails if the rewrite did not happen.

The packaged desktop entry and the Nix wrapper force `GSK_RENDERER=cairo`, the renderer used for Linux acceptance, so menu, tray, and `nix run` launches do not depend on the caller's environment. Run `$out/lib/polyglot/Polyglot` directly to override it.

## Host prerequisites for the tarball

The packaged runner is dynamically linked against the host's libraries. Install these before extracting the archive; on NixOS use the Nix package instead.

- glibc 2.39 or newer.
- GTK 4.14+ and WebKitGTK 6.0.
- ALSA (`libasound`) and the PipeWire client library (`libpipewire-0.3`). Both are linked even when audio is routed through PulseAudio.
- An AppIndicator or StatusNotifierItem panel for the tray.
- A running, unlocked Secret Service for persistent API keys.
- OBS Studio for the browser-source overlay.

## Acceptance record

Linux acceptance must run on a real graphical session, not in CI. Record it in `docs/acceptance/v<version>.md` (create the file with the template below) and attach it to the release PR.

```md
# Polyglot v0.1.0 acceptance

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

The required proof for each area is in `SPECIFICATION.md` §16.5. A synthetic-audio VM alone does not satisfy the physical-microphone requirement.

On NixOS, install the artifact through the Nix package rather than extracting the tarball; the package rewrites the loader for NixOS. On a glibc distribution, extract the tarball and satisfy the GTK 4, WebKitGTK 6.0, AppIndicator, Secret Service, ALSA, and PipeWire prerequisites from the system.

## Publishing to GitHub

The **Release** workflow publishes automatically for the alpha. For a manual or public release, `gh` is optional. Create the release from the GitHub UI or with `gh release create`:

```sh
gh release create v0.1.0 \
  dist/v0.1.0/polyglot-0.1.0-linux-x86_64.tar.gz \
  dist/v0.1.0/SHA256SUMS \
  --title "Polyglot v0.1.0" \
  --notes-file dist/v0.1.0/release-notes.md
```

Use `--prerelease` for `-rc` versions. Do not attach `.nsh/` output, debug builds, or anything built from a dirty tree.

## Nix

`bun run release pin` writes `nix/release.nix` with the published version, build number, GitHub URL, and SRI hash. `flake.nix` exposes `packages.x86_64-linux.polyglot` from that pin:

```sh
nix build .#polyglot
nix profile install github:Christopher2K/polyglot#polyglot
```

The Nix package installs the tested release artifact and adds the GTK, WebKitGTK, ALSA, PipeWire, and AppIndicator runtime dependencies. It does not rebuild from source; the tarball stays the canonical artifact.

To test the Nix wrapper before publishing, write the pin first (`bun run release pin`), then point it at the local archive:

```sh
POLYGLOT_ARTIFACT="$PWD/dist/v0.1.0/polyglot-0.1.0-linux-x86_64.tar.gz" \
  nix build --impure .#polyglot
```

## Rollback

- Delete the GitHub Release and mark the version as yanked in the notes; keep the tag in place.
- Publish a patch release with the fix. Do not reuse or move the tag.
- If the Nix pin is broken, revert the `nix/release.nix` commit and pin the previous version until the patch ships.
- If a credential could have leaked, revoke it at Soniox first, then publish the fix.

## Security rules

- Never commit Soniox keys, release keys, or acceptance credentials. Use a throwaway project key for acceptance runs.
- The release key for signed updates is generated with `nsh keygen` and kept offline; only its public key belongs in the repository.
- Do not paste provider responses, overlay tokens, or full logs into release notes or issues.
- Keep the artifact and `SHA256SUMS` together. Acceptance records must quote the hash that was published.

## Later

- A tag-triggered release workflow; the current **Release** workflow is manually dispatched from `main`.
- Rust/NSH build caching to shorten CI after the Nix store cache is warm.
- A public-release path that gates the tag on the Linux acceptance matrix; the current Release workflow is alpha-only.
- aarch64 Linux packaging and acceptance.
- `nsh update-manifest` with the offline release key, once auto-updates are in scope.
- AppImage or Flatpak after the archive passes acceptance.
- macOS signing and notarization after a separate platform acceptance program.
