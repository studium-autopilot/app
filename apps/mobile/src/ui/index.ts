/**
 * Public entrypoint for the Studium Autopilot component library.
 * Screens and routes import tokens, text helpers, primitives, rows, chrome, dialogs, and charts from here
 * (or pure TS sub-entrypoints `./tokens`, `./text`, `./charts/pure` for Node tests and widgets), never internal sub-files.
 */
export * from "./tokens";
export * from "./text";
export * from "./charts";

// Theme, font, and layout hooks
export { useAppFonts } from "./tokens/fonts";
export { useHeldHeight } from "./tokens/useHeldHeight";
export { PaneWidthProvider, useLayout } from "./tokens/useLayout";
export { useReduceMotion } from "./tokens/useReduceMotion";
export { useScreenRest } from "./tokens/useScreenRest";
export { ColourSetProvider, useTheme } from "./tokens/useTheme";
export { useLineRoom } from "./text/useLineRoom";

// Primitives
export { ActionTile, type ActionTileProps } from "./primitives/ActionTile";
export { Button, type ButtonProps, type ButtonVariant } from "./primitives/Button";
export { Card, type CardProps } from "./primitives/Card";
export { ChoiceChips } from "./primitives/ChoiceChips";
export { Columns } from "./primitives/Columns";
export { CopyButton, CopyProvider, type CopyHandler } from "./primitives/CopyButton";
export { DateBlock } from "./primitives/DateBlock";
export { EmptyState } from "./primitives/EmptyState";
export { FitRows } from "./primitives/FitRows";
export { Footnote } from "./primitives/Footnote";
export { Icon, type IconProps } from "./primitives/Icon";
export { IconButton, type IconButtonProps } from "./primitives/IconButton";
export { LinkCard, type LinkCardProps } from "./primitives/LinkCard";
export { LockCard, type LoginLock } from "./primitives/LockCard";
export { Swatch } from "./primitives/ModuleTag";
export { NEWS_DOT, NewsDot } from "./primitives/NewsBadge";
export { NoticeLine } from "./primitives/NoticeLine";
export { Pager } from "./primitives/Pager";
export { Pill } from "./primitives/Pill";
export { SafariEnd } from "./primitives/SafariEnd";
export { SearchField } from "./primitives/SearchField";
export { Segmented } from "./primitives/Segmented";
export { SelectionRing } from "./primitives/SelectionRing";
export { StatusMark, type StatusMarkProps } from "./primitives/StatusMark";
export { StepButton } from "./primitives/StepButton";
export { RichText } from "./richText/RichText";
export { dateColumn } from "./primitives/dateColumn";
export { Txt, textLine, textScale, type TextVariant, type TextWeight, type TxtProps } from "./primitives/Text";
export { BareField, TextField, type FieldRef, type TextFieldProps } from "./primitives/TextField";
export { TileGrid, tileColumns } from "./primitives/TileGrid";
export { ToastProvider, useToast } from "./primitives/Toast";
export { ToggleChips } from "./primitives/ToggleChips";
export { UnofficialMark } from "./primitives/UnofficialMark";
export { waitingSymbol } from "./primitives/waitingSymbol";
export { passwordAutoComplete } from "./primitives/webField";

// Rows
export { CompactRow } from "./rows/CompactRow";
export { DateRow, TimeRow } from "./rows/DateTimeRow";
export {
  BLOCK,
  DenseRow,
  leadStacks,
  leadTextStart,
  type DenseRowEnd,
  type DenseRowProps,
  type RowState,
} from "./rows/DenseRow";
export { MenuButton } from "./rows/MenuButton";
export { MenuRow } from "./rows/MenuRow";
export { Row, SYMBOL_DISC, type RowEnd, type RowProps } from "./rows/Row";
export { RowGroup } from "./rows/RowGroup";
export {
  SETTING_SYMBOL,
  SettingRow,
  SettingSymbol,
  useMenuSymbol,
  useSettingColour,
  type SettingRowProps,
  type SettingTone,
} from "./rows/SettingRow";
export { SwipeRow, type SwipeAction } from "./rows/SwipeRow";
export { SwitchRow } from "./rows/SwitchRow";

// Chrome, sheets, and dialogs
export { showActionSheet } from "./chrome/actionSheet";
export { AreaHead } from "./chrome/AreaHead";
export { DialogHost } from "./chrome/DialogHost";
export { PageHead, type PageAction, type PageHeadProps } from "./chrome/PageHead";
export { showPrompt } from "./chrome/prompt";
export type { PullOutcome } from "./chrome/pullPhase";
export { Screen, Section, type ScreenProps } from "./chrome/Screen";
export { Sheet } from "./chrome/Sheet";
export { SheetBar } from "./chrome/SheetBar";
export { PageTopProvider } from "./chrome/pageTop";
export { SheetCoverProvider, useSheetCount } from "./chrome/sheetCover";
export { SheetFloatProvider } from "./chrome/sheetFloat";
export { SheetScreen, type SheetScreenProps } from "./chrome/SheetScreen";
export { Poster } from "./chrome/Poster";
export { usePosterUp, useShowsPoster } from "./chrome/posterUp";
export { StatusBand } from "./chrome/StatusBand";
export { useDialogFocus } from "./chrome/useDialogFocus";
export { useEscape } from "./chrome/useEscape";
export { useOpenedOver } from "./chrome/useOpenedOver";
export { WayBackProvider } from "./chrome/wayBack";
export { focusedField } from "./chrome/useKeyboardRoom";
export { CENTRED_SCROLL, WebChrome } from "./chrome/WebChrome";
