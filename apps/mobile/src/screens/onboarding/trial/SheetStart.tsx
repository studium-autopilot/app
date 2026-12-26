import type { Degree } from "@studium-autopilot/core";
import { useState } from "react";
import { LayoutAnimation, StyleSheet, View, type Animated, type StyleProp, type ViewStyle } from "react-native";
import { useActions, useSnapshotSelector } from "../../../state/store";
import { Icon, ICON, SPACE, targetHint, Txt, useReduceMotion, useTheme } from "../../../ui";
import { deviceWord } from "../../settings/deviceWord";
import { poLabel, poMeta, studyStartChoices, trackChoices } from "../../settings/profileChoices";
import { OTHER_PROGRAMME_LABEL } from "../../settings/programmeText";
import { GROUP_KIND_LABEL, groupsByKind } from "../../settings/sourceText";
import { storageChoices } from "../../settings/storageText";
import { PASSWORD_PROMISE } from "../../settings/UniLoginForm";
import { onboardingGroups, studyYears } from "../onboardingSteps";
import { gradeValue, pagesOf, partValue, studyAnswers, type FirstStart, type Pages } from "./firstStart";
import { FolderWords, JoinWay, nextOf, ObsidianWay, PASSWORD_FIELD, USER_FIELD } from "./pageParts";
import { PageShell, Wordmark } from "./PageShell";
import { partGroups, useProgrammeChoices, useStudySemester } from "./programmes";
import { Line, SheetChoice, SheetGroups, WriteLine } from "./SheetParts";
import { usePageMoves } from "./useFollow";

/** Four sheets: what, how, who, and the key to the university. */
const PAGES: Pages = [
  ["welcome"],
  ["programme"],
  ["part", "start", "po", "track"],
  ["about", "interests"],
  ["storage"],
  ["login"],
];
const COLUMN = 560;

/** What the app brings and where from, in the sheet's own lines. */
const BRINGS = [
  { from: "Aus Alma", what: "Stundenplan", symbol: "calendar", kind: "teaching" },
  { from: "Aus ILIAS", what: "Unterlagen und Abgaben", symbol: "folder", kind: "documents" },
  { from: "Vom Prüfungsamt", what: "Fristen und Prüfungen", symbol: "clock", kind: "deadline" },
  { from: "Aus deinem Uni-Konto", what: "Mails", symbol: "envelope", kind: "learning" },
] as const;

/**
 * Design „Blatt": the first start as one well-set sheet of paper. Every question is a ruled line with its answer in the serif; a
 * tap unfolds the choices right under it, in the page, and an answer folds them again. So a page says what is asked and what was
 * answered at once, and nothing else has to repeat it.
 */
export function SheetStart({
  start,
  motion,
}: {
  start: FirstStart;
  motion: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
}) {
  const pages = pagesOf(PAGES, start.steps);
  const at = Math.max(
    0,
    pages.findIndex((page) => page.includes(start.step)),
  );
  const page = pages[at] ?? ["welcome"];
  const [first] = page;
  /** What the student has answered on the study's page: the next line unfolds by itself, an answered one stays folded. */
  const [answered, setAnswered] = useState<readonly string[]>([]);
  const move = (by: 1 | -1) => {
    const next = pages[at + by]?.[0];
    if (next) start.goTo(next);
  };
  return (
    <PageShell
      pageKey={first ?? "welcome"}
      most={COLUMN}
      onBack={at > 0 ? () => move(-1) : null}
      progress={at === 0 ? <Wordmark /> : <Folio n={at} of={pages.length - 1} />}
      skip={first === "login" ? { label: "Später", onPress: start.finish, disabled: start.busy } : null}
      title={titleOf(first ?? "welcome")}
      lift={first === "programme"}
      motion={motion}
      action={nextOf(start, first ?? "welcome", () => move(1))}
    >
      {first === "welcome" ? (
        <WelcomeSheet start={start} />
      ) : first === "programme" ? (
        <ProgrammeSheetPage start={start} />
      ) : first === "about" || first === "interests" ? (
        <AboutSheet start={start} />
      ) : first === "storage" ? (
        <FolderWords start={start} />
      ) : first === "login" ? (
        <LoginSheet start={start} />
      ) : (
        <StudySheet
          start={start}
          answered={answered}
          onAnswered={(key) => setAnswered((before) => (before.includes(key) ? before : [...before, key]))}
        />
      )}
    </PageShell>
  );
}

