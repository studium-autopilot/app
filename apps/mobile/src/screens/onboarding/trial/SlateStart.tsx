import { type Degree } from "@studium-autopilot/core";
import { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  StyleSheet,
  useWindowDimensions,
  View,
  type Animated,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useActions, useSnapshotSelector } from "../../../state/store";
import { Icon, ICON, SPACE, targetHint, Txt, useLayout, useTheme, WeekGridView } from "../../../ui";
import { useNow } from "../../model/useNow";
import { deviceWord } from "../../settings/deviceWord";
import { poLabel, poMeta, studyStartChoices, trackChoices } from "../../settings/profileChoices";
import { OTHER_PROGRAMME_LABEL } from "../../settings/programmeText";
import { GROUP_KIND_LABEL, groupsByKind } from "../../settings/sourceText";
import { storageChoices } from "../../settings/storageText";
import { PASSWORD_PROMISE } from "../../settings/UniLoginForm";
import { exampleWeek, MORNING } from "../ExampleCards";
import { OnboardingProgress } from "../OnboardingProgress";
import { onboardingGroups, studyYears } from "../onboardingSteps";
import { stepTitle } from "../stepTitle";
import { useScreenReader } from "../useScreenReader";
import { gradeValue, pagesOf, studyAnswers, type FirstStart, type Pages } from "./firstStart";
import { FolderWords, JoinWay, nextOf, ObsidianWay, PASSWORD_FIELD, USER_FIELD } from "./pageParts";
import { PageShell, Wordmark } from "./PageShell";
import { partGroups, useProgrammeChoices, useStudySemester } from "./programmes";
import { Caption, Slab, SlabField, SlabGrid, SlabGroups, SlabValue } from "./SlabParts";
import { usePageMoves } from "./useFollow";

/** One question, one page; who the student is and what they follow stand together. */
const PAGES: Pages = [
  ["welcome"],
  ["programme"],
  ["part"],
  ["start"],
  ["po"],
  ["track"],
  ["about", "interests"],
  ["storage"],
  ["login"],
];
const COLUMN = 720;
/** Long enough to see the slab turn to paper, short enough not to wait for. */
const GO_ON_MS = 280;

/**
 * Design „Umschlag": the first start is the cover of the app, one slate field from edge to edge, and every question is a hand of
 * slabs. A tap turns the slab to paper and leads on by itself, so most pages take one tap; at the end the cover opens to the
 * paper Heute is written on (`TrialArrival`).
 */
