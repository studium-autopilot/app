import type { DashboardTiles, IsoDate, SemesterWeeks } from "@studium-autopilot/core";
import type { MutableRefObject, ReactNode } from "react";
import { Section, SPACE } from "../../ui";
import { BoardTiles } from "../boards/BoardsOnToday";
import { LearningToday } from "../learning/LearningToday";
import { SemesterStripCard } from "./SemesterStripCard";
import { TodayAgenda } from "./TodayAgenda";
import { TodayGlance } from "./TodayGlance";

export interface TodayPhoneProps {
  tiles: DashboardTiles;
  semester: SemesterWeeks;
  today: IsoDate;
  examCard: ReactNode;
  /** The exams' card takes the week's place, and Lernplan › Heute comes under it (`examTime`). */
  replaced: boolean;
  week: ReactNode;
  /** The notices, under the lists. */
  footer: ReactNode;
  release: MutableRefObject<((below: number) => void) | null>;
}

/** Heute on an upright iPhone: the tiles, the semester strip, the week, then the lists. */
export function TodayPhone({ tiles, semester, today, examCard, replaced, week, footer, release }: TodayPhoneProps) {
  return (
    <Section sections>
      <Section gap={SPACE.s}>
        <TodayGlance tiles={tiles} today={today} />
        <BoardTiles today={today} />
        <SemesterStripCard
          weeks={semester}
          position={tiles.week}
          studySemester={tiles.studySemester}
          today={today}
          compact
        />
        {examCard}
        {replaced ? <LearningToday /> : week}
      </Section>
      <TodayAgenda today={today} footer={footer} release={release} />
    </Section>
  );
}