const titleOf = (page: string): string =>
  page === "welcome"
    ? "Dein Studium in Tübingen"
    : page === "programme"
      ? "Was studierst du?"
      : page === "about" || page === "interests"
        ? "Über dich"
        : page === "storage"
          ? "Wo sollen deine Unterlagen liegen?"
          : page === "login"
            ? "Mit der Uni verbinden"
            : "Dein Studium";

/** "2 von 4", in the middle of the row as a page number. */
function Folio({ n, of }: { n: number; of: number }) {
  return (
    <View
      pointerEvents="none"
      style={styles.folio}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Schritt ${n} von ${of}`}
    >
      <Txt variant="meta" tone="muted" tabular>
        {`${n} von ${of}`}
      </Txt>
    </View>
  );
}

/** Folds and unfolds with the page moving along; at once under Reduce Motion. */
function useFold<T>(first: T | null) {
  const reduce = useReduceMotion();
  const [open, setOpen] = useState<T | null>(first);
  return [
    open,
    (next: T | null) => {
      if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.create(220, "easeInEaseOut", "opacity"));
      setOpen(next);
    },
  ] as const;
}

function WelcomeSheet({ start }: { start: FirstStart }) {
  const { categories } = useTheme();
  const study = useSnapshotSelector((s) => s.study);
  if (start.fromObsidian) {
    const answers = studyAnswers(study, {
      start: start.studyStart,
      track: start.track,
      missingName: start.missingName,
    });
    const grade = gradeValue(start);
    return (
      <View style={styles.part}>
        <Txt variant="body" tone="muted">
          Deine Angaben aus Obsidian sind übernommen. Karteikarten holst du danach unter Einstellungen › Unterlagen und
          Daten.
        </Txt>
        <View>
          {answers
            .filter((answer) => start.taken.includes(answer.step))
            .map((answer) => (
              <Line
                key={answer.step}
                label={answer.label}
                value={answer.value}
                leads
                onPress={() => start.open(answer.step)}
              />
            ))}
          {start.taken.includes("about") && start.firstName ? (
            <Line label="Vorname" value={start.firstName} leads onPress={() => start.open("about")} />
          ) : null}
          {start.taken.includes("about") && grade ? (
            <Line label="Zielnote" value={grade} leads onPress={() => start.open("about")} />
          ) : null}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.part}>
      <View>
        {BRINGS.map(({ from, what, symbol, kind }) => (
          <Line
            key={what}
            label={from}
            value={what}
            mark={<Icon name={symbol} size={ICON.check} color={categories[kind]} />}
          />
        ))}
      </View>
      <View>
        <ObsidianWay start={start} />
        <JoinWay start={start} />
      </View>
    </View>
  );
}

function ProgrammeSheetPage({ start }: { start: FirstStart }) {
  const { toTop } = usePageMoves();
  const [open, setOpen] = useFold<Degree | "missing">(start.other && !start.missingName ? "missing" : null);
  const list = useProgrammeChoices(start, () => {
    setOpen(null);
    toTop();
  });
  const name = useSnapshotSelector(
    (s) => studyAnswers(s.study, { start: null, track: "open", missingName: start.missingName })[0]?.value,
  );
  const { query, setQuery, typed, found, note, degrees, degreeOf } = list;
  return (
    <View>
      <WriteLine
        search
        label={start.other ? "Alle Studiengänge suchen" : "Studiengang suchen"}
        placeholder={start.other ? "Alle Studiengänge suchen" : "Studiengang suchen"}
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
      />
      {typed ? (
        <View style={styles.found}>
          {found.map((choice) => (
            <SheetChoice key={choice.key} choice={choice} />
          ))}
          {note ? (
            <Txt variant="meta" tone="muted" style={styles.note}>
              {note}
            </Txt>
          ) : null}
        </View>
      ) : (
        degrees.map(({ degree, label, groups }) => {
          const mine = degreeOf === degree;
          return (
            <Line
              key={degree}
              label={mine ? label : null}
              value={mine ? (name ?? label) : label}
              open={open === degree}
              onPress={() => setOpen(open === degree ? null : degree)}
            >
              <SheetGroups groups={groups} />
            </Line>
          );
        })
      )}
      {typed && start.other ? null : (
        <Line
          label={start.other && start.missingName ? OTHER_PROGRAMME_LABEL : null}
          value={start.other && start.missingName ? start.missingName : null}
          placeholder={OTHER_PROGRAMME_LABEL}
          open={open === "missing" || (start.other && !typed)}
          onPress={() => {
            if (!start.other) start.pickOther();
            setQuery("");
            setOpen("missing");
            toTop();
          }}
        >
          <Txt variant="meta" tone="muted">
            {`${start.missingName ? "" : "Such ihn oben unter allen Studiengängen der Uni. "}${list.missingNote}`}
          </Txt>
        </Line>
      )}
    </View>
  );
}

function StudySheet({
  start,
  answered,
  onAnswered,
}: {
  start: FirstStart;
  answered: readonly string[];
  onAnswered: (key: string) => void;
}) {
  const catalog = useSnapshotSelector((s) => s.study.catalog);
  const { steps, studyStart, today, track } = start;
  const semester = useStudySemester(studyStart);
  const lines = ["part", "start", "track"].filter((key) => steps.includes(key as "part"));
  const [open, setOpen] = useFold<string>(lines.find((key) => !answered.includes(key)) ?? null);
  const { toTop } = usePageMoves();
  const toggle = (key: string) => () => setOpen(open === key ? null : key);
  /** An answer folds its line and opens the next one still to answer. */
  const done = (key: string) => {
    onAnswered(key);
    setOpen(lines.find((other) => other !== key && !answered.includes(other)) ?? null);
    if (key === "part") toTop();
  };
  const part = partValue(start);
  const tracks = trackChoices(catalog);
  return (
    <View>
      {steps.includes("part") ? (
        <Line
          label={part.label}
          value={start.partnerId === undefined && !answered.includes("part") ? null : part.value}
          placeholder="wählen"
          open={open === "part"}
          onPress={toggle("part")}
        >
          <SheetGroups groups={partGroups(start, () => done("part"))} />
        </Line>
      ) : null}
      <Line
        label="Studienbeginn"
        value={studyStart}
        note={
          semester ? `Du bist jetzt im ${semester}. Fachsemester` : `Dein 1. Fachsemester beginnt mit dem ${studyStart}`
        }
        open={open === "start"}
        onPress={toggle("start")}
      >
        <View accessibilityRole="radiogroup">
          {studyYears(studyStartChoices(today)).map((year) => (
            <View key={year.winter ?? year.summer} style={styles.year}>
              {[year.winter, year.summer].map((name, side) =>
                name ? (
                  <SheetChoice
                    key={name}
                    half
                    choice={{
                      key: name,
                      title: name,
                      picked: name === studyStart,
                      onPress: () => {
                        start.changeStart(name);
                        done("start");
                      },
                    }}
                  />
                ) : (
                  <View key={side} style={styles.half} />
                ),
              )}
            </View>
          ))}
        </View>
      </Line>
      {steps.includes("po")
        ? start.poPicks.map((pick) => {
            const chosen = pick.choices.find((programme) => programme.id === pick.value);
            const own = pick.choices[pick.choices.length - 1];
            const key = `po ${pick.family.family}`;
            return (
              <Line
                key={key}
                label={pick.label ? `Prüfungsordnung ${pick.label}` : "Prüfungsordnung"}
                value={chosen ? poLabel(pick.family, chosen) : null}
                open={open === key}
                onPress={toggle(key)}
              >
                {pick.choices.map((programme) => {
                  const meta = poMeta(programme.po);
                  return (
                    <SheetChoice
                      key={programme.id}
                      choice={{
                        key: programme.id,
                        title: poLabel(pick.family, programme),
                        ...(meta ? { meta } : {}),
                        picked: pick.value === programme.id,
                        onPress: () => {
                          pick.onChange(programme.id);
                          setOpen(null);
                        },
                      }}
                    />
                  );
                })}
                {own ? (
                  <Txt variant="meta" tone="muted">
                    {`Mit Studienbeginn ${studyStart} studierst du nach der ${poLabel(pick.family, own)}, außer du bist in eine neuere gewechselt.`}
                  </Txt>
                ) : null}
              </Line>
            );
          })
        : null}
      {steps.includes("track") ? (
        <Line
          label="Variante"
          value={tracks.find(({ key }) => key === track)?.label ?? null}
          open={open === "track"}
          onPress={toggle("track")}
        >
          {tracks.map(({ key, label }) => (
            <SheetChoice
              key={key}
              choice={{
                key,
                title: label,
                picked: key === track,
                onPress: () => {
                  start.pickTrack(key);
                  done("track");
                },
              }}
            />
          ))}
        </Line>
      ) : null}
    </View>
  );
}

function AboutSheet({ start }: { start: FirstStart }) {
  const interests = useSnapshotSelector((s) => s.interests);
  const actions = useActions();
  const [open, setOpen] = useFold<string>(null);
  const hint = targetHint(start.gradeScale);
  const kinds = groupsByKind(onboardingGroups(interests.groups, interests.departments));
  return (
    <View style={styles.part}>
      <View>
        <WriteLine
          label="Vorname (optional)"
          accessibilityLabel="Vorname, optional"
          value={start.firstName}
          onChangeText={start.setFirstName}
          placeholder="z. B. Lena"
          autoCapitalize="words"
          autoComplete="given-name"
          textContentType="givenName"
          returnKeyType="done"
        />
        {start.withGrade ? (
          <WriteLine
            label="Zielnote (optional)"
            accessibilityLabel="Zielnote, optional"
            value={start.targetGrade}
            onChangeText={start.setTargetGrade}
            placeholder={hint.example}
            keyboardType="decimal-pad"
            problem={start.grade.kind === "invalid" ? hint.problem : null}
          />
        ) : null}
      </View>
      {start.steps.includes("interests") ? (
        <View>
          <Txt variant="body" tone="muted">
            Von wem möchtest du Termine sehen?
          </Txt>
          {kinds.map(({ kind, groups }) => {
            const on = groups.filter((group) => interests.followedGroups.has(group.id)).map((group) => group.name);
            return (
              <Line
                key={kind}
                label={GROUP_KIND_LABEL[kind]}
                value={on.length ? on.join(", ") : null}
                placeholder="keine"
                open={open === kind}
                onPress={() => setOpen(open === kind ? null : kind)}
              >
                {groups.map((group) => {
                  const picked = interests.followedGroups.has(group.id);
                  return (
                    <SheetChoice
                      key={group.id}
                      many
                      choice={{
                        key: group.id,
                        title: group.name,
                        picked,
                        onPress: () => void actions.study.followGroup(group.id, !picked),
                      }}
                    />
                  );
                })}
              </Line>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function LoginSheet({ start }: { start: FirstStart }) {
  const { colors } = useTheme();
  const [open, setOpen] = useFold<"storage">(null);
  const { form, connect, remedy } = start.login;
  const device = deviceWord();
  const places = storageChoices(device);
  const place = places.find((one) => one.key === start.storage);
  const choice = places.length > 1 && !start.busy;
  return (
    <View style={styles.part}>
      <Txt variant="body" tone="muted">
        Damit kommen Stundenplan, Unterlagen und Postfach in die App.
      </Txt>
      <View>
        <WriteLine {...USER_FIELD} value={form.userName} onChangeText={form.onUserName} />
        <WriteLine
          {...PASSWORD_FIELD}
          value={form.password}
          onChangeText={form.onPassword}
          onSubmitEditing={connect.onPress}
          problem={form.problem}
        />
        <View style={styles.promise}>
          <Icon name="lock.fill" size={ICON.symbol} color={colors.accentText} />
          <Txt variant="meta" tone="muted" style={styles.grow}>
            {PASSWORD_PROMISE}
          </Txt>
        </View>
      </View>
      {remedy}
      {device === "Android" ? null : (
        <Line
          label="Speicherort deiner Unterlagen"
          value={place?.label ?? null}
          open={choice && open === "storage"}
          {...(choice ? { onPress: () => setOpen(open ? null : "storage") } : {})}
        >
          {places.map((one) => (
            <SheetChoice
              key={one.key}
              choice={{
                key: one.key,
                title: one.label,
                meta: one.meta,
                picked: one.key === start.storage,
                onPress: () => {
                  start.pickStorage(one.key);
                  setOpen(null);
                },
              }}
            />
          ))}
        </Line>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  folio: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  part: { gap: SPACE.xl },
  found: { paddingVertical: SPACE.s },
  note: { paddingVertical: SPACE.s },
  year: { flexDirection: "row" },
  half: { width: "50%" },
  promise: { flexDirection: "row", gap: SPACE.s, paddingTop: SPACE.m },
  grow: { flex: 1 },
});
