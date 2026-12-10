import type { IsoDate } from "@studium-autopilot/core";
import type { ReactNode } from "react";
import { Linking } from "react-native";
import type { FileRow } from "../../state/documents";
import { showActionSheet } from "../../ui/actionSheet";
import { joinParts, pageRanges } from "../../ui/format";
import type { Tone } from "../../ui/labels";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Text";
import { useTheme } from "../../ui/useTheme";
import { DiffText } from "./DiffText";
import { DenseRow } from "../../ui/DenseRow";
import { fileDetails, fileMeta, fileNote, fileSymbol } from "./folderText";

/** "Folien Kapitel III": ILIAS's title; the type stands in the meta line ("PDF"), so "Reading List.pdf" drops its extension. */
export function plainFileTitle(file: Pick<FileRow, "title" | "extension">): string {
  const ext = file.extension ? `.${file.extension.toLowerCase()}` : "";
  return ext && file.title.toLowerCase().endsWith(ext) ? file.title.slice(0, -ext.length) : file.title;
}

/** "B180 Folien Kapitel III": the module code in front, as the file is named on disk; for places that mix modules. */
export function fileTitle(file: FileRow): string {
  const title = plainFileTitle(file);
  return file.moduleCode && !title.startsWith(file.moduleCode) ? `${file.moduleCode} ${title}` : title;
}

export function filePills(file: FileRow): { label: string; tone: Tone }[] {
  if (file.removedInIlias) return [{ label: "nicht mehr in ILIAS", tone: "neutral" }];
  if (file.newVersion) {
    const pages = file.newVersion.changedPages;
    return [{ label: joinParts("neue Fassung", pages.length > 0 && pageRanges(pages)), tone: "info" }];
  }
  if (file.state === "new") return [{ label: "neu", tone: "info" }];
  if (file.state === "downloading") return [{ label: "lädt …", tone: "neutral" }];
  return [];
}

export interface FileRowViewProps {
  file: FileRow;
  today: IsoDate;
  selecting: boolean;
  selected: boolean;
  onOpen: (file: FileRow) => void;
  onToggle: (file: FileRow) => void;
  onShare: (file: FileRow) => void;
  onSeen: (file: FileRow) => void;
  /** In search results: the module ("S100 Mathe"), the pages found ("S. 12, 15") and the snippet. */
  found?: { module: string | null; pages: string | null; snippet: ReactNode };
  /** 17 pt titles on an iPad (`DenseRow roomy`); the module page sets its documents at the rows' 15 pt, under its dates. */
  roomy?: boolean;
  /** False under a head that says the rows are new ("Neu und geändert"): a new file's row then leaves out its "neu". */
  tagNew?: boolean;
}

/**
 * A document: its title in the regular weight, without the module code (the page, the group or the meta line names the module), "neu" / "neue Fassung ·
 * S. 5–7" as coloured words before its date (and its type when it isn't a PDF); long press for its type, pages and size, Teilen,
 * Als gelesen, In ILIAS.
 */
export function FileRowView({ file, today, selecting, selected, onOpen, onToggle, onShare, onSeen, found, roomy = true, tagNew = true }: FileRowViewProps) {
  const { colors } = useTheme();
  const meta = joinParts(found?.module ?? null, fileMeta(file, today, found?.pages ?? null));
  const iliasUrl = file.iliasUrl;
  const choices: { label: string; run: () => void }[] = [
    { label: "Teilen", run: () => onShare(file) },
    { label: "Als gelesen markieren", run: () => onSeen(file) },
    ...(iliasUrl ? [{ label: "In ILIAS öffnen", run: () => void Linking.openURL(iliasUrl) }] : []),
  ];
  const longPress = () =>
    showActionSheet(
      // What the row leaves out, here: "PDF · 4 Seiten · 3 KB".
      { options: [...choices.map((choice) => choice.label), "Abbrechen"], cancelButtonIndex: choices.length, title: fileTitle(file), message: fileDetails(file) },
      (index) => choices[index]?.run(),
    );
  return (
    <DenseRow
      roomy={roomy}
      leading={<Icon name={fileSymbol(file.extension)} size={16} color={colors.muted} />}
      title={plainFileTitle(file)}
      states={[...filePills(file).filter((pill) => tagNew || pill.label !== "neu"), ...(file.change?.kind === "description" ? [{ label: "Text geändert", tone: "info" as const }] : [])]}
      meta={meta}
      below={found ? found.snippet : <FileNote file={file} />}
      inline={!found}
      // A file's name in the regular weight beside the folders' semibold; a search's hit keeps the weight of what was found.
      lightTitle={!found}
      // A file opens (QuickLook): the chevron says so, as on every row that opens (review o1).
      end={selecting ? { kind: "check", checked: selected, onToggle: () => onToggle(file) } : { kind: "chevron" }}
      onPress={() => (selecting ? onToggle(file) : onOpen(file))}
      onLongPress={selecting ? undefined : longPress}
    />
  );
}

/** What ILIAS writes under the file (description, properties), in full; an edited description as its edit. */
function FileNote({ file }: { file: FileRow }) {
  const edit = file.change?.kind === "description" ? file.change.units[0] : undefined;
  const note = fileNote(edit ? { ...file, description: "" } : file);
  return (
    <>
      {edit ? <DiffText parts={edit.parts} variant="small" /> : null}
      {note ? (
        <Txt variant="small" tone="muted">
          {note}
        </Txt>
      ) : null}
    </>
  );
}
