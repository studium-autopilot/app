import type { DashboardTiles, IsoDate } from "@studium-autopilot/core";
import type { MutableRefObject, ReactNode } from "react";
import { Section, SPACE } from "../../ui";
import { LearningToday } from "../learning/LearningToday";
import { TodayAgenda } from "./TodayAgenda";
import { TodayGlance } from "./TodayGlance";

export interface TodayPhoneProps {
  tiles: DashboardTiles;
  river: ReactNode;
  today: IsoDate;
  examCard: ReactNode;
  /** The exams' card takes the week's place, and Lernplan › Heute comes under it (`examTime`). */
  replaced: boolean;
  week: ReactNode;
  /** The notices, under the lists. */
  footer: ReactNode;
  release: MutableRefObject<((below: number) => void) | null>;
}

/** Heute on an upright iPhone: the river, the tiles, the week, then the lists. */
export function TodayPhone({ tiles, river, today, examCard, replaced, week, footer, release }: TodayPhoneProps) {
  return (
    <Section sections>
      <Section gap={SPACE.s}>
        {river}
        <TodayGlance tiles={tiles} today={today} />
        {examCard}
        {replaced ? <LearningToday /> : week}
      </Section>
      <TodayAgenda today={today} footer={footer} release={release} />
    </Section>
  );
}
