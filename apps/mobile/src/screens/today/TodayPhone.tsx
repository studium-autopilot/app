import type { DashboardTiles, IsoDate, SemesterWeeks } from "@studium-autopilot/core";
import type { MutableRefObject, ReactNode } from "react";
import { Section, SPACE } from "../../ui";
import { LearningToday } from "../learning/LearningToday";
import { SemesterStripCard } from "./SemesterStripCard";
import { TodayAgenda } from "./TodayAgenda";
import { TodayGlance, TodayStanding } from "./TodayGlance";

export interface TodayPhoneProps {
  tiles: DashboardTiles;
  semester: SemesterWeeks;
  today: IsoDate;
  examCard: ReactNode;
  /** The exams' card takes the week's place, and Lernplan › Heute comes under it (`examTime`). */
  replaced: boolean;
  week: ReactNode;
  release: MutableRefObject<((below: number) => void) | null>;
}

/** Heute on an upright iPhone under "Als Nächstes" and the changes: what is due, the week, the lists, then where the studies stand. */
export function TodayPhone({ tiles, semester, today, examCard, replaced, week, release }: TodayPhoneProps) {
  return (
    <Section sections>
      <Section gap={SPACE.s}>
        <TodayGlance tiles={tiles} today={today} />
        {examCard}
        {replaced ? <LearningToday /> : week}
      </Section>
      <TodayAgenda
        today={today}
        release={release}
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
  );
}
