import { StyleSheet, useWindowDimensions, View } from "react-native";
import { displayWidth, SPACE, textScale, Txt } from "../../../../ui";
import { span } from "../blocks";
import type { Block, Day, Door } from "../dayTypes";
import { Press } from "../parts";
import { Serif, serifFit } from "../Serif";
import { roomLine } from "./roomLine";
import type { Slate } from "./slate";

/** The large number and the name under it: over the week, on a low phone, and where the board has nothing else to say. */
const SIZE = { week: [60, 26], low: [46, 24], alone: [88, 32] } as const;
/** From this growth on the door stands under the name instead of beside it. */
const STACKED = 1.15;

/** What is next in the board's largest writing: how long, what, and the door at the right as it stands on the wall. */
export function BoardTop({
  day,
  lead,
  slate,
  width,
  size,
}: {
  day: Day;
  lead: Block;
  slate: Slate;
  width: number;
  size: keyof typeof SIZE;
}) {
  const scale = textScale("display", useWindowDimensions().fontScale);
  const far = day.moment === "far";
  const door = far ? null : lead.door;
  const beside = scale <= STACKED && door !== null;
  const { before, value, unit, after } = day.big;
  const name = far ? (day.pause ?? "Bis zur nächsten Veranstaltung") : lead.name;
  const room = beside ? width - doorWidth(door) - SPACE.m : width;
  const longest = name.split(" ").reduce((a, b) => (displayWidth(a, 1) > displayWidth(b, 1) ? a : b));
  const [big, title] = SIZE[size];
  // The hour of a class today stands in its span under the name.
  const until = day.moment === "today" ? "" : after;
  return (
    <Press onPress={lead.open} label={spoken(day, lead)} style={styles.sides}>
      <View style={styles.text}>
        <View style={styles.number}>
          {before ? (
            <Serif size={21} colour={slate.soft}>
              {before}
            </Serif>
          ) : null}
          <Serif size={serifFit(value, big, room, scale)} colour={slate.ink} leading={1.05}>
            {value}
          </Serif>
          {unit ? (
            <Serif size={21} colour={slate.ink}>
              {unit}
            </Serif>
          ) : null}
          {until ? (
            <Txt variant="meta" style={{ color: slate.soft }}>
              {until}
            </Txt>
          ) : null}
        </View>
        <Serif size={serifFit(longest, title, room, scale)} colour={far ? slate.ink : slate.chalk(lead.colour)} wraps>
          {name}
        </Serif>
        {far ? null : <Facts day={day} lead={lead} slate={slate} door={!beside} />}
      </View>
      {beside ? <OnTheDoor door={door} before={lead.before} slate={slate} /> : null}
    </Press>
  );
}

function Facts({ day, lead, slate, door }: { day: Day; lead: Block; slate: Slate; door: boolean }) {
  const what = [lead.kind, lead.group].filter(Boolean).join(", ");
  const when = lead.timed && day.moment !== "running" ? span(lead) : null;
  const room = door || !lead.door ? (roomLine(lead.door) ?? lead.place) : null;
  const at = lead.timed ? null : "Uhrzeit noch nicht bekannt";
  const parallel = day.beside.map((block) => block.name).join(" und ");
  const word = (text: string | null, colour: string, strike = false) =>
    text ? (
      <Txt
        variant="meta"
        weight={colour === slate.amber ? "semibold" : "regular"}
        strike={strike}
        style={{ color: colour }}
      >
        {text}
      </Txt>
    ) : null;
  return (
    <>
      <View style={styles.facts}>
        {word(when ?? at, slate.ink)}
        {word(what, slate.soft)}
        {word(room, slate.ink)}
        {door ? word(roomLine(lead.before), slate.soft, true) : null}
        {word(lead.state, slate.amber)}
        {word(lead.was, slate.amber)}
        {word(lead.unsure ? "je nach Gruppe" : null, slate.soft)}
      </View>
      {word(lead.chat, slate.soft)}
      {word(parallel ? `gleichzeitig ${parallel}` : null, slate.soft)}
    </>
  );
}

const DOOR = 38;
const doorSize = (door: Door) => (door.number.length > 6 ? 20 : door.number.length > 4 ? 27 : DOOR);
const doorWidth = (door: Door) => Math.min(130, Math.max(64, displayWidth(door.number, doorSize(door)) + 6));

/** "Raum" over "037" over the building, written at the board's right edge; after a move the old one struck out under it. */
function OnTheDoor({ door, before, slate }: { door: Door; before: Door | null; slate: Slate }) {
  const old = before
    ? before.building === door.building
      ? `${before.label ?? ""} ${before.number}`.trim()
      : roomLine(before)
    : null;
  return (
    <View style={styles.door}>
      <Txt variant="meta" style={{ color: slate.soft }}>
        {door.label ?? (door.building ? "Raum" : "Ort")}
      </Txt>
      <Serif size={doorSize(door)} colour={before ? slate.amber : slate.ink} leading={1.05} wraps style={styles.right}>
        {door.number}
      </Serif>
      {door.building ? (
        <Txt variant="meta" style={[styles.right, { color: slate.soft }]}>
          {door.building}
        </Txt>
      ) : null}
      {old ? (
        <Txt variant="meta" strike style={[styles.right, { color: slate.soft }]}>
          {old}
        </Txt>
      ) : null}
    </View>
  );
}

function spoken(day: Day, lead: Block): string {
  const { before, value, unit, after } = day.big;
  const big = [before, value, unit, after].filter(Boolean).join(" ");
  return [big, day.moment === "far" ? day.pause : null, lead.spoken].filter(Boolean).join(", ");
}

const styles = StyleSheet.create({
  text: { flex: 1, minWidth: 0, gap: 1 },
  sides: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: SPACE.m },
  number: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 7, flexShrink: 1 },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.m },
  door: { alignItems: "flex-end", maxWidth: 130 },
  right: { textAlign: "right" },
});
