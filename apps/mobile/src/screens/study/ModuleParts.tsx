import type { ModuleCode } from "@studium-autopilot/core";
import { useCallback, useEffect, useReducer, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { View } from "react-native";
import { type ModulePart, useActions, useSnapshotSelector } from "../../state/store";
import { partHold, Segmented, useLayout } from "../../ui";

/**
 * Nothing from ILIAS lies under a module's Unterlagen. The Kursseite, a folder or a link is something to open there, as a file
 * is; a course still being listed for the first time isn't empty, its content is only unknown.
 */
export function nothingFromIlias(
  contents: { order: readonly unknown[]; folder: { pending: boolean } } | null | undefined,
  hasCoursePage: boolean,
): boolean {
  return !contents || (contents.order.length === 0 && !hasCoursePage && !contents.folder.pending);
}

/**
 * The module page's two parts in one column (a phone, an iPad in portrait, the largest text sizes), under its head: a switch
 * "Überblick | Unterlagen" (Philip, 06.12.), "Unterlagen" with a badge of what is new or changed inside (`news`, nothing at 0).
 * It opens on the part the student used last on any module, on this device (`modulePart`); the first time on the Unterlagen,
 * what a student opens the page for. A module without any (`empty`: one passed before the app, one still ahead) opens on
 * Überblick, and the part remembered stays as it was. While files are selected (`selecting`) the Unterlagen show: the selection is of their
 * files. Switching never moves the switch: across a switch the parts keep the height the last
 * one had, until the new one is as tall or the page is scrolled so that the extra lies below the screen (`partHold`, `release`:
 * the page calls it as it scrolls); a folder closed or a search typed shortens the page at once.
 */
export function ModuleParts({
  code,
  empty,
  overview,
  files,
  news,
  selecting,
  release,
}: {
  code: ModuleCode;
  /** Nothing from ILIAS lies under Unterlagen; the student's own files are asked for here. */
  empty: boolean;
  overview: ReactNode;
  files: ReactNode;
  news: number;
  selecting: boolean;
  release?: MutableRefObject<((below: number) => void) | null>;
}) {
  const settings = useSnapshotSelector((s) => s.settings);
  const actions = useActions();
  const { stack } = useLayout();
  // Decided as the page opens: what the student sees doesn't turn under them as files arrive.
  const [part, setPart] = useState<ModulePart>(empty ? "overview" : settings.modulePart);
  const undecided = useRef(empty);
  // The student's own files lie on the disk, known a moment later: a module with only those isn't empty.
  useEffect(() => {
    if (!undecided.current) return;
    let live = true;
    void actions.documents.ownFiles(code).then(
      (files) => {
        if (!live || !undecided.current) return;
        undecided.current = false;
        if (files.length) setPart(settings.modulePart);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [actions, code, settings.modulePart]);
  const [hold, dispatch] = useReducer(partHold, { held: 0, natural: 0 });
  const shown: ModulePart = selecting ? "files" : part;
  const [last, setLast] = useState(shown);
  // A switch, by the student or by selecting files, holds the height the part had while the new one lays out.
  if (last !== shown) {
    setLast(shown);
    dispatch({ kind: "switch" });
  }
  useEffect(() => {
    if (!release) return;
    release.current = (below) => dispatch({ kind: "scroll", below });
    return () => {
      release.current = null;
    };
  }, [release]);
  const onLayout = useCallback((height: number) => dispatch({ kind: "layout", height }), []);
  return (
    <View style={{ gap: stack }}>
      <Segmented<ModulePart>
        options={[
          { key: "overview", label: "Überblick" },
          { key: "files", label: "Unterlagen", news },
        ]}
        value={shown}
        onChange={(next) => {
          undecided.current = false;
          setPart(next);
          void actions.settings.setModulePart(next);
        }}
      />
      <View style={{ minHeight: hold.held }}>
        <View onLayout={(event) => onLayout(event.nativeEvent.layout.height)}>
          {shown === "overview" ? overview : files}
        </View>
      </View>
    </View>
  );
}
