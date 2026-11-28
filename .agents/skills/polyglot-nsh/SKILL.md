---
name: Polyglot NSH
description: Create, review, or refactor Polyglot's NSH TSX components using reactive split props, native prop/style forwarding, and the Doop-mirrored light/dark controller theme.
---

# Polyglot NSH component conventions

Use this skill for work in `app/components/` and `app/styles/`. It documents the controller's current NSH implementation, not Doop HTML, NSH's built-in token theme, or the future OBS overlay appearance schema.

`DESIGN.md` and the current Doop canvas are authoritative for visual decisions; `SPECIFICATION.md` is authoritative for behavior. Load the `polyglot-design` skill before changing Doop designs or visual token values. Inspect the actual TSX files before assuming a Doop component already has an NSH implementation.

## 1. Start from the canonical examples

- `app/components/typography.tsx`: the complete semantic wrapper pattern—typed props, `split`, rest forwarding, theme-aware styles, and children.
- `app/components/icon.tsx`: wrapper-owned `src`, centralized Phosphor assets, size defaults, and caller style overrides.
- `app/components/logo.tsx`: theme-dependent assets and accessible image defaults.
- `app/components/sidebar-item.tsx`: composition and reactive interaction colors without unnecessary `split` usage.
- `app/components/sidebar.tsx`: theme switching, native control part styles, and dynamic classes.
- `app/styles/theme.tsx`: the aggregate `theme` object and `useThemeColors()` accessor.
- `app/styles/colors.ts`, `spacing.ts`, `radii.ts`, and `typography.ts`: the semantic token mirrors.

NSH is not React. Component bodies run once; signals, props, and environment accessors update fine-grained JSX bindings rather than re-rendering the component.

## 2. Build wrappers with reactive `split`

Use `split(props, keys)` only when a component consumes some props and forwards the remaining native props. Composition-only components such as `SidebarItem` do not need it.

1. Accept a single `props` parameter; do not destructure it in the function signature.
2. Extend the underlying native props with `Omit<NativeProps, ...>` for props the wrapper owns or redeclares.
3. Export a documented props type and a named component, following the existing files.
4. Split every wrapper-owned prop, including `style`, into a descriptively named object; call the other half `rest`.
5. Spread `rest` onto the native element so events, refs, accessibility props, classes, and test IDs survive.
6. Put wrapper-owned props after the spread and caller `style` last in the style array. Later JSX props and later style entries win.
7. Render `props.children` once, where the children belong.

Pattern:

```tsx
import { split, View } from "nsh";
import type { StyleProp, ViewProps, ViewStyle } from "nsh/types";
import { theme, useThemeColors } from "../styles/theme";

/** Selectable surface properties. */
export type PanelProps = Omit<ViewProps, "style"> & {
  /** Whether to show the selected treatment. */
  selected?: boolean;
  /** Native styles applied after the component defaults. */
  style?: StyleProp<ViewStyle>;
};

/** Shared themed surface. */
export const Panel = (props: PanelProps) => {
  const [panel, rest] = split(props, ["selected", "style"]);
  const colors = useThemeColors();

  return (
    <View
      {...rest}
      style={[
        {
          padding: theme.spacing.md,
          borderRadius: theme.radii[8],
          backgroundColor: panel.selected
            ? colors().accentSoft
            : colors().surface,
          borderColor: panel.selected ? colors().accent : colors().border,
        },
        panel.style,
      ]}
    >
      {props.children}
    </View>
  );
};
```

Omit internally controlled native props such as `Icon`'s `src` instead of allowing callers to bypass the component's invariant. Keep public override unions tied to token keys, as `Typography` and `Icon` do.

## 3. Preserve reactivity

`split` preserves the original reactive getters in both returned objects. Ordinary destructuring does not.

- Read changing values as `props.value` or `own.value` inside JSX bindings.
- Call `colors()`, `colorScheme()`, signals, and derived accessors inside the bindings that should update.
- Put defaults in JSX or in a closure when the input can change:

```tsx
const size = () => icon.size ?? 20;
```

