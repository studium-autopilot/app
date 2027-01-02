import {
  catalogModule,
  focusAdviser,
  focusArea,
  focusGroups,
  FOCUS_RULES,
  parseSemesterName,
  semesterOfDate,
  type FocusCourse,
} from "@studium-autopilot/core";
import { router, useLocalSearchParams } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, Card, DenseRow, EmptyState, RowGroup, Screen, SPACE, Txt, useToast } from "../../ui";
import { ContactCard } from "../campus/ContactCard";
import { RuleList } from "../model/RuleList";
import { useNow } from "../model/useNow";
import { courseMeta, focusExamGroups, groupLabel } from "./examText";

/**
 * One Schwerpunktbereich (`/studium/schwerpunkt/7a`): whether it is the student's and what choosing it asks of them, its courses
 * by semester, the running one first and the compulsory ones apart, its exam with the next days, whom to ask, and its pages. A
 * course the catalog knows opens its page, where its ILIAS files and its semester are.
 */
export function FocusScreen() {
  const { bereich } = useLocalSearchParams<{ bereich: string }>();
  const study = useSnapshotSelector((s) => s.study);
  const actions = useActions();
  const toast = useToast();
  const { today, now } = useNow();
  const { focus } = study.catalog;
  const area = focus?.areas.find((one) => one.id === bereich);
  if (!focus || !area) {
    return (
      <Screen head={{ title: "Schwerpunktbereich", back: true }}>
        <EmptyState text="Diesen Schwerpunktbereich gibt es hier nicht." />
      </Screen>
    );
  }
  const chosen = focusArea(study.catalog, study.modules);
  const mine = chosen === area;
  const term = parseSemesterName(semesterOfDate(today))?.term ?? "winter";
  const adviser = focusAdviser(area.id);
  const choose = () => {
    void actions.study.setModuleState(focus.module, { countsIn: area.id });
    toast({ text: `${area.id} ist dein Schwerpunktbereich.` });
  };
  const title = (course: FocusCourse) =>
    course.title ?? (course.code && catalogModule(study.catalog, course.code)?.title) ?? "";
  return (
    <Screen
      head={{
        title: `Schwerpunkt ${area.id}`,
        back: true,
        below: (
          <Txt tone="muted" variant="meta">
            {area.name}
          </Txt>
        ),
      }}
    >
      <Card>
        <View style={styles.choice}>
          {mine ? <Txt variant="rowTitle">Dein Schwerpunktbereich</Txt> : null}
          <Txt variant="meta" tone="muted">
            {`${FOCUS_RULES.choice.wording}.`}
          </Txt>
          {mine ? (
            <Button label="Anderen ansehen" onPress={() => router.push("/studium/schwerpunkt")} />
          ) : (
            <Button
              label={chosen ? `Zu ${area.id} wechseln` : `${area.id} wählen`}
              variant="recommended"
              onPress={choose}
            />
          )}
        </View>
      </Card>
      {focusGroups(area, term).map((group) => (
        <RowGroup key={`${group.term}-${group.duty}`} label={groupLabel(group)}>
          {group.courses.map((course) => (
            <DenseRow
              key={`${course.code ?? course.title}-${course.sws}`}
              title={title(course)}
              meta={courseMeta(course)}
              {...(course.code
                ? {
                    end: { kind: "chevron" as const },
                    onPress: () =>
                      router.push({ pathname: "/studium/[code]", params: { code: course.code as string } }),
                  }
                : {})}
            />
          ))}
        </RowGroup>
      ))}
      <Card label="Universitätsprüfung">
        <RuleList groups={focusExamGroups(area, focus.minSws, today)} inset={0} />
      </Card>
      {adviser ? <ContactCard contact={adviser} now={now} /> : null}
      <RowGroup label="Offizielle Seiten">
        {[
          { title: `Schwerpunktbereich ${area.id}`, url: area.page },
          { title: "Studienplan Schwerpunktbereich", url: study.catalog.sources.find((s) => s.id === "spb")?.url },
          {
            title: "Termine der Universitätsprüfung",
            url: "https://uni-tuebingen.de/fakultaeten/juristische-fakultaet/einrichtungen/pruefungsamt/termine/",
          },
        ].map(({ title: name, url }) =>
          url ? (
            <DenseRow key={name} title={name} end={{ kind: "safari" }} onPress={() => void Linking.openURL(url)} />
          ) : null,
        )}
      </RowGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({ choice: { gap: SPACE.s, alignItems: "flex-start" } });
