import type { ProgrammeCatalog } from "@studium-autopilot/core";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { DenseRow, sessionStyle, StyleSample, Txt, useLayout } from "../../ui";
import { KIND_DISC, ROW_STEP } from "../shared/EventRow";
import { useModuleColour } from "../model/modules";
import { lectureWords, type DayLecture } from "./dayLectures";

/**
 * A lecture among the selected day's dates: its box as the week draws it where a date has its symbol, and a tap opens the
 * session's sheet, as in the week. A cancelled one is struck and says "fällt aus".
 */
export function LectureRow({ lecture, catalog }: { lecture: DayLecture; catalog: ProgrammeCatalog }) {
  const { regular } = useLayout();
  const colourOf = useModuleColour();
  const { series, session, ids } = lecture;
  const words = lectureWords(lecture, catalog);
  return (
    <DenseRow
      title={words.title}
      titleLines={0}
      strike={words.struck}
      leading={
        <View
          style={[
            styles.slot,
            regular ? styles.regular : null,
            { width: regular ? KIND_DISC.regular : KIND_DISC.compact },
          ]}
          accessible={false}
        >
          <StyleSample style={sessionStyle(series.kind, session.online)} colour={colourOf(series.moduleCode)} />
        </View>
      }
      states={words.states}
      meta={words.meta}
      metaLines={0}
      below={
        words.said ? (
          <Txt variant="meta" tone="info">
            {words.said}
          </Txt>
        ) : undefined
      }
      inline
      roomy
      end={regular ? { kind: "chevron" } : undefined}
      onPress={() =>
        router.push({
          pathname: "/sitzung",
          params: { series: ids.join(","), date: session.date, start: String(session.startMinute) },
        })
      }
    />
  );
}

const styles = StyleSheet.create({ slot: { alignItems: "center" }, regular: { marginRight: ROW_STEP } });