export function SlateStart({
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
  const [first = "welcome"] = pages[at] ?? [];
  const move = (by: 1 | -1) => {
    const next = pages[at + by]?.[0];
    if (next) start.goTo(next);
  };
  const reader = useScreenReader();
  // A pick is stored and may change which pages follow: the page goes on from what the store then says.
  const latest = useRef({ first, held: start.held, move });
  latest.current = { first, held: start.held, move };
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const goOn = () => {
    if (reader !== false) return;
    const from = first;
    let tries = 12;
    const step = () => {
      const now = latest.current;
      if (now.first !== from) return;
      if (!now.held) return now.move(1);
      if (tries-- > 0) timer.current = setTimeout(step, 80);
    };
    clearTimeout(timer.current);
    timer.current = setTimeout(step, GO_ON_MS);
  };
  return (
    <PageShell
      pageKey={first}
      most={COLUMN}
      onBack={at > 0 ? () => move(-1) : null}
      progress={at === 0 ? <Wordmark /> : <OnboardingProgress index={at} count={pages.length - 1} onStage />}
      skip={first === "login" ? { label: "Später", onPress: start.finish, disabled: start.busy } : null}
      title={
        first === "welcome"
          ? "Stundenplan, Fristen und Unterlagen an einem Ort"
          : (stepTitle(first, start.role) ?? "Über dich")
      }
      lift={first === "programme"}
      motion={motion}
      action={nextOf(start, first, () => move(1))}
    >
      {first === "welcome" ? (
        <WelcomeSlate start={start} />
      ) : first === "programme" ? (
        <ProgrammeSlate start={start} goOn={goOn} />
      ) : first === "part" ? (
        <SlabGroups groups={partGroups(start, goOn)} />
      ) : first === "start" ? (
        <StartSlate start={start} goOn={goOn} />
      ) : first === "po" ? (
        <PoSlate start={start} goOn={goOn} />
      ) : first === "track" ? (
        <TrackSlate start={start} goOn={goOn} />
      ) : first === "storage" ? (
        <FolderWords start={start} />
      ) : first === "login" ? (
        <LoginSlate start={start} />
      ) : (
        <AboutSlate start={start} />
      )}
    </PageShell>
  );
}

/** Under this width, counted at the default text size, the four degrees don't fit side by side. */
const FOUR_NAMES = 350;

/** Day heads over the week and what the question, the row and the button take of the screen. */
const WEEK = { head: 40, rest: 430, hours: 6 } as const;

function WelcomeSlate({ start }: { start: FirstStart }) {
  const { today } = useNow();
  const { regular } = useLayout();
  const { height, fontScale } = useWindowDimensions();
  const study = useSnapshotSelector((s) => s.study);
  const hour = Math.min(regular ? 60 : 52, Math.max(28, (height - WEEK.rest * Math.max(1, fontScale)) / WEEK.hours));
  if (start.fromObsidian) {
    const grade = gradeValue(start);
    const answers = studyAnswers(study, {
      start: start.studyStart,
      track: start.track,
      missingName: start.missingName,
    });
    return (
      <View style={styles.part}>
        <Txt variant="body" tone="muted">
          Deine Angaben aus Obsidian sind übernommen. Karteikarten holst du danach unter Einstellungen › Unterlagen und
          Daten.
        </Txt>
        <SlabGrid>
          {[
            ...answers.filter((answer) => start.taken.includes(answer.step)),
            ...(start.taken.includes("about") && start.firstName
              ? [{ step: "about" as const, label: "Vorname", value: start.firstName }]
              : []),
            ...(start.taken.includes("about") && grade
              ? [{ step: "about" as const, label: "Zielnote", value: grade }]
              : []),
          ].map(({ step, label, value }) => (
            <SlabValue key={label} label={label} value={value} leads onPress={() => start.open(step)} />
          ))}
        </SlabGrid>
      </View>
    );
  }
  return (
    <View style={styles.part}>
      <View style={styles.week} accessible accessibilityRole="image" accessibilityLabel="Beispiel: ein Stundenplan">
        <WeekGridView
          grid={exampleWeek(today, MORNING, 8 + WEEK.hours)}
          today={today}
          nameOf={(item) => item.title}
          hourHeight={hour}
          roomGrowth={1}
          names
        />
        <Txt variant="small" tone="faint">
          Beispiel
        </Txt>
      </View>
      <View>
        <ObsidianWay start={start} />
        <JoinWay start={start} />
      </View>
    </View>
  );
}

function ProgrammeSlate({ start, goOn }: { start: FirstStart; goOn: () => void }) {
  const { toTop } = usePageMoves();
  const list = useProgrammeChoices(start, () => {
    Keyboard.dismiss();
    goOn();
  });
  const { query, setQuery, typed, found, note, degrees, degreeOf } = list;
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < FOUR_NAMES;
  const [tab, setTab] = useState<Degree>(degreeOf ?? "bachelor");
  const shown = degrees.find((one) => one.degree === tab) ?? degrees[0];
  const missing = (
    <Slab
      choice={{
        key: "missing",
        title: OTHER_PROGRAMME_LABEL,
        ...(start.other && start.missingName ? { meta: start.missingName } : {}),
        picked: start.other,
        onPress: () => {
          start.pickOther();
          setQuery("");
          toTop();
        },
      }}
    />
  );
  const search = start.other ? "Alle Studiengänge suchen" : "Studiengang suchen";
  return (
    <View style={styles.part}>
      <View style={styles.close}>
        <SlabField
          search
          label={search}
          placeholder={search}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
        />
        {start.other ? (
          <>
            {missing}
            <Txt variant="meta" tone="muted">
              {`${start.missingName ? "" : "Such ihn oben unter allen Studiengängen der Uni. "}${list.missingNote}`}
            </Txt>
          </>
        ) : null}
        {typed ? null : (
          <View style={styles.tabs} accessibilityRole="radiogroup">
            {degrees.map(({ degree, label }) => (
              <View key={degree} style={[styles.tab, narrow ? styles.tabHalf : null]}>
                <Slab
                  fit
                  center
                  choice={{
                    key: degree,
                    title: label,
                    picked: !start.other && tab === degree,
                    onPress: () => setTab(degree),
                  }}
                />
              </View>
            ))}
          </View>
        )}
      </View>
      {typed ? (
        <View style={styles.close}>
          <SlabGrid>
            {found.map((choice) => (
              <Slab key={choice.key} choice={choice} />
            ))}
          </SlabGrid>
          {note ? (
            <Txt variant="meta" tone="muted">
              {note}
            </Txt>
          ) : null}
        </View>
      ) : (
        <SlabGroups groups={shown?.groups ?? []} />
      )}
      {start.other ? null : missing}
    </View>
  );
}

function StartSlate({ start, goOn }: { start: FirstStart; goOn: () => void }) {
  const { studyStart, today } = start;
  const semester = useStudySemester(studyStart);
  const cells = studyYears(studyStartChoices(today)).flatMap((year) => [year.winter, year.summer]);
  return (
    <View style={styles.part}>
      <SlabGrid across={2}>
        {cells.map((name, i) =>
          name ? (
            <Slab
              key={name}
              center
              choice={{
                key: name,
                title: name,
                picked: name === studyStart,
                onPress: () => {
                  start.changeStart(name);
                  goOn();
                },
              }}
            />
          ) : (
            <View key={i} />
          ),
        )}
      </SlabGrid>
      <Txt variant="meta" tone="muted">
        {semester
          ? `Damit bist du jetzt im ${semester}. Fachsemester.`
          : `Dein 1. Fachsemester beginnt mit dem ${studyStart}.`}
      </Txt>
    </View>
  );
}

function PoSlate({ start, goOn }: { start: FirstStart; goOn: () => void }) {
  return (
    <View style={styles.part}>
      {start.poPicks.map((pick) => {
        const own = pick.choices[pick.choices.length - 1];
        return (
          <View key={pick.family.family} style={styles.close}>
            {pick.label ? <Caption>{pick.label}</Caption> : null}
            <SlabGrid>
              {pick.choices.map((programme) => {
                const meta = poMeta(programme.po);
                return (
                  <Slab
                    key={programme.id}
                    choice={{
                      key: programme.id,
                      title: poLabel(pick.family, programme),
                      ...(meta ? { meta } : {}),
                      picked: pick.value === programme.id,
                      onPress: () => {
                        pick.onChange(programme.id);
                        if (start.poPicks.length === 1) goOn();
                      },
                    }}
                  />
                );
              })}
            </SlabGrid>
            {own ? (
              <Txt variant="meta" tone="muted">
                {`Mit Studienbeginn ${start.studyStart} studierst du nach der ${poLabel(pick.family, own)}, außer du bist in eine neuere gewechselt.`}
              </Txt>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function TrackSlate({ start, goOn }: { start: FirstStart; goOn: () => void }) {
  const catalog = useSnapshotSelector((s) => s.study.catalog);
  return (
    <SlabGrid>
      {trackChoices(catalog).map(({ key, label }) => (
        <Slab
          key={key}
          choice={{
            key,
            title: label,
            picked: key === start.track,
            onPress: () => {
              start.pickTrack(key);
              goOn();
            },
          }}
        />
      ))}
    </SlabGrid>
  );
}

function AboutSlate({ start }: { start: FirstStart }) {
  const interests = useSnapshotSelector((s) => s.interests);
  const actions = useActions();
  const hint = targetHint(start.gradeScale);
  const kinds = groupsByKind(onboardingGroups(interests.groups, interests.departments));
  return (
    <View style={styles.part}>
      <SlabGrid>
        {[
          <SlabField
            key="name"
            label="Vorname (optional)"
            accessibilityLabel="Vorname, optional"
            value={start.firstName}
            onChangeText={start.setFirstName}
            placeholder="z. B. Lena"
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            returnKeyType="done"
          />,
          ...(start.withGrade
            ? [
                <SlabField
                  key="grade"
                  label="Zielnote (optional)"
                  accessibilityLabel="Zielnote, optional"
                  value={start.targetGrade}
                  onChangeText={start.setTargetGrade}
                  placeholder={hint.example}
                  keyboardType="decimal-pad"
                  problem={start.grade.kind === "invalid" ? hint.problem : null}
                />,
              ]
            : []),
        ]}
      </SlabGrid>
      {start.steps.includes("interests") ? (
        <View style={styles.part}>
          <Txt variant="area">Von wem möchtest du Termine sehen?</Txt>
          {kinds.map(({ kind, groups }) => (
            <View key={kind} style={styles.close}>
              <Caption>{GROUP_KIND_LABEL[kind]}</Caption>
              <View style={styles.cloud}>
                {groups.map((group) => {
                  const picked = interests.followedGroups.has(group.id);
                  return (
                    <Slab
                      key={group.id}
                      many
                      fit
                      choice={{
                        key: group.id,
                        title: group.name,
                        picked,
                        onPress: () => void actions.study.followGroup(group.id, !picked),
                      }}
                    />
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function LoginSlate({ start }: { start: FirstStart }) {
  const { colors } = useTheme();
  const { form, connect, remedy } = start.login;
  const device = deviceWord();
  const places = storageChoices(device);
  const place = places.find((one) => one.key === start.storage);
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.part}>
      <Txt variant="body" tone="muted">
        Damit kommen Stundenplan, Unterlagen und Postfach in die App.
      </Txt>
      <View style={styles.close}>
        <SlabGrid>
          {[
            <SlabField key="user" {...USER_FIELD} value={form.userName} onChangeText={form.onUserName} />,
            <SlabField
              key="password"
              {...PASSWORD_FIELD}
              value={form.password}
              onChangeText={form.onPassword}
              onSubmitEditing={connect.onPress}
              problem={form.problem}
            />,
          ]}
        </SlabGrid>
        <View style={styles.promise}>
          <Icon name="lock.fill" size={ICON.symbol} color={colors.accentText} />
          <Txt variant="meta" tone="muted" style={styles.grow}>
            {PASSWORD_PROMISE}
          </Txt>
        </View>
      </View>
      {remedy}
      {device === "Android" || !place ? null : (
        <View style={styles.close}>
          <SlabValue
            label="Speicherort deiner Unterlagen"
            value={place.label}
            open={open}
            {...(places.length > 1 && !start.busy ? { onPress: () => setOpen(!open) } : {})}
          />
          {open && !start.busy ? (
            <SlabGrid>
              {places.map((one) => (
                <Slab
                  key={one.key}
                  choice={{
                    key: one.key,
                    title: one.label,
                    meta: one.meta,
                    picked: one.key === start.storage,
                    onPress: () => {
                      start.pickStorage(one.key);
                      setOpen(false);
                    },
                  }}
                />
              ))}
            </SlabGrid>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: SPACE.xl },
  close: { gap: SPACE.s },
  week: { gap: SPACE.s },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.xs },
  tab: { flexGrow: 1 },
  // Two and two where four names don't fit side by side.
  tabHalf: { flexBasis: "45%" },
  cloud: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, maxWidth: "100%" },
  promise: { flexDirection: "row", gap: SPACE.s, paddingTop: SPACE.xs },
  grow: { flex: 1 },
});
