import { useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { textScale } from "../primitives/Text";
import { TYPE } from "../tokens/theme";
import { codeReader } from "./codeText";
import type { MonthEntry } from "./monthLanes";

/** What a `CodeChip` of a given width says of one of `entries`, at the student's text size (`codeReader`). */
export function useCodeReader(entries: readonly MonthEntry[]): (entry: MonthEntry, width: number) => string | null {
  const { fontScale } = useWindowDimensions();
  const size = TYPE.mini * textScale("mini", fontScale);
  return useMemo(() => {
    const read = codeReader(
      entries.flatMap(({ code }) => code ?? []),
      size,
    );
    return ({ code }, width) => (code ? read(code, width) : null);
  }, [entries, size]);
}
