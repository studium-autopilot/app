import type { DashboardTiles, IsoDate, SemesterWeeks } from "@studium-autopilot/core";
import { useFocusEffect } from "expo-router";
import { useCallback, useState, type ComponentProps, type MutableRefObject, type ReactNode } from "react";
import type { TodayLook } from "../../../runtime/todayLooks";
import { Screen, Section, setBandColour, SPACE } from "../../../ui";
import { LearningToday } from "../../learning/LearningToday";
import { LoginCard } from "../LoginCard";
import { SemesterStripCard } from "../SemesterStripCard";
import { TodayAgenda } from "../TodayAgenda";
import { TodayStanding } from "../TodayGlance";
import { bandColour, withField, withScroll, type Band } from "./band";
import type { LookField } from "./lookProps";
import { PlakatDay } from "./plakat/PlakatDay";
import { useDay } from "./useDay";
import { WandtafelDay } from "./wandtafel/WandtafelDay";
import { ZifferblattDay } from "./zifferblatt/ZifferblattDay";

const DESIGNS = { plakat: PlakatDay, zifferblatt: ZifferblattDay, wandtafel: WandtafelDay } as const;

/**
 * Heute on a phone in one of the three designs: the design's first screen, then what every one has under it: the page's notices,
 * the exams' card and the week, the lists, where the studies stand. Wandtafel shows the week itself, so its card isn't repeated.
 */
export function LookPhone(props: {
  look: TodayLook;
  pull: Pick<ComponentProps<typeof Screen>, "onRefresh" | "noted" | "noteUp" | "noteTold">;
  greeting: ReactNode;
  name: string | undefined;
  semesterForms: readonly string[];
  notices: ReactNode;
  tiles: DashboardTiles;
  semester: SemesterWeeks;
  today: IsoDate;
  examCard: ReactNode;
  /** The exams' card takes the week's place, and Lernplan › Heute comes under it (`examTime`). */
  replaced: boolean;
  week: ReactNode;
  release: MutableRefObject<((below: number) => void) | null>;
}) {
  const { look, tiles, semester, today, replaced } = props;
  const day = useDay();
  const Design = DESIGNS[look];
  const inside = look === "wandtafel" && !replaced;
  const [field, setField] = useState<Band>(null);
  const onField = useCallback((next: LookField | null) => setField((was) => withField(was, next)), []);
  const band = bandColour(field);
  // Only while Heute is the open page: the band is every page's.
  useFocusEffect(
    useCallback(() => {
      setBandColour(band);
      return () => setBandColour(null);
    }, [band]),
  );
  return (
    <Screen
      key={look}
      ownHead
      keyboard
      {...props.pull}
      gap={SPACE.m}
      onScroll={(below, from) => {
        props.release.current?.(below);
        setField((was) => withScroll(was, from));
      }}
    >
      <Design
        day={day}
        greeting={props.greeting}
        name={props.name}
        semester={props.semesterForms}
        week={replaced ? null : props.week}
        onField={onField}
      />
      {/* Nothing ahead: the design itself leads to the login. */}
      {day.login ? null : <LoginCard />}
      {props.notices}
      <Section sections>
        <Section gap={SPACE.s}>
          {props.examCard}
          {replaced ? <LearningToday /> : inside ? null : props.week}
        </Section>
        <TodayAgenda
          today={today}
          release={props.release}
          footer={
            <Section gap={SPACE.s}>
              <TodayStanding tiles={tiles} />
              <SemesterStripCard
                weeks={semester}
                position={tiles.week}
                studySemester={tiles.studySemester}
                today={today}
                compact
              />
            </Section>
          }
        />
      </Section>
    </Screen>
  );
}
