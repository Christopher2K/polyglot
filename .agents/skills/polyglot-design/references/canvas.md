# Polyglot Doop canvas

Last verified: 2026-11-28

## Location

- Canvas: **Polyglot — Desktop App**
- URL: https://doop.coollab.dev/c/50GAyynCCQ
- Canvas ID: `50GAyynCCQ`
- Desktop page: **Desktop controller** — `50GAyynCCQ:page1`
- Component page: **Components** — `page-mwzk79rm`
- Brand page: **Brand** — `--61yBlgdJ`

Spacing uses the named scale `--spacing-xxs` (4 px), `--spacing-xs` (8 px), `--spacing-sm` (12 px), `--spacing-md` (16 px), `--spacing-lg` (20 px), `--spacing-xl` (24 px), `--spacing-xxl` (32 px), `--spacing-xxxl` (40 px), and `--spacing-xxxxl` (48 px). The TypeScript mirror supports dot access such as `theme.spacing.md`.

Design artifacts are hosted on Doop, not stored as frame HTML in this repository. `SPECIFICATION.md` remains the behavioral source of truth.

## Current screen matrix

All controller frames are 1440 × 960.

| Screen | Dark frame ID | Light frame ID |
| --- | --- | --- |
| Live | `AVDtojjvJe` | `FK-OijOOVR` |
| Appearance | `OKV025iAsb` | `m7zQ5OWYMG` |
| Settings | `RNZm2AmUkl` | `gdvVteRwAb` |
| Settings — Add project key | — | `2uLR2qzvgu` |
| Settings — Add organization key | `f5-ArlAWpJ` | — |

The desktop shell has a fixed left navigation rail and a top bar containing global session status, Stop translation, and close-to-tray on the far right. Live status and Stop remain available on every primary section.

The **Brand** page holds the production app icons at 1024 × 1024:

| Asset | Frame ID | Repo file |
| --- | --- | --- |
| App icon — Light | `TE6O2zRfyp` | `app/assets/brand-logo.png` |
| App icon — Dark | `6SstArn7Xq` | `app/assets/brand-logo-dark.png` |

The icon keeps the 文 + A mark as vector paths on `--color-accent-soft`, with `--color-accent` for the mark and transparent corners outside a 224 px radius. Do not recreate the mark from text or a raster export; the frames contain the final paths.

Other frames may belong to the user or other agents. Check ownership and recency with `get_canvas`; do not modify unrelated frames without a request.

## Shared components

- Actions: `Button`, `IconButton`, `Toggle`
- Status and navigation: `Badge`, `NavItem`, `Sidebar`, `Topbar`
- Composition: `Card`, `SettingRow`, `CredentialDialog`
- Controls: `SelectField`, `TextField`, `SliderField`, `ColorField`

Compose these with `<doop-use>`. The sidebar navigation uses `NavItem` instances for Live, Appearance, and Settings.

## Theme and visual language

- Direction: restrained late-night broadcast control room.
- Accent: signal vermilion, used for primary actions and active navigation.
- Controller font: `Geist`.
- Caption/URL/diagnostic font: `JetBrains Mono`.
- Icon family: Phosphor (`ph:*`), fetched with `search_icons`.

Key color roles include:

- App surfaces: `--color-ground`, `--color-sidebar`, `--color-surface`, `--color-surface-subtle`, `--color-surface-hover`
- Borders: `--color-border`, `--color-border-strong`
- Text: `--color-ink`, `--color-muted`, `--color-faint`
- Accent: `--color-accent`, `--color-accent-hover`, `--color-accent-soft`, `--color-on-accent`
- State: `--color-live`, `--color-live-soft`, `--color-warning`, `--color-warning-soft`, `--color-danger`
- Overlay: `--color-scrim` dims the controller behind a modal
- OBS sample: `--color-caption-bg`, `--color-caption-bg-base`, `--color-caption-text`

Light is the default token theme; dark is named `dark`. The OBS caption sample keeps white caption text over its translucent dark background regardless of the controller theme. Appearance color fields display token names, and `--color-caption-bg-base` represents the base background before the separate opacity setting.

## Screen responsibilities

### Live

Microphone selector and level meter, locked source/target selectors while live, separate original and translated previews, Clear captions, stable tokenized OBS URL, Copy OBS URL, Open overlay, connection state, and a short Browser Source guide.

### Appearance

Sample-only shared-Canvas preview; local font import; caption/finalized typography; text/background colors and opacity; alignment and placement; width, offsets, padding, and radius; finalized segment count; line height; idle delay; fade duration; text shadow; and reset to defaults. Appearance edits remain available during translation.

### Settings

Project and organization credential configured states without secret read-back, the centered add/replace credential modal with masked entry and keychain or session-only messaging, inline removal confirmation, Soniox balance and refresh metadata, loopback server address/port and health, caption cleanup behavior, and local privacy guarantees.
