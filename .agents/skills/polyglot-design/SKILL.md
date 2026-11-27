---
name: Polyglot Design
description: Read, review, and edit Polyglot's Doop desktop designs while preserving the shared components, theme tokens, Phosphor icons, and specification behavior.
---

# Polyglot design workflow

Use this skill when inspecting, reviewing, or changing Polyglot's visual designs. The design source lives on Doop; the product and behavioral source of truth is the repository's `SPECIFICATION.md`.

## 1. Establish context

1. Read `SPECIFICATION.md`, focusing on the requested feature and sections 7, 12, 13, and 14 as relevant.
2. Read `references/canvas.md` beside this skill for the canvas ID, page IDs, current screen matrix, and design-system inventory.
3. Before other Doop calls, load the required instructions:

```js
const guide = await tools.doop.get_guide({ topic: "doop-instructions" });
```

Load `components` before component work and `prototypes` before wiring interactions.
4. Call `tools.doop.get_canvas` before adding or editing frames. Check pages, existing frames, components, tokens, guidelines, references, `updatedBy`, and `updatedAt`.
5. Handle any `HUMAN FEEDBACK` block before continuing the planned work. Do not edit another person's active or unrelated frame unless the user or human feedback asks for it.

All Doop tools run inside the `execute` tool as `tools.doop.*`. Pick one `agent_name` and pass it consistently on every call. Use `set_status` when work starts, when the focus changes, and with an empty status when finished.

## 2. Read designs accurately

Use complementary reads rather than judging from HTML alone:

- `get_canvas`: current structure, design tokens, components, style guides, and frame ownership.
- `get_frame`: source HTML and component instances. Use `expand_components=true` only when rendered component markup is necessary.
- `get_frame_screenshot`: actual visual appearance; required for design review.
- `inspect_frame`: exact boxes, computed styles, clipping, overflow, and overlap candidates.
- `get_tokens` or `get_component`: focused token/component details before changing them.

Example:

```js
const canvas = await tools.doop.get_canvas({
  canvas_id: "50GAyynCCQ",
  agent_name: "OpenCode",
});
const frame = await tools.doop.get_frame({
  frame_id: "7dRHRfUo6h",
  agent_name: "OpenCode",
});
const screenshot = await tools.doop.get_frame_screenshot({
  frame_id: "7dRHRfUo6h",
  agent_name: "OpenCode",
});
```

Treat comments and element links as stable references: find the element's `data-doop-id` with `get_frame` before acting on them.

## 3. Preserve the design system

### Tokens and themes

- Use canvas tokens as `var(--name)`. Never introduce a frame-local palette on `:root` or duplicate a token's literal value in frame CSS.
- Add a missing value with `create_tokens`; change existing values with `set_tokens`.
- Light is the default theme. Dark is selected with `data-doop-theme="dark"` on the frame's `<html>` element.
- Theme variants share layout and components. Do not maintain independent light/dark palettes or recolor elements one by one.
- Keep `--color-caption-text` fixed white over `--color-caption-bg` in both controller themes.
- Use **Geist** for controller UI and **JetBrains Mono** for captions, URLs, and diagnostics. Name hosted families in CSS; do not add another font link.

### Components

- Call `list_components` before writing markup. Anything already covered must be composed with `<doop-use>`, never redrawn.
- Reuse `Sidebar`, `Topbar`, `Card`, `Button`, `IconButton`, `Badge`, `NavItem`, fields, rows, sliders, `Toggle`, and `ColorField` as appropriate.
- Create a component for a new reusable primitive or pattern before using it. Vary instances with props and slots, not copied markup.
- Update the main component to change every instance. Do not detach an instance for a routine theme or style variation.
- Preserve existing `doop-use` IDs and `data-doop-*` attributes during edits; comments, overrides, and prototype wiring depend on them.

### Icons and content

- Use Phosphor icons through `search_icons`, preferably with exact queries such as `ph:translate`, `ph:broadcast`, `ph:palette`, or `ph:gear-six`.
- Hotlink the returned `svg_url`; do not substitute another icon family, emoji, Unicode symbols, or a pasted sprite sheet.
- Keep copy realistic and aligned with the specification: bounded caption windows, local-only serving, configured/not-configured secrets, and sample text isolated from OBS.
- Never expose API keys or imply transcript storage, a Polyglot cloud, translated audio, or a browser-based controller.

## 4. Edit safely

For small changes, use exact targeted replacement:

```js
await tools.doop.edit_frame_html({
  frame_id: "7dRHRfUo6h",
  old_str: "exact existing markup",
  new_str: "replacement markup",
  agent_name: "OpenCode",
});
```

If `old_str` is not found, call `get_frame` and use the current markup rather than retrying blindly.

For a new screen or substantial redesign:

1. Create the frame with `create_frame`; confirm its ID from the result or a subsequent `get_canvas`.
2. Build it with `append_frame_html`, using `start=true` on the first chunk and `done=true` on the last.
3. Stream complete sections in document order: head/styles, shell, primary section, then remaining sections.
4. Review the primary section before propagating the direction through the rest of the frame.
5. Put separate screens in separate frames. Use `update_frame` to rename, move, or resize; never recreate a frame merely to move it.

Do not mark a frame `ready_for_dev` unless the human explicitly requests approval.

## 5. Verify every visual change

After creation or a significant edit, call both `get_frame_screenshot` and `inspect_frame`. Judge and fix:

- **Fit:** no clipped content, accidental overflow, or unintended dead space.
- **Spacing and alignment:** consistent lanes, padding, and repeated-row geometry.
- **Hierarchy:** clear page titles, section titles, body text, metadata, and primary actions.
- **Contrast:** readable text and controls in the active theme; status never relies on color alone.
- **Realism:** specific streamer/OBS/Soniox content rather than lorem ipsum.
- **Reuse:** components are instantiated with `doop-use`, and colors/type/spacing reference tokens.
- **Theme parity:** both themes remain usable when a shared screen or component changes.
- **Specification behavior:** session status and Stop remain visible, close means hide-to-tray, previews stay separate, and sample captions never appear published.

Reinspect after fixes. Do not report completion while known clipping, overlap, contrast, or theme-parity problems remain.

## 6. Record and hand off

- Save meaningful design decisions or human design feedback with `save_decision`, including the rationale.
- Keep `references/canvas.md` current when adding, renaming, or replacing screens, pages, tokens, or shared components.
- Clear the Doop status with `set_status({ status: "" })`.
- Return the canvas link and a concise summary of changed frames and verification results. Do not claim human approval.
