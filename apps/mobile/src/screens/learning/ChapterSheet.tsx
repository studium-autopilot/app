import { isLectureWeek, type ModuleCode } from "@studium-autopilot/core";
import { Linking } from "react-native";
import type { PlanChapter } from "../../services/planView";
import { useActions, type AppActions } from "../../state/store";
import { useNow } from "../model/useNow";
import { minutes, Row, RowGroup, SafariEnd, Sheet, shortDate } from "../../ui";

/**
 * Ticks or unticks a whole chapter; unticking also unticks its sub-chapters, so nothing of it counts as understood. The rules are
 * core's (`understoodGroup`), the same an assistant's change takes (`setUnderstood`).
 */
export function setChapter(actions: AppActions, moduleCode: ModuleCode, chapter: PlanChapter, done: boolean): void {
  void actions.learning.setUnderstood(moduleCode, chapter.key, done);
}

/** One chapter: understood as a whole or by sub-chapter, its days and its textbook link. */
export function ChapterSheet({
  moduleCode,
  chapter,
  onClose,
}: {
  moduleCode: ModuleCode;
  chapter: PlanChapter | null;
  onClose: () => void;
}) {
  const actions = useActions();
  const { today } = useNow();
  return (
    <Sheet visible={chapter !== null} title={chapter ? `${chapter.number} ${chapter.title}` : ""} onClose={onClose}>
      {chapter ? (
        <>
          <RowGroup>
            <Row
              title="Ganzes Kapitel verstanden"
              end={{
                kind: "check",
                checked: chapter.share >= 1,
                onToggle: () => setChapter(actions, moduleCode, chapter, chapter.share < 1),
                label: "Kapitel abhaken",
              }}
            />
          </RowGroup>
          {chapter.parts.length ? (
            <RowGroup label="Unterkapitel">
              {chapter.parts.map((part) => (
                <Row
                  key={part.key}
                  title={`${part.number} ${part.title}`}
                  end={{
                    kind: "check",
                    checked: part.done,
                    onToggle: () => void actions.learning.setUnderstood(moduleCode, part.key, !part.done),
                    label: "Unterkapitel abhaken",
                  }}
                />
              ))}
            </RowGroup>
          ) : null}
          <RowGroup>
            <Row title="Fällig bis" end={{ kind: "value", text: shortDate(chapter.due, today) }} />
            <Row title="Zeit" end={{ kind: "value", text: minutes(chapter.minutes) }} />
            {/* A week of the lecture says so in its title, and only its Monday is known. */}
            {chapter.lectureDate && !isLectureWeek(chapter.title) ? (
              <Row title="Vorlesung" end={{ kind: "value", text: shortDate(chapter.lectureDate, today) }} />
            ) : null}
            {chapter.interimTestDate ? (
              <Row title="Zwischentest" end={{ kind: "value", text: shortDate(chapter.interimTestDate, today) }} />
            ) : null}
          </RowGroup>
          {chapter.url ? (
            <RowGroup>
              <Row
                title="Im Lehrbuch lesen"
                symbol={{ name: "book" }}
                end={{ kind: "node", node: <SafariEnd /> }}
                onPress={() => void Linking.openURL(chapter.url!)}
              />
            </RowGroup>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}
