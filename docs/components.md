# Component Library

The shared UI of iPhone, iPad, Android, and the Windows app lives in `apps/mobile/src/ui/`. It stays inside `apps/mobile` rather than `packages/*` so packages remain pure Hermes-safe TypeScript with zero React Native or Expo imports (`AGENTS.md` convention 7), while still exposing a strict, lint-enforced public API. Visual principles and colour/type rules live in [`docs/design.md`](./design.md); this doc defines the library's boundaries, ownership contract, and component selection rules.

## Ownership and Restyling

Exports from `src/ui/` own their look. Call sites (`src/screens/`, `app/`) pick a `variant`, `tone`, `weight`, or layout prop — they never restyle a UI primitive with visual overrides (`backgroundColor`, `border*`, `padding*`, `gap`, `opacity`, `fontSize`, `fontWeight`, etc.).

- **Layout belongs on the parent or call site:** positioning, flex, width/height constraints, `alignSelf`, and outer margins are fine on a primitive's `style` prop. Everything visual belongs inside `src/ui/`.
- **Missing generic concept → add a prop/variant in `src/ui/`:** when two screens repeat the same treatment (e.g. `Button flush="leading"`, `Card compact`, `Txt weight="semibold"`), promote it to the component. A look specific to one feature stays in that feature's screen component, not in `src/ui/`.
- **No raw React Native controls outside `src/ui/`:** use `Txt`, `TextField`, `SearchField`, `SwitchRow`/`SettingRow`, `Pressable`/`Button`, `Screen` pull-to-refresh, `showActionSheet`, and `showPrompt` instead of raw `Text`, `TextInput`, `Switch`, `TouchableOpacity`, `RefreshControl`, `ActionSheetIOS`, or `Alert.prompt`. Raw `Text` is permitted only for inline nested text spans where parent styling must inherit (`PageLinkText`, `SearchResults`, `MailBody`).

## Layers and Entrypoints

The library is strictly unidirectional: `src/ui/` never imports from `src/state/`, `src/data/`, `src/services/`, `src/native/`, `src/screens/`, `src/debug/`, `src/runtime/`, `src/platform/`, or `@studium-autopilot/demo`. Platform/app plumbing (`src/runtime/` for routing, launch args, connection copy; `src/platform/` for document opening, file pickers, clipboard, share sheets) stays outside `src/ui/`.

Inside `src/ui/`, layers stack strictly bottom-up:

1. **`ui/tokens`** — Pure TypeScript design tokens (`PALETTES`, `SPACE`, `TYPE`, `RADIUS`, `ICON`, `TONE_TEXT`, layout math, colour arithmetic). Never imports higher UI layers or React Native runtime modules at its barrel.
2. **`ui/text`** — Pure TypeScript German formatting (`format.ts`), hyphenation/typesetting (`typeset.ts`), text measurement, and pure `@studium-autopilot/core` word tables. Depends only on `ui/tokens`.
3. **`ui/primitives` & `ui/rows`** — Foundational atoms (`Txt`, `Icon`, `Button`, `Card`, `Tile`, `TextField`, `Segmented`, `EmptyState`, `Toast`, …) and the list-row family (`DenseRow`, `Row`, `CompactRow`, `SettingRow`, `SwitchRow`, `DateRow`/`TimeRow`, `MenuRow`, `RowGroup`).
4. **`ui/chrome`** — Page and sheet scaffolding (`Screen`, `PageHead`, `AreaHead`, `Sheet`, `SheetScreen`, `DialogHost`, `showActionSheet`, `showPrompt`, `WebChrome`).
5. **`ui/charts`** — Gauges, strips, calendars, timelines, and the week grid. Pure geometry/layout models live behind `ui/charts/pure`.

