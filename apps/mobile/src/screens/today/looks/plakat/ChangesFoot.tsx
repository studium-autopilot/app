import { StyleSheet, View } from "react-native";
import { count, displayWidth, joinParts, ON_FIELD, plural, SPACE, TAP, time, Txt } from "../../../../ui";
import type { Day } from "../dayTypes";
import { dayWord } from "../news";
import { Press } from "../parts";
import { Serif } from "../Serif";
import { footOn, paleOn } from "./onField";
import type { ProgrammeRow } from "./programmeRows";
import { isPast } from "./ribbon";
import { usePoster } from "./usePoster";

const WHEN = 17;
/** How many changes of the timetable stand there by name; the rest is counted. */
const NAMED = 4;
const NAMED_SHORT = 2;

interface FootLine {
  key: string;
  when: string;
  name: string;
  word: string;
  more: string | null;
  off: boolean;
}

/**
 * Every change the student hasn't seen, but those the poster itself says of its class or in a line of the programme (`rows`); and
 * what else falls out of the drawn day, seen or not: a list of changes that leaves one out isn't believed.
 */
export function footLines({ day, rows }: { day: Day; rows: readonly ProgrammeRow[] }): FootLine[] {
  const { lead, away, date, today, moment } = day;
  if (moment === "far") return [...day.news];
  const said = [...(lead ? [{ block: lead, date }] : []), ...rows];
  const news = day.news.filter((item) => {
    if (item.more) return true;
    // Each says one change: a lecture and its exercise share their name.
    const at = said.findIndex(
      (one) => one.date === item.date && one.block.name === item.name && one.block.state === item.word,
    );
    if (at >= 0) said.splice(at, 1);
    return at < 0;
  });
  const told = new Set(rows.map(({ block }) => block.key));
  const listed = (name: string) => day.news.some((item) => item.off && item.date === date && item.name === name);
  const gone = day.blocks
    .filter((block) => block.off && !block.unsure && !isPast(day, block) && !told.has(block.key) && !listed(block.name))
    .map((block) => ({
      key: block.key,
      when: away === 0 ? time(block.start) : dayWord(date, today),
      name: block.name,
      word: "fällt aus",
      more: null,
      off: true,
    }));
  const lines = [...gone, ...news];
  // Said already or not: without a foot nothing here would lead to Änderungen, where the student marks them as seen.
  return lines.length || day.changes?.ilias ? lines : [...day.news];
}

/** The poster's foot, in the field's shade: what changed, a line each, as an imprint lists it. */
export function ChangesFoot({ day, rows, field }: { day: Day; rows: readonly ProgrammeRow[]; field: string }) {
  const { side, width, short, large, serif } = usePoster();
  const foot = footOn(field);
  const { changes } = day;
  const lines = footLines({ day, rows });
  const most = short ? NAMED_SHORT : NAMED;
  // One more than fits is a line as long as the one that would count it.
  const shown = lines.length <= most + 1 ? lines : lines.slice(0, most);
  const hidden = lines.length - shown.length;
  const ilias = changes?.ilias ?? 0;
  const firsts = [...shown.map((item) => item.when), ilias ? "ILIAS" : "", hidden ? `+ ${hidden}` : ""];
  const column = Math.min(width * 0.34, Math.max(...firsts.map((word) => displayWidth(word, WHEN) * serif * 1.04 + 1)));
  const line = [styles.line, large ? styles.stacked : null];
  const when = (text: string) => (
    <View style={large ? null : { width: column }}>
      <Serif size={WHEN} colour={ON_FIELD.amber} leading={1.3}>
        {text}
      </Serif>
    </View>
  );
  // A count reads as one line with what it counts; under each other they would be two.
  const counted = (first: string, text: string) =>
    large ? (
      <Txt variant="denseTitle" weight="regular" style={{ color: ON_FIELD.ink }}>
        {`${first} ${text}`}
      </Txt>
    ) : (
      <View style={styles.line}>
        {when(first)}
        <Txt variant="denseTitle" weight="regular" style={{ color: ON_FIELD.ink }}>
          {text}
        </Txt>
      </View>
    );
  if (!shown.length && !ilias) return null;
  const own = shown.filter((item) => !day.news.some((one) => one.key === item.key));
  return (
    <Press
      onPress={changes?.open ?? day.blocks.find((block) => block.key === shown[0]?.key)?.open}
      label={joinParts(changes?.spoken, ...own.map((item) => `${item.when} ${item.name} ${item.word}`))}
      style={[styles.foot, { backgroundColor: foot, paddingHorizontal: side }]}
    >
      {shown.map((item) => (
        <View key={item.key} style={line}>
          {when(item.when)}
          <View style={styles.words}>
            <Txt variant="denseTitle" strike={item.off} style={{ color: ON_FIELD.ink }}>
              {item.name}
            </Txt>
            <Txt variant="denseTitle" weight="regular" style={{ color: ON_FIELD.amber }}>
              {item.word}
            </Txt>
            {item.more ? (
              <Txt variant="meta" style={{ color: paleOn(foot) }}>
                {item.more}
              </Txt>
            ) : null}
          </View>
        </View>
      ))}
      {hidden ? counted(`+ ${hidden}`, `weitere ${plural(hidden, "Änderung", "Änderungen")} im Stundenplan`) : null}
      {ilias ? counted("ILIAS", count(ilias, "Änderung", "Änderungen")) : null}
    </Press>
  );
}

const styles = StyleSheet.create({
  foot: { paddingVertical: SPACE.m, gap: 2, minHeight: TAP, justifyContent: "center" },
  line: { flexDirection: "row", alignItems: "baseline", gap: SPACE.m },
  stacked: { flexDirection: "column", alignItems: "stretch", gap: 0, marginBottom: SPACE.xs },
  words: { flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: SPACE.s },
});
