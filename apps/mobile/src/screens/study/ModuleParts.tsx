import { useCallback, useEffect, useReducer, useState, type MutableRefObject, type ReactNode } from "react";
import { View } from "react-native";
import { useActions, useSnapshot, type ModulePart } from "../../state/store";
import { partHold } from "../../ui/layout";
import { Segmented } from "../../ui/Segmented";
import { useLayout } from "../../ui/useLayout";

/**
 * The module page's two parts in one column (a phone, an iPad in portrait, the largest text sizes), under its head: a switch
 * "Überblick | Unterlagen" (Philip, 06.12.), "Unterlagen" with a badge of what is new or changed inside (`news`, nothing at 0).
 * It opens on the part the student used last on any module, on this device (`modulePart`); the first time on the Unterlagen,
 * what a student opens the page for. While files are selected (`selecting`) the Unterlagen show: the selection is of their
 * files. Switching never moves the switch (design.md › Segmented control): across a switch the parts keep the height the last
 * one had, until the new one is as tall or the page is scrolled so that the extra lies below the screen (`partHold`, `release`:
 * the page calls it as it scrolls); a folder closed or a search typed shortens the page at once.
 */
export function ModuleParts({
  overview,
  files,
  news,
  selecting,
  release,
}: {
  overview: ReactNode;
  files: ReactNode;
  news: number;
  selecting: boolean;
  release?: MutableRefObject<((below: number) => void) | null>;
}) {
  const { settings } = useSnapshot();
  const actions = useActions();
  const { stack } = useLayout();
  const [part, setPart] = useState<ModulePart>(settings.modulePart);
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
          setPart(next);
          void actions.setModulePart(next);
        }}
      />
      <View style={{ minHeight: hold.held }}>
        <View onLayout={(event) => onLayout(event.nativeEvent.layout.height)}>{shown === "overview" ? overview : files}</View>
      </View>
    </View>
  );
}
