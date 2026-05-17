# Helix Mode Integration Plan

## Goal

Add a SilverBullet editor mode backed by [`codemirror-helix`](https://www.npmjs.com/package/codemirror-helix), including Helix-style modal editing and the package's built-in status/command panels, shortcut hints, autocomplete, and command help UI.

## Current Vim Integration Reference

The existing Vim implementation is intentionally small and should be used as the template:

- `client/vim_loader.ts` lazy-loads `@replit/codemirror-vim`.
- `client/codemirror/editor_state.ts` conditionally enables Vim through a CodeMirror `Compartment`.
- `client/types/ui.ts` stores `uiOptions.vimMode`.
- `plugs/editor/vim.ts` implements toggle/config commands.
- `plugs/editor/editor.ts` restores `vimMode` from `clientStore` on `editor:init`.
- `client/plugos/syscalls/editor.ts` contains Vim-specific config and ex-command syscalls.
- `disableInVim` prevents SilverBullet shortcuts from conflicting with modal-editor keys.

## Implementation Steps

1. Add the dependency

Add `codemirror-helix` to `package.json` and update the lockfile.

2. Add a lazy loader

Create `client/helix_loader.ts` equivalent to `client/vim_loader.ts`:

```ts
let helixModule: typeof import("codemirror-helix") | null = null;

export async function loadHelix() {
  if (!helixModule) {
    helixModule = await import("codemirror-helix");
  }
  return helixModule;
}

export function getHelixModule() {
  return helixModule;
}
```

3. Add UI state

Add `helixMode: boolean` to `AppViewState.uiOptions` in `client/types/ui.ts`, with a default of `false`.

4. Add a toggle command

Create `plugs/editor/helix.ts` with `toggleHelixMode()`.

The toggle should make Vim and Helix mutually exclusive:

- enabling Helix sets `helixMode = true` and `vimMode = false`
- disabling Helix sets `helixMode = false`
- persist both relevant values in `clientStore`
- update both UI options before reloading/rebuilding the editor

5. Register the command

Add `Editor: Toggle Helix Mode` to `plugs/editor/editor.plug.yaml`.

6. Restore state on init

Update `plugs/editor/editor.ts` so `setEditorMode()` restores `helixMode` from `clientStore`.

If both `vimMode` and `helixMode` are present, prefer the last explicitly toggled mode if that is tracked. Otherwise, prefer Helix only when `helixMode` is true and set Vim false to keep modes mutually exclusive.

7. Generalize modal-mode checks

In `client/codemirror/editor_state.ts`, add a small local boolean such as:

```ts
const modalMode = vimMode || helixMode;
```

Use it where `disableInVim` currently gates SilverBullet command keybindings. This preserves existing plug manifest compatibility while making `disableInVim` mean "do not register this shortcut in modal editing modes" internally.

Do not rename the public manifest field in the first pass.

8. Enable Helix in editor state

Add a Helix compartment or reuse/rename the Vim compartment only if no simultaneous mode is possible. A separate `helixCompartment` is clearer.

When `helixMode` is enabled, lazy-load `codemirror-helix` and reconfigure the compartment with:

```ts
helix({ drawSelection: false })
```

SilverBullet already includes CodeMirror `drawSelection()`, so disabling Helix's duplicate selection extension should avoid redundant selection rendering.

Also include:

```ts
EditorState.allowMultipleSelections.of(true)
```

9. Preserve Helix panels and shortcut/help UI

Use the full `helix()` extension. Do not extract only its keymap.

The full extension provides:

- status panel
- command panel
- `:` command input
- search/global-search input
- command autocomplete
- command help text
- minor-mode status indicators

10. Prevent SilverBullet global shortcut interference

Update the global keydown guard in `client/editor_ui.tsx`.

It currently avoids handling keys inside `.cm-vim-panel`. Add Helix-owned UI classes, at minimum:

```ts
target.closest(".cm-hx-command-panel")
target.closest(".cm-hx-command-input")
```

This is important so SilverBullet global shortcuts do not steal keys while the Helix command/search panel is focused.

11. Wire Helix context facets

Add useful `codemirror-helix` facets when enabling Helix:

- `pathRegister.of(pageName)` so `%` has the current page path.
- `externalCommands.of(...)` for project-level commands.
- `commands.of(...)` for SilverBullet-specific `:` commands.

Initial useful external commands:

- `file_picker`: open SilverBullet page picker.
- `buffer_picker`: likely open page picker or command palette until SilverBullet has buffer semantics.
- `global_search`: bridge to an existing SilverBullet search/navigation path if available, otherwise return a Helix command-panel error message.
- `:buffer-next` / `:buffer-previous`: optionally map to navigation history or no-op with a message.

Initial useful typable commands:

- `write`, alias `w`: save current page.
- `reload`: reload editor or system, if desired.
- `command-palette`: open SilverBullet command palette.

Keep this first set small.

12. Add optional config later

`codemirror-helix` supports:

- `theme`
- `editor.cursor-shape.insert`
- `editor.default-yank-register`

Do not build a large config surface initially. Add `helix` config only after the core mode is working.

13. Consider markdown-specific behavior

Vim currently overrides `o` and `O` to use SilverBullet's smart markdown continuation behavior.

Helix's default `o` / `O` comes from `codemirror-helix`. If it does not continue markdown lists/tasks as desired, investigate whether the package exposes a clean extension point. Do not fork or patch the package in the first pass unless this is a blocker.

## Verification Checklist

- `npm install` updates dependencies cleanly.
- Type checking/build passes.
- SilverBullet launches with Helix mode disabled by default.
- `Editor: Toggle Helix Mode` enables Helix.
- Enabling Helix disables Vim mode.
- Enabling Vim disables Helix mode, if Vim toggle is updated as part of the same change.
- Normal/insert/select mode behavior works for basic editing.
- `:` opens the Helix command panel.
- Command autocomplete and help text render visibly.
- `/` opens Helix search UI.
- Space/minor-mode status hints render.
- SilverBullet global shortcuts do not interfere while Helix panel inputs are focused.
- Page save still works.
- Page picker/command palette interactions still return focus correctly.
- Vim mode still works after Helix changes.

## Estimated Effort

MVP with panels/tooltips preserved: about 1 day.

Polished integration with external commands, config, and markdown-specific `o` / `O` behavior: 1-2 days.

## Main Risks

- SilverBullet shortcuts may conflict with Helix unless modal-mode keybinding suppression is applied consistently.
- Helix's built-in panels may need minor CSS adjustments inside SilverBullet's editor layout.
- Smart markdown continuation for `o` / `O` may require upstream support or a small package-level extension point.
- Public naming remains `disableInVim`; using it for Helix internally is pragmatic but semantically imperfect.
