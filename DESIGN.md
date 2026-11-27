# Polyglot design rules

This document records durable design conventions only. Doop is the source of truth for frames, components, tokens, themes, typography, spacing, colors, and other visual values. Do not duplicate those values here or in another repository design file.

`SPECIFICATION.md` remains the source of truth for product behavior.

## Canonical reference

- [Polyglot Doop canvas](https://doop.coollab.dev/c/50GAyynCCQ)

Read the current canvas before designing or implementing a screen. If this document and Doop differ, follow Doop for visual decisions and the specification for behavior.

## Icons

- Use **Phosphor icons** exclusively for UI iconography.
- Fetch icons through Doop's icon search, preferably with exact `ph:` identifiers.
- Use the returned hosted SVG asset rather than embedding an icon font or sprite sheet.
- Keep icon style and weight consistent within each surface.
- Do not substitute another icon family, emoji, or Unicode symbols for icons.
- Every icon-only control needs an accessible label.

## Themes and visual values

- Support both light and dark themes for every primary screen.
- Use the shared semantic tokens defined in Doop; never create screen-specific palettes or hard-code token values in frame CSS.
- Theme variants must share the same layout and components. Change the active theme, not individual element colors.
- Use the typography, spacing, radius, and sizing roles already established in Doop. Do not introduce parallel scales.
- Preserve caption contrast independently of the controller theme.

## Components and layout

- Reuse Doop components through their component instances rather than redrawing them.
- Extend components through their defined props and slots. Create a shared Doop component when a genuinely reusable pattern is missing.
- Do not detach or copy a component for a routine color, theme, or content variation.
- Keep the classic desktop shell: lateral feature navigation on the left and a top navigation bar with the close control on the right.
- Closing the window represents hide-to-tray, not quitting the application.
- Keep session status and the Start/Stop control available when switching primary sections during an active session.
- Group controls by the user's task rather than by implementation architecture.

## Product-specific UI rules

- Keep original transcription and translated captions visibly distinct.
- Present captions as a bounded current window, not an accumulating transcript.
- Show session states with text as well as visual treatment; never rely on color alone.
- Keep microphone, language, model, and credential controls visibly locked while a session is active.
- Appearance editing remains available while live and must not imply that translation needs to restart.
- Mark sample appearance content clearly as a preview. Never present it as published OBS output.
- Represent credentials only as configured or not configured. Never display permanent Soniox key values.
- Do not introduce UI implying transcript history, audio recording, analytics, a Polyglot account, or a Polyglot cloud service.
- Communicate that audio goes directly to Soniox and that the overlay server is local.
- Keep diagnostics in the desktop controller, not in the stream overlay.

## Content and accessibility

- Use concise, streamer-friendly language and realistic OBS/Soniox examples.
- Avoid lorem ipsum, unexplained provider terminology, and technical implementation details in primary actions.
- Preserve readable labels, keyboard focus states, and sufficient contrast in both themes.
- Validate long translations, multiline captions, CJK, RTL, and emoji when changing caption layout or typography.

## Review and maintenance

- Review visual changes in Doop using both screenshots and structural inspection.
- Check clipping, overflow, alignment, hierarchy, contrast, component reuse, and theme parity before considering work complete.
- Record meaningful design decisions in Doop rather than turning this file into a changelog.
- Update this document only when a durable convention changes. Keep current frames, tokens, components, and visual values in Doop.
