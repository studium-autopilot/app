import { addDays, NO_GROUP, planWeek, roomName } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { joinParts, timeRange, weekdayShort } from "../../ui/format";
import { COURSE_KIND_LABEL } from "../../ui/labels";
import { Row } from "../../ui/Row";
import { RowGroup } from "../../ui/RowGroup";
import { SheetScreen } from "../../ui/SheetScreen";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { weekModuleName } from "../model/modules";
import { useNow } from "../model/useNow";
import { enrollmentEvents, enrollmentLine, registeredWindows } from "./enrollment";
import { EnrollmentRow } from "./EnrollmentRow";
import { groupFixed, groupIntro, groupLabel, groupPills } from "./groups";
import { goBack } from "../../ui/navigation";

/**
 * The parallel groups of one course (route param `kurs`, `CourseGroups.key`): day · time · room, to pick the student's from.
 * Alma's enrollment window of the course stands over them while it is open or coming; a group's own window in its row. A group
 * Alma cancelled stays in its place, struck through with "fällt aus", and can't be picked; when it is the student's (chosen, or
 * named by ILIAS), they pick another.
 */
export function GroupSheet() {
  const { kurs } = useLocalSearchParams<{ kurs: string }>();
  const { courseGroups, study } = useSnapshot();
  const actions = useActions();
  const { today } = useNow();
  const { regular } = useLayout();
  const course = courseGroups.find((c) => c.key === kurs);
  if (!course) {
    return (
      <SheetScreen title="Deine Gruppe">
        <EmptyState text="Diese Gruppen gibt es nicht mehr." />
      </SheetScreen>
    );
  }
  const monday = planWeek(today).monday;
  const fixed = groupFixed(course);
  // With fewer than two groups running every group stays in the week whatever is chosen: nothing to decline.
  const declinable = course.parallel && !course.declined;
  const windows = study.courseWindows ?? [];
  const registered = registeredWindows(study, today);
  const enrollment = enrollmentLine(enrollmentEvents(windows, course), study.eventStates, registered, today);
  // A group's own window, where Alma gives it one apart from the course's.
  const ownWindow = (group: string | undefined) => {
    const own = enrollmentEvents(windows, { ...course, group });
    return own.some((e) => e.course?.group !== undefined) ? enrollmentLine(own, study.eventStates, registered, today)?.text : undefined;
  };
  const choose = (seriesId: string | null) => {
    void actions.chooseGroup(course.key, seriesId);
    goBack("/termine");
  };
  return (
    <SheetScreen title={`${weekModuleName(study.catalog, course.moduleCode, regular)} ${COURSE_KIND_LABEL[course.kind]}`} gap={SPACE.l}>
      <Txt tone="muted">{groupIntro(course)}</Txt>
      {enrollment ? <EnrollmentRow line={enrollment} /> : null}
      <RowGroup>
        {course.offers.map((offer) => {
          const mine = course.mine?.seriesId === offer.seriesId;
          const cancelled = offer.cancelled === true;
          // A cancelled group can't be picked; the one the student chose before keeps its tick, so they see which it was.
          const pickable = !fixed && !cancelled;
          return (
            <Row
              key={offer.seriesId}
              title={groupLabel(offer.group) ?? "Gruppe"}
              pills={groupPills(course, offer)}
              strike={cancelled}
              meta={joinParts(`${weekdayShort(addDays(monday, offer.weekday - 1))} ${timeRange(offer.startMinute, offer.endMinute)}`, offer.room ? roomName(offer.room) : null, cancelled ? null : ownWindow(offer.group))}
              end={pickable || (!fixed && mine) ? { kind: "pick", picked: mine } : undefined}
              onPress={pickable ? () => choose(offer.seriesId) : undefined}
            />
          );
        })}
      </RowGroup>
      {fixed ? null : (
        <View style={styles.actions}>
          {declinable ? <Button label="Besuche ich nicht" icon="eye.slash" variant="quiet" onPress={() => choose(NO_GROUP)} /> : null}
          {course.mine?.via === "choice" || course.declined ? <Button label="Wahl zurücknehmen" variant="quiet" onPress={() => choose(null)} /> : null}
        </View>
      )}
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", gap: SPACE.s, flexWrap: "wrap" },
});