**Curated public entrypoints (enforced by ESLint):**
- Screens and routes (`.tsx`) import from `src/ui` (or `src/ui/charts`).
- Pure TypeScript modules, Node unit tests, and SwiftUI widgets (`widgets/`) import from the zero-RN entrypoints `src/ui/tokens`, `src/ui/text`, and `src/ui/charts/pure` so Node tests and widget builders never evaluate React Native views.
- Never import internal files under `src/ui/*/*` from outside `src/ui/`.

## Choosing a Component

- **Lists & rows:**
  - `DenseRow`: default for data lists (dates, exams, documents, modules, mail, study plan). Supports slim leading date/code/symbol blocks, inline state words, and `lead` emphasis for the single next item.
  - `Row`: taller 52 pt rows with optional pills and 30 pt symbol discs (search results, secondary pickers, structured sheets).
  - `SettingRow`: settings and onboarding rows with a round `SettingSymbol` disc, wrapping state value, detail text, and `toggle`/`picked`/`disabled` support.
  - `SwitchRow` / `DateRow` / `TimeRow` / `MenuRow`: form-sheet controls inside `RowGroup`.
  - `CompactRow`: tight label/value or switch pairs inside dense filter/licence lists.
- **Containers:** `RowGroup` for hairline-separated homogeneous rows (with optional caps label); `Card` for heterogeneous or custom content (`flush` for edge-to-edge children, `compact` for slim strips).
- **Selectors:** `Segmented` for 2–3 mutually exclusive view modes; `ChoiceChips` for single-choice tag picks; `ToggleChips` for multi-select filters.
- **Pages & sheets:** `Screen` for scrolling pages (`head` + optional `pinned`, `onRefresh`, `keyboard`); `SheetScreen` for routed form sheets; `Sheet` for inline modal sheets.
- **What stays in `src/screens/shared/`:** domain composites tied to store/routing or study concepts (`WeekCard`, `QuietWeek`, `EventRow`, `CompactAgendaRow`, `VpnNotice`, `CrashScreen`, `StartFailure`).

## Enforcement

All rules above are enforced as `oxlint` errors (`eslint-plugin-studium/` + `oxlint.config.mjs`, unit-tested via `pnpm test`):
- `studium/no-ui-restyle` — blocks visual style overrides on owned `src/ui/` components and `fontWeight` overrides on `Txt`.
- `studium/radius-token` — rejects raw non-zero corner radius numbers outside `ui/tokens/radius.ts`.
- `studium/icon-size` — rejects raw numeric `size` props on `<Icon>` outside miniature mockups (`GuideShot.tsx`).
- `studium/no-raw-colors` — rejects hard-coded hex and `rgb`/`hsl` literals outside `ui/tokens/{palette,obsidianPalette,colour}.ts` and legacy debug widget stand-ins (`src/debug/**`).
- `no-restricted-imports` / `no-restricted-properties` — enforces public UI entrypoints, bans raw RN controls/text outside `src/ui/`, and keeps `src/ui/` (and its `tokens/` and `text/` base layers) strictly isolated from app/platform/state code.

## Verification & Gallery

- **Component tests (`pnpm test`):** `src/ui/*/*.test.tsx` render primitives, rows, and chrome directly in Node through React 19 (`src/ui/testing/renderUi.tsx`, no jsdom or extra dependencies) to verify theme token switching, interaction guards (`disabled`/`busy`), callbacks, and accessibility roles/states/labels.
- **Isolated gallery (`/debug-ui`):** debug and screenshot builds (`EXPO_PUBLIC_SA_DEBUG=1`) include an isolated gallery route (`app/debug-ui.tsx` → `src/debug/ComponentGalleryScreen.tsx`) with live Obsidian/Cobalt switching and `?part=tokens|primitives|rows|chrome` plus `?colourSet=obsidian|app` filters for inspecting or screenshotting every layer across light/dark, iPhone/iPad, and AX1+ Dynamic Type (`--text-scale`). Every release bundle must strip it (`ComponentGallery` marker in `scripts/release-bundle.mjs check`).