- Use a closure for a cheap derived value or `computed` when it is shared or expensive. Do not use an effect to copy derived state into another signal.
- A body local such as `const size = icon.size ?? 20` is a one-time initialization. The current `Icon` and `Logo` use this form; do not copy it for a prop that must react to later changes.
- Likewise, `const palette = colors()` in a component body snapshots the active palette. Keep the accessor and call `colors()` in JSX instead.

## 4. Use the controller theme

The TypeScript objects under `app/styles/` mirror Doop's controller tokens:

- `theme.spacing.*` and `theme.radii.*` for shared geometry; numeric radius keys use bracket access, such as `theme.radii[8]`.
- `theme.typography.*` for font scales and semantic variants.
- `useThemeColors()` for reactive semantic colors: create `const colors = useThemeColors()` in the component, then use `colors().surface`, `colors().ink`, and other roles in JSX.
- `Typography` for controller text. Prefer a semantic `variant`; use `color`, `family`, `weight`, and finally `style` only for intentional overrides.
- `Icon` and its central Phosphor registry for icons. Add accessible labels to icon-only controls.

Use semantic roles rather than raw color literals or screen-local scales. Component-specific geometry can remain local, but repeated geometry should be centralized rather than copied. Keep light and dark layouts shared; change theme values, not the component tree.

`colorScheme()` returns the effective `"light"` or `"dark"` appearance. Use it for theme-dependent assets such as `Logo`. `setColorScheme("light" | "dark" | "system")` changes the override; `"system"` restores system-following behavior.

The controller's `captionBackground` and `captionText` stay constant across light and dark themes so the OBS sample retains its own contrast. Do not reinterpret these controller tokens as the future versioned Canvas/overlay theme schema.

### Native styles and classes

Style arrays merge left to right and skip falsy entries. Put base styles first, conditional semantic styles next, and caller styles last. Use `hoverStyle`, `focusVisibleStyle`, `checked:` and other native state/part styling instead of event-driven style synchronization.

Theme values interpolated into classes must also call `colors()` inside JSX, as in `Sidebar`. Inline styles normally beat classes; the important group-hover classes in `SidebarItem` deliberately override base inline colors. Do not add important modifiers routinely.

Doop markup conventions such as `var(--color-...)`, `data-doop-theme`, `className`, and `<doop-use>` do not belong in NSH TSX.

## 5. Keep the two theme systems separate

Polyglot's `app/styles/theme.tsx` is **not** NSH's built-in theme:

- `nsh.json` currently declares no custom `"theme"`; NSH `token()`, `setTheme()`, and named token classes use NSH's native token set.
- Polyglot's `colors().accent` and `colors().muted` do not have the same meaning as NSH's `accent` and `muted` tokens.
- Do not use `bg-accent`, `text-muted`, `bg-sidebar`, or `token("accent")` expecting values from `app/styles/colors.ts`. The current arbitrary-value form `bg-[${colors().accent}]` explicitly uses the Polyglot mirror.
- Rust UI using `nsh_base::theme()` also reads NSH's native theme, not the TypeScript mirror. The scaffold `Badge` in `ext/polyglot-v2-native/src/lib.rs` is an example.
- Do not mix the systems piecemeal. A migration to native `nsh.json` tokens requires a separate, deliberate change across TSX, classes, and Rust.

When adding or changing a Polyglot token, establish the value in Doop first, then mirror it in the owning `app/styles/` module. Provide every color role in both palettes and preserve the `satisfies Record<keyof typeof lightColors, string>` parity check. Never edit generated `.nsh` declarations.

## 6. Review and verify component work

- Reuse existing components and `nsh/base` behavior rather than recreating controls with bare views.
- Preserve forwarded accessibility, event, ref, and test props; check keyboard focus and selected/disabled states where applicable.
- Verify both appearances, contrast, clipping, overflow, and readable status text. Do not rely on color alone.
- Add colocated `*.test.ts` / `*.test.tsx` coverage for reusable behavior, reactive prop updates, rest forwarding, and caller style precedence.
- For theme tests, use `open(..., { colorScheme: "light" })`, `app.setColorScheme(...)`, `app.viewStyle(...)`, and `app.spanStyle(...)` as appropriate. Use a real target for screenshots.
- Run `nsh check`, relevant `nsh test` files or the full `nsh test`, and `bunx biome check .` from the repository root. Review unknown-class and runtime style warnings rather than ignoring them.
