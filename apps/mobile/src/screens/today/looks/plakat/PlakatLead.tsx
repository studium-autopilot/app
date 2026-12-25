import { StyleSheet, useWindowDimensions, View } from "react-native";
import { displayWidth, joinParts, ON_FIELD, SPACE, textWidth, Txt, TYPE } from "../../../../ui";
import { span } from "../blocks";
import type { Block, Day } from "../dayTypes";
import { DoorPlate, plateWidth, Press, strikes } from "../parts";
import { Serif, serifFit } from "../Serif";
import { BigNumber } from "./BigNumber";
import { paleOn } from "./onField";
import { insteadOf } from "./programmeRows";
import { usePoster } from "./usePoster";

/** Beside the plate a name keeps at least this, or the plate goes under it. */
const NAME_ROOM = 150;

/** What the poster is about: its number, its name, its door. In a break the number counts the days and the break is the name. */
export function PlakatLead({ day, lead, field }: { day: Day; lead: Block; field: string }) {
  const { before, value, unit, after } = day.big;
  if (day.moment === "far") {
    const { title, over } = farWords(day, lead);
    const first = over ?? before;
    return (
      <View accessible accessibilityLabel={`${first} ${value} ${unit} ${title}`}>
        <BigNumber big={{ before: first, value, unit, after: "" }} title={title} size="far" field={field} />
      </View>
    );
  }
  const label = [joinParts([before, value, unit].filter(Boolean).join(" "), after), lead.spoken].filter(Boolean);
  return (
    <Press onPress={lead.open} label={label.join(": ")}>
      <BigNumber big={day.big} size={day.registrations.length ? "less" : "full"} field={field} />
      <Name lead={lead} running={day.moment === "running"} field={field} />
    </Press>
  );
}

/**
 * The number, its unit and `title` read as one phrase: "noch 14 Tage Weihnachtspause", "noch 53 Tage vorlesungsfrei". The days to
 * an exam aren't the break's length, so there the break stands before them: "Vorlesungsfrei, noch 21 Tage bis zur Prüfung".
 */
export function farWords({ pause, big }: Day, lead: Block): { title: string; over: string | null } {
  if (lead.exam) return { title: "bis zur Prüfung", over: pause ? `${pause}, ${big.before}` : null };
  if (!pause) return { title: big.after, over: null };
  return { title: pause === "Vorlesungsfrei" ? "vorlesungsfrei" : pause, over: null };
}

function Name({ lead, running, field }: { lead: Block; running: boolean; field: string }) {
  const { width, large, serif, short, meta } = usePoster();
  const { fontScale } = useWindowDimensions();
  const pale = paleOn(field);
  const { door, before } = lead;
  const number = short ? 30 : 36;
  // A move within the building strikes the number on the plate; one from another building, or from a room of words, takes words.
  const onPlate =
    door !== null && before?.building === door.building && strikes(door, before, number, fontScale) ? before : null;
  const beside = door ? plateWidth(door, number, fontScale, onPlate) + SPACE.m : 0;
  const under = door !== null && (large || width - beside < NAME_ROOM);
  const room = width - (under ? 0 : beside);
  const longest = lead.name.split(" ").reduce((a, b) => (displayWidth(b, 1) > displayWidth(a, 1) ? b : a));
  const wanted = displayWidth(lead.name, 34) * serif <= room ? 34 : 28;
  const size = serifFit(longest, short ? wanted - 4 : wanted, room, serif);
  const facts = [lead.kind, lead.group, lead.timed && !running ? span(lead) : null].filter((fact) => fact !== null);
  const oneLine = textWidth(facts.join(", "), "regular", TYPE.body) * meta <= room;
  const changed = [lead.state, lead.was, onPlate ? null : insteadOf(lead)].filter((word) => word !== null);
  const plate = door ? (
    <DoorPlate door={door} before={onPlate} ink={field} fill={ON_FIELD.paper} line={ON_FIELD.paper} number={number} />
  ) : null;
  return (
    <View style={[styles.name, under ? styles.stacked : null]}>
      <View style={under ? null : styles.grow}>
        <Serif size={size} colour={ON_FIELD.ink} leading={1.14} wraps>
          {lead.name}
        </Serif>
        {(oneLine ? [facts.join(", ")] : [facts.slice(0, -1).join(", "), facts[facts.length - 1] ?? ""])
          .filter(Boolean)
          .map((line) => (
            <Txt key={line} tabular style={{ color: pale }}>
              {line}
            </Txt>
          ))}
        {!door && lead.place ? <Txt style={{ color: ON_FIELD.ink }}>{lead.place}</Txt> : null}
        {lead.unsure ? <Txt style={{ color: ON_FIELD.ink }}>je nach Gruppe</Txt> : null}
        {(textWidth(changed.join(", "), "semibold", TYPE.body) * meta <= room ? [changed.join(", ")] : changed)
          .filter(Boolean)
          .map((line) => (
            <Txt key={line} variant="rowTitle" tabular style={{ color: ON_FIELD.amber }}>
              {line}
            </Txt>
          ))}
        {lead.chat ? (
          <Txt variant="meta" style={{ color: pale }}>
            {lead.chat}
          </Txt>
        ) : null}
      </View>
      {plate}
    </View>
  );
}

const styles = StyleSheet.create({
  name: { flexDirection: "row", alignItems: "center", gap: SPACE.m, marginTop: SPACE.xs },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
  grow: { flex: 1, minWidth: 0 },
});
